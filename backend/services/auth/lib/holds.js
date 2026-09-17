/**
 * Rules for coin holds, the receipt written with every charge.
 *
 * No database or framework imports, so the rules can be unit tested on their own.
 *
 * A charge from a caller that promised to settle it (`pending: true`) stays
 * pending until the paid work succeeds and the caller settles it. A hold still
 * pending after the refund window belongs to work that never finished -- the
 * process crashed, a deploy stopped it, the container was killed -- and is
 * refunded by the sweep instead of being deleted. That used to lose the coins.
 */

/** How long a charge can still be refunded. Paid work finishes well inside this. */
export const HOLD_TTL_MS = 15 * 60 * 1000;

export const holdCutoff = (now = Date.now()) => new Date(now - HOLD_TTL_MS);

const DEFAULT_SWEEP_INTERVAL_MS = 60_000;
const MIN_SWEEP_INTERVAL_MS = 250;

/**
 * What a refund request may do with this hold:
 *   "refund"  - it is still pending (at any age: the caller and the sweep race
 *               for one atomic claim), or a legacy hold inside the window;
 *   "settled" - the work it paid for completed, so the charge is final;
 *   "expired" - a legacy hold past the window.
 */
export const refundDecision = (hold, cutoff) => {
  if (hold?.settledAt) return "settled";
  if (hold?.pending === true) return "refund";

  return new Date(hold?.at) < cutoff ? "expired" : "refund";
};

/** The holds the sweep refunds: still pending once the refund window has passed. */
export const refundableHolds = (holds, cutoff) =>
  (holds ?? []).filter((hold) => hold?.pending === true && new Date(hold.at) < cutoff);

/** The `$pull` condition for receipts that are safe to forget: past the window and not waiting for a refund. */
export const pruneCondition = (cutoff) => ({ at: { $lt: cutoff }, pending: { $ne: true } });

/** Accounts holding at least one pending charge past the window. */
export const expiredPendingQuery = (cutoff) => ({
  // The dotted predicate repeats the $elemMatch on purpose: it is what lets the
  // query planner prove the partial `pending_coin_holds` index applies.
  "coinHolds.pending": true,
  coinHolds: { $elemMatch: { pending: true, at: { $lt: cutoff } } },
});

/**
 * COIN_SWEEP_INTERVAL_MS: unset or unreadable means the default, 0 or less
 * switches the sweep off, and very small values are raised to a floor.
 */
export const sweepIntervalMs = (raw, fallback = DEFAULT_SWEEP_INTERVAL_MS) => {
  if (raw === undefined || raw === null || String(raw).trim() === "") return fallback;

  const parsed = Number.parseInt(String(raw), 10);

  if (!Number.isFinite(parsed)) return fallback;
  if (parsed <= 0) return 0;

  return Math.max(parsed, MIN_SWEEP_INTERVAL_MS);
};

/**
 * Run `sweep` every `intervalMs`.
 *
 * A tick is skipped while the previous sweep is still running, a failed sweep
 * is logged and simply tried again on the next tick, and `stop()` waits for a
 * sweep in progress, so shutdown never closes the database underneath it.
 */
export const scheduleSweep = ({ intervalMs, sweep, log = console }) => {
  if (!intervalMs) return { stop: async () => {} };

  let running = null;

  const tick = () => {
    if (running) return;

    running = Promise.resolve()
      .then(() => sweep())
      .catch((error) => log.error(`[auth] coin hold sweep failed: ${error?.message ?? error}`))
      .finally(() => {
        running = null;
      });
  };

  const timer = setInterval(tick, intervalMs);

  // Never keep the process alive just for the sweep.
  timer.unref?.();

  return {
    stop: async () => {
      clearInterval(timer);
      await running;
    },
  };
};
