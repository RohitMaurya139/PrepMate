/**
 * Charge interview coins around a piece of paid work.
 *
 *   const { result, interviewCoin } = await withCoins({ req, action: "roadmap-generate" }, () => generate());
 *
 * The service charges the server-side price through the auth service's
 * internal API, runs the work, and refunds that exact charge if the work
 * throws. When the work succeeds it settles the charge, which makes it final.
 * A charge that is never settled -- the process crashed or was stopped mid-work
 * -- is refunded by auth once the refund window has passed. Validation should
 * happen before calling this, so a bad request never costs anything.
 * Dependency-free on purpose (plain fetch), like the rest of backend/shared.
 */

import crypto from "node:crypto";

import { AppError, aiResultInvalid, isStoredShapeError, requireUserId } from "./http/http.js";
import { env, hasInternalSecret, internalSecret } from "./env.js";
import { priceFor } from "./pricing.js";

const AUTH_TIMEOUT_MS = 10_000;
const REFUND_ATTEMPTS = 2;

/** Settling runs before the response, inside the gateway's two-minute AI timeout, so its attempts are short. */
const SETTLE_TIMEOUT_MS = 3_000;
const SETTLE_ATTEMPTS = 2;

const coinsUnavailable = () =>
  new AppError("Interview coins could not be charged right now. Please try again in a moment.", 503, "COINS_UNAVAILABLE");

const callAuth = async (path, body, { timeoutMs = AUTH_TIMEOUT_MS } = {}) => {
  let response;

  try {
    response = await fetch(`${env("AUTH_SERVICE_URL", "http://127.0.0.1:8001")}${path}`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-internal-key": internalSecret() },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch (error) {
    console.error(`[coins] auth service unreachable for ${path}: ${error.message}`);
    throw coinsUnavailable();
  }

  const payload = await response.json().catch(() => ({}));

  return { response, payload };
};

/**
 * Refund one charge by its receipt id, retrying once if auth is unreachable.
 *
 * A 400 means there is nothing to refund: the charge never happened, or was
 * already refunded. `speculative` refunds follow a spend whose outcome is
 * unknown, so that answer is expected and not worth logging. Auth also voids
 * the receipt id in that case, so a spend still on its way cannot land later.
 */
const refund = async ({ userId, holdId, action, speculative = false }) => {
  for (let attempt = 1; attempt <= REFUND_ATTEMPTS; attempt += 1) {
    try {
      const { response, payload } = await callAuth("/internal/coins/refund", { userId, holdId });

      if (response.ok || (speculative && response.status === 400)) return;

      if (response.status < 500) {
        console.error(
          `[coins] refund refused for ${userId} (${action}, hold ${holdId}): HTTP ${response.status} ${payload?.message ?? ""}`
        );
        return;
      }
    } catch {
      // Unreachable: try again below.
    }
  }

  // Never let a failed refund mask the error the user actually needs to see.
  console.error(`[coins] refund failed for ${userId} (${action}, hold ${holdId}) after ${REFUND_ATTEMPTS} attempts`);
};

/**
 * Tell auth the paid work succeeded, so the charge is final.
 *
 * Never throws: the user already has their result. If auth cannot be told, the
 * charge stays pending and auth's sweep refunds it once the refund window has
 * passed, so the work ends up free -- the safe direction to fail in.
 */
const settle = async ({ userId, holdId, action }) => {
  for (let attempt = 1; attempt <= SETTLE_ATTEMPTS; attempt += 1) {
    let outcome;

    try {
      outcome = await callAuth("/internal/coins/settle", { userId, holdId }, { timeoutMs: SETTLE_TIMEOUT_MS });
    } catch {
      // Unreachable: try again below.
      continue;
    }

    const { response, payload } = outcome;

    if (response.ok) {
      if (payload?.settled === false) {
        console.error(`[coins] ${action} for ${userId} finished after its charge (hold ${holdId}) had been refunded`);
      }

      return;
    }

    // An auth service from before settling existed ignores the settle flag, so
    // the charge is an ordinary one and there is nothing to settle.
    if (response.status === 404) {
      console.error(`[coins] auth has no settle route yet; ${action} charge ${holdId} stays an ordinary charge`);
      return;
    }

    if (response.status < 500) {
      console.error(
        `[coins] settle refused for ${userId} (${action}, hold ${holdId}): HTTP ${response.status} ${payload?.message ?? ""}`
      );
      return;
    }
  }

  console.error(`[coins] could not settle ${action} for ${userId} (hold ${holdId}); auth's sweep will refund it`);
};

export const withCoins = async ({ req, action, questionCount }, work) => {
  const userId = requireUserId(req);
  const coins = priceFor(action, { questionCount });

  // Without the shared secret auth refuses every internal call, so stop here
  // with a clear log line rather than attempting a charge and a refund.
  if (!hasInternalSecret()) {
    console.error(`[coins] INTERNAL_API_SECRET is not set; cannot charge for ${action}`);
    throw coinsUnavailable();
  }

  // Generated here rather than by auth: if the spend response is lost (a
  // timeout, a reset connection) the charge can still be refunded by this id.
  const holdId = crypto.randomUUID();

  let spend;

  try {
    // settle: this service promises to settle the charge when the work
    // succeeds, so auth can refund it if this process dies before then.
    spend = await callAuth("/internal/coins/spend", { userId, coins, action, holdId, settle: true });
  } catch (error) {
    // The request may have reached auth and charged before the response was lost.
    await refund({ userId, holdId, action, speculative: true });
    throw error;
  }

  const { response, payload } = spend;

  if (!response.ok) {
    if (response.status === 403) {
      throw new AppError(
        payload?.message || `Not enough interview coins. This action costs ${coins}.`,
        403,
        payload?.code || "INSUFFICIENT_COINS"
      );
    }

    if (response.status === 400 || response.status === 404) {
      throw new AppError(payload?.message || "Interview coins could not be charged.", response.status, payload?.code);
    }

    // 409: a refund for this receipt id reached auth first and voided it, so
    // nothing was charged and there is nothing to refund.
    if (response.status === 409) {
      console.error(`[coins] spend for ${userId} (${action}) was voided by an earlier refund`);
      throw coinsUnavailable();
    }

    // 401 (secret mismatch) and 5xx are operator problems. A 5xx could come
    // after the debit, so refund by id before giving up.
    console.error(`[coins] spend failed for ${userId} (${action}): HTTP ${response.status} ${payload?.message ?? ""}`);
    await refund({ userId, holdId, action, speculative: true });
    throw coinsUnavailable();
  }

  let result;

  try {
    result = await work();
  } catch (error) {
    await refund({ userId, holdId, action });

    // The request was validated before charging, so a document that will not
    // save means the model's output was malformed. That is not the caller's
    // fault, and used to reach them as a misleading 400.
    if (isStoredShapeError(error)) {
      console.error(`[coins] ${action} produced a result that could not be saved: ${error.message}`);
      throw aiResultInvalid({ refunded: true });
    }

    throw error;
  }

  // Outside the try: whatever happens while settling, work that succeeded is
  // never refunded.
  await settle({ userId, holdId, action });

  return { result, interviewCoin: payload.interviewCoin, coinsSpent: coins };
};
