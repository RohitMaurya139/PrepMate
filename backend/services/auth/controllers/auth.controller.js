import crypto from "node:crypto";
import { getAuth } from "firebase-admin/auth";

import { app } from "../configs/firebase.js";
import User from "../model/user.model.js";
import redis from "../../../shared/redis/redis.js";
import { hasInternalSecret, internalSecret } from "../../../shared/env.js";
import {
  SESSION_COOKIE,
  SESSION_TTL_SECONDS,
  clearCookieOptions,
  cookieOptions,
  patchUserSessions,
  sessionKey,
  toSessionPayload,
  trackSession,
  untrackSession,
} from "../../../shared/session.js";
import {
  AppError,
  asyncHandler,
  badRequest,
  conflict,
  forbidden,
  notFound,
  unauthorized,
} from "../../../shared/http/http.js";
import { upsertRecovery } from "../lib/account.js";
import { holdCutoff, pruneCondition, refundDecision } from "../lib/holds.js";

/** Caller-generated receipt ids (a UUID from shared/coins.js). */
const HOLD_ID_PATTERN = /^[A-Za-z0-9_-]{8,64}$/;

/** Voided receipt ids kept per user. They are also pruned once past the hold TTL. */
const MAX_VOIDED_HOLDS = 100;

/** Reject absurd values before they reach the database. */
const parseCoinAmount = (value) => {
  const coins = Number(value);

  if (!Number.isInteger(coins) || coins <= 0 || coins > 10000) {
    throw badRequest("A positive whole number of coins is required");
  }

  return coins;
};

/**
 * Service-to-service calls carry the shared INTERNAL_API_SECRET. Compared as
 * bytes in constant time; the length check comes first because timingSafeEqual
 * throws on buffers of different sizes (and a multi-byte header would slip past
 * a character-length comparison).
 *
 * With no secret configured the internal API is switched off entirely: there
 * is no default key to fall back on.
 */
const requireInternalKey = (req) => {
  if (!hasInternalSecret()) {
    console.error("[auth] INTERNAL_API_SECRET is not set; refusing an internal coin call");
    throw new AppError("The internal coin API is not configured.", 503, "INTERNAL_API_DISABLED");
  }

  const provided = req.headers["x-internal-key"];
  const expected = Buffer.from(internalSecret());
  const given = Buffer.from(typeof provided === "string" ? provided : "");

  if (given.length !== expected.length || !crypto.timingSafeEqual(given, expected)) {
    throw unauthorized("Invalid internal credentials");
  }
};

const requireUserIdField = (body) => {
  const userId = body?.userId;

  if (!userId || typeof userId !== "string") throw badRequest("userId is required");

  return userId;
};

const requireHoldId = (holdId) => {
  if (typeof holdId !== "string" || !HOLD_ID_PATTERN.test(holdId)) {
    throw badRequest("A valid holdId is required");
  }

  return holdId;
};

const emailTaken = () =>
  conflict(
    "An account already exists for this email address. Sign in with the Google account that created it.",
    "EMAIL_ALREADY_REGISTERED"
  );

/**
 * Find the signed-in user, creating them on a first sign-in.
 *
 * The upsert is keyed on `firebaseUid`, but `email` is unique as well, so it
 * can fail on either index. See lib/account.js for what each collision means;
 * the important one is a Google account deleted and created again, which used
 * to fail every sign-in from then on.
 */
const findOrCreateUser = async (decoded) => {
  try {
    return await User.findOneAndUpdate(
      { firebaseUid: decoded.uid },
      {
        $setOnInsert: {
          firebaseUid: decoded.uid,
          email: decoded.email,
          name: decoded.name ?? decoded.email.split("@")[0],
        },
      },
      { new: true, upsert: true, setDefaultsOnInsert: true }
    );
  } catch (error) {
    switch (upsertRecovery(error, decoded)) {
      case "retry-uid": {
        // Another request inserted this uid between our read and our write.
        const existing = await User.findOne({ firebaseUid: decoded.uid });

        if (existing) return existing;

        throw error;
      }

      case "adopt": {
        const adopted = await User.findOneAndUpdate(
          { email: decoded.email },
          { $set: { firebaseUid: decoded.uid } },
          { new: true }
        );

        // Deleted between the failed insert and this update: nothing to adopt.
        if (!adopted) throw error;

        console.warn(
          `[auth] ${decoded.email} signed in with a new Firebase uid; the existing account adopted it`
        );

        return adopted;
      }

      case "reject":
        console.warn(`[auth] refused to adopt ${decoded.email}: the provider has not verified the address`);
        throw emailTaken();

      default:
        throw error;
    }
  }
};

export const login = asyncHandler(async (req, res) => {
  const { token } = req.body ?? {};

  if (!token || typeof token !== "string") {
    throw badRequest("Firebase ID token is required");
  }

  let decoded;
  try {
    decoded = await getAuth(app).verifyIdToken(token);
  } catch (error) {
    throw unauthorized(`Invalid or expired sign-in token (${error.code || error.message})`);
  }

  if (!decoded.email) {
    throw unauthorized("The Google account used has no email address");
  }

  const user = await findOrCreateUser(decoded);

  const sessionId = crypto.randomUUID();

  await redis.set(
    sessionKey(sessionId),
    JSON.stringify(toSessionPayload(user)),
    "EX",
    SESSION_TTL_SECONDS
  );

  await trackSession(redis, String(user._id), sessionId);

  res.cookie(SESSION_COOKIE, sessionId, cookieOptions());

  return res.json({ success: true, user: toSessionPayload(user) });
});

export const logout = asyncHandler(async (req, res) => {
  const sessionId = req.cookies?.[SESSION_COOKIE];

  if (sessionId) {
    const raw = await redis.get(sessionKey(sessionId));

    if (raw) {
      try {
        const { userId } = JSON.parse(raw);
        await untrackSession(redis, userId, sessionId);
      } catch {
        // A corrupt session payload must not turn sign-out into a 500; the
        // session itself is deleted below all the same.
      }
    }

    await redis.del(sessionKey(sessionId));
  }

  res.clearCookie(SESSION_COOKIE, clearCookieOptions());

  return res.json({ success: true, message: "Logged out successfully" });
});

/**
 * Deduct coins and record the receipt that can refund them.
 *
 * Debit and receipt are one atomic document update. A charge therefore never
 * exists without its receipt (the receipt used to live in Redis, written after
 * the debit), a replay of the same holdId never charges twice, and the balance
 * can never go negative under concurrency.
 *
 * With `settle`, the caller promises to settle the charge once its work has
 * succeeded, so the receipt starts out pending (see settleHold).
 */
const chargeCoins = async ({ userId, coins, action, holdId, settle = false }) => {
  const user = await User.findOneAndUpdate(
    {
      _id: userId,
      interviewCoin: { $gte: coins },
      "coinHolds.id": { $ne: holdId },
      // A refund that arrived before this charge voided its id (see voidUnknownHold).
      "voidedHolds.id": { $ne: holdId },
    },
    {
      $inc: { interviewCoin: -coins },
      $push: { coinHolds: { id: holdId, coins, action, at: new Date(), ...(settle ? { pending: true } : {}) } },
    },
    { new: true }
  );

  if (!user) {
    const current = await User.findById(userId).select("interviewCoin coinHolds").lean();

    if (!current) throw notFound("User not found");

    // The same charge arrived twice (a retry after a lost response): report
    // the original outcome instead of charging again.
    if (current.coinHolds?.some((hold) => hold.id === holdId)) {
      return { holdId, interviewCoin: current.interviewCoin, replayed: true };
    }

    // The caller timed out, refunded this receipt, and gave up. Charging now
    // would take coins for work that is never going to run.
    if (await User.exists({ _id: userId, "voidedHolds.id": holdId })) {
      throw conflict("This charge was cancelled before it went through.", "CHARGE_VOIDED");
    }

    throw forbidden(
      `Not enough interview coins. This action costs ${coins}, your balance is ${current.interviewCoin}.`,
      "INSUFFICIENT_COINS"
    );
  }

  // Receipts and voids past the refund window are dead weight; prune them as we
  // go. A pending receipt is never pruned: its work may have died mid-way, and
  // the sweep (lib/coin-sweeper.js) refunds it instead of losing the coins.
  const cutoff = holdCutoff();

  await User.updateOne(
    { _id: userId },
    { $pull: { coinHolds: pruneCondition(cutoff), voidedHolds: { at: { $lt: cutoff } } } }
  ).catch((error) => console.error(`[auth] could not prune expired coin holds for ${userId}: ${error.message}`));

  await patchUserSessions(redis, String(userId), { interviewCoin: user.interviewCoin });

  return { holdId, interviewCoin: user.interviewCoin };
};

/**
 * Return the coins of one previous charge.
 *
 * Bounded by the receipt: only coins that were spent on work that did not
 * complete, only once, and only for the account that spent them. The claim and
 * the credit are a single update, so there is no moment where a receipt is gone
 * but the coins are not back, and a concurrent second refund (or the sweep)
 * simply finds nothing to claim.
 */
const refundHold = async ({ userId, holdId, retried = false }) => {
  requireHoldId(holdId);

  // Scoped to the caller, so the usual case is one indexed lookup. The receipt
  // id used to be looked up across every account first, scanning the collection.
  const owned = await User.findOne({ _id: userId, "coinHolds.id": holdId }).select({ "coinHolds.$": 1 }).lean();
  const hold = owned?.coinHolds?.[0];

  if (!hold) {
    if (await User.exists({ _id: { $ne: userId }, "coinHolds.id": holdId })) {
      throw forbidden("This charge belongs to a different account");
    }

    return voidUnknownHold({ userId, holdId, retried });
  }

  const decision = refundDecision(hold, holdCutoff());

  if (decision === "settled") {
    throw badRequest("This charge paid for work that completed, so it can't be refunded.", "CHARGE_SETTLED");
  }

  if (decision === "expired") {
    throw badRequest("This charge has already been refunded or has expired");
  }

  const user = await User.findOneAndUpdate(
    { _id: userId, coinHolds: { $elemMatch: { id: holdId, coins: hold.coins, settledAt: { $exists: false } } } },
    { $inc: { interviewCoin: hold.coins }, $pull: { coinHolds: { id: holdId } } },
    { new: true }
  );

  if (!user) throw badRequest("This charge has already been refunded");

  await patchUserSessions(redis, String(userId), { interviewCoin: user.interviewCoin });

  return { refunded: hold.coins, interviewCoin: user.interviewCoin };
};

/**
 * A refund for a charge that does not exist (yet).
 *
 * The AI services refund speculatively when a spend times out, and that refund
 * can reach this service before the spend it covers has committed. Answering
 * "nothing to refund" and letting the spend land afterwards left the user
 * charged for work that never ran. So the receipt id is voided instead: the
 * charge filter refuses a voided id, and because the void and the charge update
 * the same document, exactly one of them can win.
 */
const voidUnknownHold = async ({ userId, holdId, retried }) => {
  const voided = await User.updateOne(
    { _id: userId, "coinHolds.id": { $ne: holdId } },
    { $push: { voidedHolds: { $each: [{ id: holdId, at: new Date() }], $slice: -MAX_VOIDED_HOLDS } } }
  );

  if (voided.matchedCount === 0) {
    if (!(await User.exists({ _id: userId }))) throw notFound("User not found");

    // The charge committed between the lookup and the void: refund it after all.
    if (!retried) return refundHold({ userId, holdId, retried: true });
  }

  throw badRequest("This charge has already been refunded or has expired");
};

/**
 * Mark the work a charge paid for as done, which makes the charge final.
 *
 * Until then a hold charged with `settle` is pending, and one still pending
 * after the refund window is refunded by the sweep: that is what returns coins
 * taken for work a crash or a deploy cut short. The receipt stays until the
 * window passes, so a replayed spend is still recognised.
 */
const settleHold = async ({ userId, holdId }) => {
  requireHoldId(holdId);

  const { matchedCount } = await User.updateOne(
    { _id: userId, coinHolds: { $elemMatch: { id: holdId, pending: true } } },
    { $unset: { "coinHolds.$.pending": "" }, $set: { "coinHolds.$.settledAt": new Date() } }
  );

  if (matchedCount) return { settled: true };

  // Settled already (or never pending): nothing to do. Gone: the charge was
  // refunded or voided before the work finished, so that work was free.
  return (await User.exists({ _id: userId, "coinHolds.id": holdId }))
    ? { settled: true, alreadySettled: true }
    : { settled: false };
};

/**
 * Charge coins on behalf of an AI service (resume, interview, roadmap).
 *
 * The services call this before doing paid work, refund if the work fails and
 * settle it (with `settle: true`) when the work succeeds. Charging used to
 * happen in the browser, with a client-chosen amount, and the AI routes never
 * checked it -- so every AI feature was free to call directly.
 */
export const spendCoinsInternal = asyncHandler(async (req, res) => {
  requireInternalKey(req);

  const userId = requireUserIdField(req.body);
  const coins = parseCoinAmount(req.body?.coins);
  const action = String(req.body?.action ?? "unknown").slice(0, 64);

  // The caller sends its own receipt id so it can refund even if this
  // response never reaches it. Older callers get one generated here.
  const holdId = HOLD_ID_PATTERN.test(String(req.body?.holdId ?? "")) ? req.body.holdId : crypto.randomUUID();

  // Older callers never settle, so their charges keep the plain refund window.
  const settle = req.body?.settle === true;

  const charge = await chargeCoins({ userId, coins, action, holdId, settle });

  return res.status(200).json({ success: true, action, ...charge });
});

export const refundCoinsInternal = asyncHandler(async (req, res) => {
  requireInternalKey(req);

  const userId = requireUserIdField(req.body);
  const refund = await refundHold({ userId, holdId: req.body?.holdId });

  return res.status(200).json({ success: true, ...refund });
});

export const settleCoinsInternal = asyncHandler(async (req, res) => {
  requireInternalKey(req);

  const userId = requireUserIdField(req.body);
  const settled = await settleHold({ userId, holdId: req.body?.holdId });

  return res.status(200).json({ success: true, ...settled });
});

/**
 * Service-to-service coin credit.
 *
 * Only the billing service calls this, and only after it has verified a
 * Razorpay signature. It is unreachable through the gateway and additionally
 * requires a shared secret, because an endpoint that grants coins on request is
 * exactly what the old public /add-coins route was. With a `creditId` (the
 * order id) it is idempotent: a credit retried after a timeout, whose first
 * attempt did land, is acknowledged without paying out twice.
 */
export const creditCoinsInternal = asyncHandler(async (req, res) => {
  requireInternalKey(req);

  const userId = requireUserIdField(req.body);
  const amount = parseCoinAmount(req.body?.coins);
  const reason = req.body?.reason;
  const creditId = typeof req.body?.creditId === "string" ? req.body.creditId.trim().slice(0, 128) : "";

  const user = await User.findOneAndUpdate(
    creditId ? { _id: userId, coinCredits: { $ne: creditId } } : { _id: userId },
    creditId
      ? { $inc: { interviewCoin: amount }, $push: { coinCredits: creditId } }
      : { $inc: { interviewCoin: amount } },
    { new: true }
  );

  if (!user) {
    const current = await User.findById(userId).select("interviewCoin").lean();

    if (!current) throw notFound("User not found");

    console.warn(`[auth] credit ${creditId} for ${userId} was already applied; not crediting again`);

    return res.status(200).json({
      success: true,
      message: "Coins already credited",
      alreadyCredited: true,
      interviewCoin: current.interviewCoin,
    });
  }

  await patchUserSessions(redis, String(user._id), { interviewCoin: user.interviewCoin });

  console.log(`[auth] credited ${amount} coins to ${userId} (${reason ?? "no reason given"})`);

  return res.status(200).json({
    success: true,
    message: "Coins credited",
    interviewCoin: user.interviewCoin,
  });
});
