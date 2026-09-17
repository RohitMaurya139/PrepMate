import { test } from "node:test";
import assert from "node:assert/strict";

import {
  HOLD_TTL_MS,
  expiredPendingQuery,
  holdCutoff,
  pruneCondition,
  refundDecision,
  refundableHolds,
  scheduleSweep,
  sweepIntervalMs,
} from "./holds.js";

const NOW = Date.parse("2026-09-14T12:00:00Z");
const cutoff = holdCutoff(NOW);
const fresh = new Date(NOW - 60_000);
const old = new Date(NOW - HOLD_TTL_MS - 60_000);

/** Let every queued promise callback run. setImmediate stays real when only setInterval is mocked. */
const flush = () => new Promise((resolve) => setImmediate(resolve));

test("the refund window is fifteen minutes", () => {
  assert.equal(HOLD_TTL_MS, 15 * 60 * 1000);
  assert.equal(cutoff.getTime(), NOW - HOLD_TTL_MS);
});

test("a pending charge can be refunded at any age, a settled one never", () => {
  assert.equal(refundDecision({ pending: true, at: fresh }, cutoff), "refund");
  assert.equal(refundDecision({ pending: true, at: old }, cutoff), "refund");
  assert.equal(refundDecision({ settledAt: fresh, at: fresh }, cutoff), "settled");
  assert.equal(refundDecision({ settledAt: old, at: old }, cutoff), "settled");
});

test("a charge from a caller that never settles keeps the old refund window", () => {
  assert.equal(refundDecision({ at: fresh }, cutoff), "refund");
  assert.equal(refundDecision({ at: old }, cutoff), "expired");
  assert.equal(refundDecision({ at: cutoff }, cutoff), "refund", "exactly at the cutoff is still inside the window");
});

test("the sweep refunds only pending charges past the window", () => {
  const holds = [
    { id: "pending-old", pending: true, at: old },
    { id: "pending-fresh", pending: true, at: fresh },
    { id: "settled-old", settledAt: old, at: old },
    { id: "legacy-old", at: old },
  ];

  assert.deepEqual(
    refundableHolds(holds, cutoff).map((hold) => hold.id),
    ["pending-old"]
  );
  assert.deepEqual(refundableHolds(undefined, cutoff), []);
});

test("pruning never forgets a pending charge", () => {
  assert.deepEqual(pruneCondition(cutoff), { at: { $lt: cutoff }, pending: { $ne: true } });
});

test("the sweep query names the indexed path as well as the element match", () => {
  assert.deepEqual(expiredPendingQuery(cutoff), {
    "coinHolds.pending": true,
    coinHolds: { $elemMatch: { pending: true, at: { $lt: cutoff } } },
  });
});

test("the sweep interval has a default, an off switch and a floor", () => {
  assert.equal(sweepIntervalMs(undefined), 60_000);
  assert.equal(sweepIntervalMs(""), 60_000);
  assert.equal(sweepIntervalMs("soon"), 60_000);
  assert.equal(sweepIntervalMs("0"), 0);
  assert.equal(sweepIntervalMs("-5"), 0);
  assert.equal(sweepIntervalMs("10"), 250);
  assert.equal(sweepIntervalMs("300"), 300);
  assert.equal(sweepIntervalMs("90000"), 90_000);
});

test("sweeps never overlap, and a failed sweep is logged and tried again", async (t) => {
  t.mock.timers.enable({ apis: ["setInterval"] });

  let calls = 0;
  let release;
  const errors = [];

  const sweeper = scheduleSweep({
    intervalMs: 1000,
    sweep: () => {
      calls += 1;

      if (calls === 1) return new Promise((resolve) => (release = resolve));
      if (calls === 2) throw new Error("database away");

      return Promise.resolve();
    },
    log: { error: (message) => errors.push(message) },
  });

  t.mock.timers.tick(1000);
  await flush();
  assert.equal(calls, 1);

  // The first sweep is still running, so this tick is skipped.
  t.mock.timers.tick(1000);
  await flush();
  assert.equal(calls, 1);

  release();
  await flush();

  t.mock.timers.tick(1000);
  await flush();
  assert.equal(calls, 2);
  assert.match(errors[0], /database away/);

  t.mock.timers.tick(1000);
  await flush();
  assert.equal(calls, 3);

  await sweeper.stop();
});

test("stop waits for a running sweep, and no sweep starts afterwards", async (t) => {
  t.mock.timers.enable({ apis: ["setInterval"] });

  let calls = 0;
  let release;
  let finished = false;

  const sweeper = scheduleSweep({
    intervalMs: 1000,
    sweep: async () => {
      calls += 1;
      await new Promise((resolve) => (release = resolve));
      finished = true;
    },
    log: { error: () => {} },
  });

  t.mock.timers.tick(1000);
  await flush();
  assert.equal(calls, 1);

  let stopped = false;
  const stopping = sweeper.stop().then(() => (stopped = true));

  await flush();
  assert.equal(stopped, false, "stop must wait for the sweep in progress");

  release();
  await stopping;
  assert.equal(finished, true);

  t.mock.timers.tick(5000);
  await flush();
  assert.equal(calls, 1);
});

test("an interval of 0 switches the sweep off", async (t) => {
  t.mock.timers.enable({ apis: ["setInterval"] });

  let calls = 0;
  const sweeper = scheduleSweep({ intervalMs: 0, sweep: () => (calls += 1) });

  t.mock.timers.tick(10 * 60_000);
  await flush();
  assert.equal(calls, 0);

  await sweeper.stop();
});
