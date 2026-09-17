/**
 * Classify provider failures and turn the final one into an HTTP response.
 *
 * Every model failure is reduced to a `kind` the router can reason about:
 * whether to try the next model, how long to keep this one out of rotation,
 * and whether waiting could help. Only when the whole chain has failed does
 * the most actionable of those failures become a user-facing AppError.
 */

import { AppError } from "../http/http.js";

export const FAILURE_KINDS = [
  "rate_limit",
  "unavailable",
  "timeout",
  "auth",
  "model",
  "bad_request",
  "bad_output",
];

/** Thrown by provider adapters for failures that are not plain HTTP errors. */
export class LlmError extends Error {
  constructor(message, { kind, status, retryAfter, reason, cause } = {}) {
    super(message, cause ? { cause } : undefined);
    this.name = "LlmError";
    this.kind = kind;
    this.status = status;
    this.retryAfter = retryAfter;
    this.reason = reason;
  }
}

/** Google durations look like "37s" or "1.5s". */
export const parseRetryDelay = (value) => {
  const match = /^([\d.]+)s$/.exec(String(value ?? "").trim());
  if (!match) return undefined;

  const seconds = Number.parseFloat(match[1]);
  return Number.isFinite(seconds) ? Math.ceil(seconds) : undefined;
};

/** Dig the human-readable reason out of the provider's nested error shape. */
const describe = (error) =>
  error?.error?.error?.message ?? error?.error?.message ?? error?.message ?? "unknown error";

const statusOf = (error) => {
  const status = Number(error?.status ?? error?.response?.status ?? error?.statusCode);
  return Number.isInteger(status) && status > 0 ? status : undefined;
};

const headerValue = (headers, name) =>
  typeof headers?.get === "function" ? headers.get(name) : headers?.[name];

/** Seconds to wait, if the provider told us. */
const retryAfterSeconds = (error) => {
  if (Number.isFinite(error?.retryAfter)) return Math.ceil(error.retryAfter);

  const header =
    headerValue(error?.headers, "retry-after") ?? headerValue(error?.response?.headers, "retry-after");
  const parsed = Number.parseFloat(header);

  if (Number.isFinite(parsed)) return Math.ceil(parsed);

  // Groq puts the wait in the message when the header is absent: "7.5s" or "1m30.5s".
  const match = /try again in (?:(\d+)m)?([\d.]+)s/i.exec(describe(error));

  return match ? Math.ceil(Number(match[1] ?? 0) * 60 + Number.parseFloat(match[2])) : undefined;
};

const isTimeout = (error) =>
  error?.name === "AbortError" ||
  error?.name === "TimeoutError" ||
  error?.constructor?.name === "APIConnectionTimeoutError" ||
  error?.code === "ETIMEDOUT" ||
  error?.code === "ECONNABORTED" ||
  /^(aborted|request timed out)/i.test(error?.message ?? "");

export const classifyLlmError = (error) => {
  const status = statusOf(error);
  const detail = describe(error);

  const result = (kind) => ({
    kind,
    status,
    retryAfter: kind === "rate_limit" ? retryAfterSeconds(error) : undefined,
    detail,
  });

  if (FAILURE_KINDS.includes(error?.kind)) return result(error.kind);
  if (isTimeout(error)) return result("timeout");
  if (status === 429) return result("rate_limit");
  if (status === 401 || status === 403) return result("auth");
  if (status === 404) return result("model");
  if (status === 408) return result("timeout");
  if (status === 400 && /API_KEY_INVALID/i.test(String(error?.reason ?? ""))) return result("auth");
  if (status >= 500) return result("unavailable");
  if (status >= 400) return result("bad_request");

  // No status at all: DNS failure, reset connection, refused socket.
  return result("unavailable");
};

/**
 * The error to show once every model in the chain has failed, most actionable
 * first: a wait the user can sit out beats a transient outage, which beats a
 * garbled reply, which beats configuration problems only an operator can fix.
 */
export const finalAppError = (failures = []) => {
  const kinds = new Set(failures.map((failure) => failure.kind));

  if (kinds.has("rate_limit")) {
    const waits = failures
      .filter((failure) => failure.kind === "rate_limit" && Number.isFinite(failure.retryAfter))
      .map((failure) => failure.retryAfter);

    const retryAfter = waits.length ? Math.min(...waits) : undefined;

    const error = new AppError(
      retryAfter
        ? `The AI service is busy. Please try again in about ${retryAfter} second${retryAfter === 1 ? "" : "s"}.`
        : "The AI service is busy right now. Please try again in a moment.",
      429,
      "LLM_RATE_LIMITED"
    );

    error.retryAfter = retryAfter;
    return error;
  }

  if (!failures.length || kinds.has("unavailable") || kinds.has("timeout")) {
    return new AppError(
      "The AI service is temporarily unavailable. Please try again in a moment.",
      503,
      "LLM_UNAVAILABLE"
    );
  }

  if (kinds.has("bad_output")) {
    return new AppError("The AI returned an unreadable response. Please try again.", 502, "LLM_BAD_OUTPUT");
  }

  if (kinds.has("bad_request")) {
    return new AppError("The AI service could not process this request.", 502, "LLM_REQUEST_REJECTED");
  }

  if (kinds.has("model")) {
    return new AppError(
      "The AI model is not available. An administrator needs to update the model configuration.",
      503,
      "LLM_MODEL_UNAVAILABLE"
    );
  }

  return new AppError(
    "The AI service rejected our credentials. An administrator needs to check the API keys.",
    503,
    "LLM_AUTH_FAILED"
  );
};
