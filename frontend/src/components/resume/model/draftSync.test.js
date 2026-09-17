import { test } from "node:test";
import assert from "node:assert/strict";

import { bootPlan, retryDelay, syncFailure } from "./draftSync.js";

const saved = (id, version) => ({ id, title: "Resume", version, updatedAt: "2026-09-13T10:00:00.000Z" });

const local = (fields) => ({ draftId: null, serverVersion: null, pending: false, empty: false, ...fields });

test("with nothing saved anywhere there is nothing to open yet", () => {
  assert.deepEqual(bootPlan({ local: null, drafts: [] }), { type: "none" });
  assert.deepEqual(bootPlan({ local: local({ empty: true }), drafts: [] }), { type: "none" });
});

test("work that exists only on this device becomes a saved resume", () => {
  assert.deepEqual(bootPlan({ local: local({}), drafts: [] }), { type: "create-from-local" });
  assert.deepEqual(bootPlan({ local: local({}), drafts: [saved("d2", 1)] }), { type: "create-from-local" }, "a draft from before saving existed");
  assert.deepEqual(
    bootPlan({ local: local({ draftId: "gone", serverVersion: 3, pending: true }), drafts: [saved("d1", 1)] }),
    { type: "create-from-local" },
    "unsaved changes to a resume deleted elsewhere"
  );
});

test("this device's copy is kept when nothing newer was saved elsewhere", () => {
  assert.deepEqual(
    bootPlan({ local: local({ draftId: "d1", serverVersion: 4 }), drafts: [saved("d2", 1), saved("d1", 4)] }),
    { type: "keep-local", id: "d1", version: 4 }
  );
  assert.deepEqual(
    bootPlan({ local: local({ draftId: "d1", serverVersion: 4, pending: true }), drafts: [saved("d1", 4)] }),
    { type: "keep-local", id: "d1", version: 4 }
  );
});

test("a newer copy saved elsewhere is loaded, unless this device has unsaved changes too", () => {
  assert.deepEqual(bootPlan({ local: local({ draftId: "d1", serverVersion: 4 }), drafts: [saved("d1", 6)] }), { type: "load", id: "d1" });
  assert.deepEqual(
    bootPlan({ local: local({ draftId: "d1", serverVersion: 4, pending: true }), drafts: [saved("d1", 6)] }),
    { type: "conflict", id: "d1", currentVersion: 6 }
  );
});

test("otherwise the most recently edited saved resume opens", () => {
  assert.deepEqual(bootPlan({ local: null, drafts: [saved("d2", 1), saved("d1", 4)] }), { type: "load", id: "d2" });
  assert.deepEqual(bootPlan({ local: local({ empty: true }), drafts: [saved("d2", 1)] }), { type: "load", id: "d2" });
  assert.deepEqual(bootPlan({ local: local({ draftId: "gone", serverVersion: 2 }), drafts: [saved("d2", 1)] }), { type: "load", id: "d2" });
});

test("save failures are sorted into conflicts, outages worth retrying, deleted resumes and refusals", () => {
  assert.deepEqual(
    syncFailure({ response: { status: 409, data: { code: "DRAFT_CONFLICT", currentVersion: 7 } } }),
    { kind: "conflict", currentVersion: 7 }
  );

  for (const error of [{ code: "ERR_NETWORK" }, { code: "ECONNABORTED" }, { response: { status: 429 } }, { response: { status: 502 } }, { response: { status: 503 } }]) {
    assert.equal(syncFailure(error).kind, "retry", JSON.stringify(error));
  }

  assert.equal(syncFailure({ response: { status: 404 } }).kind, "missing");

  const limit = syncFailure({ response: { status: 409, data: { code: "DRAFT_LIMIT", message: "You can keep up to 10 resumes." } } });
  assert.deepEqual(limit, { kind: "refused", message: "You can keep up to 10 resumes." });

  assert.equal(syncFailure({ response: { status: 413, data: {} } }).kind, "refused");
  assert.ok(syncFailure({ response: { status: 413, data: {} } }).message);
});

test("retries back off exponentially, up to half a minute", () => {
  assert.deepEqual([0, 1, 2, 3, 4, 5, 9].map(retryDelay), [1000, 2000, 4000, 8000, 16000, 30000, 30000]);
});
