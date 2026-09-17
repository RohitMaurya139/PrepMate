/**
 * Refund charges whose paid work never finished.
 *
 * An AI service charges, runs the work, then settles the charge. If the service
 * dies in between -- a crash, a deploy's SIGTERM outlasting the drain, a killed
 * container -- nobody is left to refund, and the receipt used to be pruned with
 * the coins still gone. Now a charge still pending after the refund window is
 * refunded here. Every refund is one conditional update, so several auth
 * instances can sweep at the same time and each charge is refunded at most once.
 */

import User from "../model/user.model.js";
import redis from "../../../shared/redis/redis.js";
import { patchUserSessions } from "../../../shared/session.js";
import { expiredPendingQuery, holdCutoff, refundableHolds } from "./holds.js";

/** Refund one pending hold past the window. Returns the coins refunded: 0 when a settle, the caller's own refund or another instance got there first. */
export const refundExpiredHold = async (userId, hold, cutoff) => {
  const user = await User.findOneAndUpdate(
    {
      _id: userId,
      coinHolds: { $elemMatch: { id: hold.id, coins: hold.coins, pending: true, at: { $lt: cutoff } } },
    },
    { $inc: { interviewCoin: hold.coins }, $pull: { coinHolds: { id: hold.id } } },
    { returnDocument: "after" }
  )
    .select("interviewCoin")
    .lean();

  if (!user) return 0;

  await patchUserSessions(redis, String(userId), { interviewCoin: user.interviewCoin });

  console.warn(`[auth] refunded ${hold.coins} coins to ${userId}: ${hold.action} (hold ${hold.id}) was never settled`);

  return hold.coins;
};

/**
 * One sweep: find accounts with pending holds past the window, a batch at a
 * time, and refund each hold. `maxBatches` bounds a single sweep even if some
 * claims keep losing races; whatever is left is picked up by the next one.
 */
export const sweepExpiredHolds = async ({ now = Date.now(), batchSize = 100, maxBatches = 20 } = {}) => {
  const cutoff = holdCutoff(now);
  let refunded = 0;

  for (let batch = 0; batch < maxBatches; batch += 1) {
    const users = await User.find(expiredPendingQuery(cutoff)).select("coinHolds").limit(batchSize).lean();

    for (const user of users) {
      for (const hold of refundableHolds(user.coinHolds, cutoff)) {
        refunded += await refundExpiredHold(user._id, hold, cutoff);
      }
    }

    if (users.length < batchSize) break;
  }

  return refunded;
};
