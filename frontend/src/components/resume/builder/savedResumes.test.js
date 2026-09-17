import { test } from "node:test";
import assert from "node:assert/strict";

import { SAVE_STATUSES, SAVE_STATUS_TEXT, editedLabel, saveStatus } from "./savedResumes.js";

const NOW = new Date("2026-09-13T12:00:00Z");

test("editedLabel says how long ago a resume was edited", () => {
  assert.equal(editedLabel("2026-09-13T11:59:40Z", NOW), "Edited just now");
  assert.equal(editedLabel("2026-09-13T11:55:00Z", NOW), "Edited 5 min ago");
  assert.equal(editedLabel("2026-09-13T09:00:00Z", NOW), "Edited 3 h ago");
  assert.match(editedLabel("2026-09-10T09:00:00Z", NOW), /^Edited 10 Sep/);
});

test("editedLabel: a clock a little ahead reads as just now, and a missing date gives no label", () => {
  assert.equal(editedLabel("2026-09-13T12:00:20Z", NOW), "Edited just now");
  assert.equal(editedLabel("not a date", NOW), "");
  assert.equal(editedLabel(undefined, NOW), "");
});

const BASE = { unreadable: false, sync: "saved", hasCurrent: true, empty: false, dirty: false };

test("saveStatus: a copy that can't be read, loading and every problem outrank the rest", () => {
  assert.equal(saveStatus({ ...BASE, unreadable: true, sync: "conflict" }), "unreadable");

  for (const sync of ["loading", "offline", "error", "conflict", "saving"]) {
    assert.equal(saveStatus({ ...BASE, sync, dirty: true }), sync);
  }
});

test("saveStatus: a resume not saved to the account yet waits to be saved, unless it is empty", () => {
  assert.equal(saveStatus({ ...BASE, sync: "idle", hasCurrent: false, empty: true, dirty: true }), "idle");
  assert.equal(saveStatus({ ...BASE, sync: "idle", hasCurrent: false, empty: false, dirty: false }), "pending");
});

test("saveStatus: changes the account hasn't confirmed are pending, otherwise all is saved", () => {
  assert.equal(saveStatus({ ...BASE, dirty: true }), "pending");
  assert.equal(saveStatus({ ...BASE, sync: "idle", dirty: true }), "pending");
  assert.equal(saveStatus(BASE), "saved");
});

test("every save status has text", () => {
  assert.deepEqual(Object.keys(SAVE_STATUS_TEXT).sort(), [...SAVE_STATUSES].sort());

  for (const status of SAVE_STATUSES) assert.ok(SAVE_STATUS_TEXT[status].length > 0, status);
});
