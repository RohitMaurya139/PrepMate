/**
 * Remembering a Razorpay payment until the server has confirmed it.
 *
 * Checkout hands the browser a signed payment, and only the server's verify
 * step adds the coins. If that step failed (the auth service briefly down, the
 * connection dropped), the signed payment used to be thrown away, and a user
 * who had paid had no way to get their coins. It is now kept, per user, until
 * verification succeeds or is refused for good, and can be confirmed again.
 *
 * Pure functions with the storage passed in (no React, no window), so they can
 * be unit tested with `node --test`.
 */

const VERSION = 1;

const FIELDS = ["razorpay_order_id", "razorpay_payment_id", "razorpay_signature"];

export const pendingPaymentKey = (userId) => `fresherai:pending-payment:${userId}`;

/** The three fields verify needs, each a non-empty string, or null. */
export const toPendingPayment = (response) => {
  if (!response || typeof response !== "object") return null;

  const values = FIELDS.map((field) => response[field]);

  if (values.some((value) => typeof value !== "string" || !value)) return null;

  return Object.fromEntries(FIELDS.map((field, index) => [field, values[index]]));
};

export const parsePendingPayment = (raw) => {
  if (!raw) return null;

  try {
    const parsed = JSON.parse(raw);
    return parsed?.v === VERSION ? toPendingPayment(parsed.payment) : null;
  } catch {
    return null;
  }
};

export const savePendingPayment = (storage, userId, response) => {
  const payment = toPendingPayment(response);

  if (!storage || !userId || !payment) return;

  try {
    storage.setItem(pendingPaymentKey(userId), JSON.stringify({ v: VERSION, payment, savedAt: new Date().toISOString() }));
  } catch {
    // Storage full or blocked: the retry button on the page still works.
  }
};

export const loadPendingPayment = (storage, userId) => {
  if (!storage || !userId) return null;

  try {
    return parsePendingPayment(storage.getItem(pendingPaymentKey(userId)));
  } catch {
    return null;
  }
};

export const clearPendingPayment = (storage, userId) => {
  if (!storage || !userId) return;

  try {
    storage.removeItem(pendingPaymentKey(userId));
  } catch {
    // Nothing to do: a blocked storage has nothing saved either.
  }
};

/**
 * Whether a failed verification is worth retrying with the same payment.
 *
 * Refusals about the payment itself -- a bad signature, someone else's order,
 * an unknown order -- are final. Everything else (no response, an expired
 * session, rate limiting, a server error) may succeed later.
 */
export const isRetryableVerifyFailure = (status) => ![400, 403, 404].includes(status);
