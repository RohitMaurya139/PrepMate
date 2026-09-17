import { test } from "node:test";
import assert from "node:assert/strict";

import { duplicateKeyOn, upsertRecovery } from "./account.js";

const duplicate = (field) => ({ code: 11000, keyPattern: { [field]: 1 }, keyValue: { [field]: "taken" } });

const google = (overrides = {}) => ({
  uid: "firebase-uid-2",
  email: "someone@example.com",
  email_verified: true,
  ...overrides,
});

test("a duplicate key is recognised from either the pattern or the value", () => {
  assert.ok(duplicateKeyOn(duplicate("email"), "email"));
  assert.ok(duplicateKeyOn({ code: 11000, keyValue: { email: "taken" } }, "email"));
  assert.ok(!duplicateKeyOn(duplicate("email"), "firebaseUid"));
  assert.ok(!duplicateKeyOn({ code: 121 }, "email"), "a validation failure is not a collision");
  assert.ok(!duplicateKeyOn(undefined, "email"));
});

test("a Google account deleted and created again adopts its existing record", () => {
  // The account keeps its address but arrives with a new Firebase uid. The
  // upsert then collides on the unique email, and every sign-in used to fail
  // on that same key for ever.
  assert.equal(upsertRecovery(duplicate("email"), google()), "adopt");
});

test("an unverified email is never adopted", () => {
  // Otherwise anyone able to mint a token for an address they do not own could
  // take over the account already holding it.
  assert.equal(upsertRecovery(duplicate("email"), google({ email_verified: false })), "reject");
  assert.equal(upsertRecovery(duplicate("email"), google({ email_verified: undefined })), "reject");
  assert.equal(upsertRecovery(duplicate("email"), google({ email_verified: "true" })), "reject");
});

test("two first-time logins racing on the same uid read the winner back", () => {
  assert.equal(upsertRecovery(duplicate("firebaseUid"), google()), "retry-uid");
});

test("anything else is left to the caller", () => {
  assert.equal(upsertRecovery(new Error("connection lost"), google()), "rethrow");
  assert.equal(upsertRecovery(duplicate("somethingElse"), google()), "rethrow");
});
