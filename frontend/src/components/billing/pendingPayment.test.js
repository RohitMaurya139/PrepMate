import { test } from "node:test";
import assert from "node:assert/strict";

import {
  clearPendingPayment,
  isRetryableVerifyFailure,
  loadPendingPayment,
  parsePendingPayment,
  pendingPaymentKey,
  savePendingPayment,
} from "./pendingPayment.js";

const memoryStorage = () => {
  const map = new Map();

  return {
    map,
    getItem: (key) => (map.has(key) ? map.get(key) : null),
    setItem: (key, value) => map.set(key, String(value)),
    removeItem: (key) => map.delete(key),
  };
};

const PAYMENT = { razorpay_order_id: "order_1", razorpay_payment_id: "pay_1", razorpay_signature: "sig_1" };

test("a payment is kept per user until it is cleared", () => {
  const storage = memoryStorage();

  savePendingPayment(storage, "alice", { ...PAYMENT, extra: "dropped" });

  assert.deepEqual(loadPendingPayment(storage, "alice"), PAYMENT);
  assert.equal(loadPendingPayment(storage, "bob"), null);
  assert.equal(storage.map.has(pendingPaymentKey("alice")), true);

  clearPendingPayment(storage, "alice");

  assert.equal(loadPendingPayment(storage, "alice"), null);
});

test("incomplete, corrupt or outdated data is ignored", () => {
  assert.equal(parsePendingPayment(null), null);
  assert.equal(parsePendingPayment("{not json"), null);
  assert.equal(parsePendingPayment(JSON.stringify({ v: 99, payment: PAYMENT })), null);
  assert.equal(parsePendingPayment(JSON.stringify({ v: 1, payment: { ...PAYMENT, razorpay_signature: 5 } })), null);

  const storage = memoryStorage();
  savePendingPayment(storage, "alice", { razorpay_order_id: "order_1" });

  assert.equal(storage.map.size, 0);
});

test("nothing is stored without a user, and a failing storage never throws", () => {
  const storage = memoryStorage();
  savePendingPayment(storage, null, PAYMENT);
  assert.equal(storage.map.size, 0);

  const broken = {
    getItem() {
      throw new Error("blocked");
    },
    setItem() {
      throw new Error("full");
    },
    removeItem() {
      throw new Error("blocked");
    },
  };

  assert.doesNotThrow(() => savePendingPayment(broken, "alice", PAYMENT));
  assert.equal(loadPendingPayment(broken, "alice"), null);
  assert.doesNotThrow(() => clearPendingPayment(broken, "alice"));
});

test("only refusals about the payment itself are final", () => {
  for (const status of [400, 403, 404]) {
    assert.equal(isRetryableVerifyFailure(status), false, String(status));
  }

  for (const status of [undefined, 401, 429, 500, 502, 503, 504]) {
    assert.equal(isRetryableVerifyFailure(status), true, String(status));
  }
});
