import crypto from "node:crypto";

import razorpay from "../configs/razorpay.js";
import Billing from "../models/billing.model.js";
import { env, internalSecret } from "../../../shared/env.js";
import { pricingCatalogue } from "../../../shared/pricing.js";
import {
  asyncHandler,
  badGateway,
  badRequest,
  forbidden,
  notFound,
  requireUserId,
} from "../../../shared/http/http.js";

/**
 * Plan catalogue.
 *
 * Price and coin count are defined here, server-side, so the client can only
 * choose a plan id -- it can never name its own amount or coin quantity.
 */
const PLANS = {
  starter: {
    id: "starter",
    label: "Starter",
    amount: 199,
    interviewCoins: 300,
  },
};

/** Plans plus what each AI action costs, so the UI never hardcodes a price. */
export const listPlans = asyncHandler(async (_req, res) => {
  res.json({ success: true, plans: Object.values(PLANS), pricing: pricingCatalogue() });
});

export const createOrder = asyncHandler(async (req, res) => {
  const userId = requireUserId(req);
  const planId = String(req.body?.planId ?? "").toLowerCase();
  const plan = PLANS[planId];

  if (!plan) {
    throw badRequest(`Unknown plan "${planId}". Available: ${Object.keys(PLANS).join(", ")}`);
  }

  let order;
  try {
    order = await razorpay.orders.create({
      amount: plan.amount * 100, // paise
      currency: "INR",
      receipt: `rcpt_${Date.now()}_${userId.slice(-6)}`,
      notes: { userId, planId: plan.id },
    });
  } catch (error) {
    // Razorpay errors arrive with their own shape; surface something useful
    // instead of a bare 500.
    const reason = error?.error?.description || error?.message || "unknown error";
    throw badGateway(`Could not create the payment order (${reason})`);
  }

  await Billing.create({
    userId,
    planId: plan.id,
    amount: plan.amount,
    interviewCoins: plan.interviewCoins,
    razorpayOrderId: order.id,
    status: "created",
  });

  res.status(201).json({ success: true, order });
});

/**
 * Verify a Razorpay payment and deliver the coins.
 *
 * Coins are credited here, server-side, as part of the verified payment.
 * Previously the browser called verify and then separately asked the auth
 * service to add coins, which meant the credit could be triggered without ever
 * paying -- or replayed for more.
 */
export const verifyPayment = asyncHandler(async (req, res) => {
  const userId = requireUserId(req);

  const { razorpay_order_id, razorpay_payment_id, razorpay_signature } = req.body ?? {};

  // Strings only: an object here would reach the query below as an operator
  // ({"$regex": ...}) and let a caller probe for other users' order ids.
  const fields = [razorpay_order_id, razorpay_payment_id, razorpay_signature];

  if (fields.some((value) => typeof value !== "string" || !value)) {
    throw badRequest("razorpay_order_id, razorpay_payment_id and razorpay_signature are required");
  }

  const payment = await Billing.findOne({ razorpayOrderId: razorpay_order_id });

  if (!payment) throw notFound("Payment not found");

  // An order belongs to the user who created it; nobody else may settle it.
  if (String(payment.userId) !== userId) {
    throw forbidden("This payment belongs to a different account");
  }

  if (!isSignatureValid(razorpay_order_id, razorpay_payment_id, razorpay_signature)) {
    // Only an order still awaiting payment can be marked failed: a forged
    // request must never flag an order that was genuinely paid.
    await Billing.updateOne({ _id: payment._id, status: "created" }, { $set: { status: "failed" } });

    throw badRequest("Payment verification failed");
  }

  // Claim the order once. `creditStartedAt` marks an order settled by this
  // code, which always credits with the order id as the idempotency key.
  const claimed = await Billing.findOneAndUpdate(
    { _id: payment._id, coinsCredited: { $ne: true } },
    {
      $set: {
        status: "paid",
        razorpayPaymentId: razorpay_payment_id,
        razorpaySignature: razorpay_signature,
        coinsCredited: true,
        creditStartedAt: new Date(),
      },
    },
    { new: true }
  );

  const order = claimed ?? (await Billing.findById(payment._id));

  // Settled before credits carried an idempotency key, so auth may hold no
  // record of it and crediting again could pay twice. Keep the old answer.
  if (!claimed && !order?.creditStartedAt) {
    return res.status(200).json({
      success: true,
      message: "Payment already verified",
      alreadyCredited: true,
    });
  }

  /**
   * Credit on every verify, not only on the one that claimed the order.
   *
   * The claim used to be the only guard. Set before the credit, it stayed set
   * when the process died or the credit failed, and every retry then told a
   * user who had paid and received nothing that the coins were "already
   * credited". Auth credits each order id once, so a retry now delivers
   * missing coins and a replay delivers none.
   */
  let credit;

  try {
    credit = await creditCoins({
      userId,
      coins: order.interviewCoins,
      reason: `razorpay:${order.razorpayOrderId}`,
      creditId: order.razorpayOrderId,
    });
  } catch (error) {
    console.error(`[billing] payment ${order.razorpayOrderId} verified but coins not credited: ${error.message}`);

    throw badGateway(
      "Your payment was received, but the coins could not be added yet. Please confirm again in a moment; you will not be charged twice.",
      "COINS_NOT_CREDITED"
    );
  }

  if (!order.creditConfirmedAt) {
    const now = new Date();

    await Billing.updateOne({ _id: order._id }, { $set: { creditConfirmedAt: now, creditedAt: now } }).catch((error) =>
      console.error(`[billing] could not record the credit for ${order.razorpayOrderId}: ${error.message}`)
    );
  }

  res.status(200).json({
    success: true,
    message: credit.alreadyCredited ? "Payment already verified" : "Payment successful",
    alreadyCredited: Boolean(credit.alreadyCredited),
    interviewCoins: order.interviewCoins,
    interviewCoin: credit.interviewCoin,
  });
});

/** Constant-time comparison so the signature cannot be probed byte by byte. */
const isSignatureValid = (orderId, paymentId, signature) => {
  const expected = crypto
    .createHmac("sha256", env("RAZORPAY_KEY_SECRET"))
    .update(`${orderId}|${paymentId}`)
    .digest("hex");

  const provided = String(signature);

  if (provided.length !== expected.length) return false;

  return crypto.timingSafeEqual(Buffer.from(provided), Buffer.from(expected));
};

/** Call the auth service's internal credit endpoint with the shared secret. */
const creditCoins = async ({ userId, coins, reason, creditId }) => {
  const authUrl = env("AUTH_SERVICE_URL", "http://127.0.0.1:8001");

  const response = await fetch(`${authUrl}/internal/coins/credit`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-internal-key": internalSecret(),
    },
    body: JSON.stringify({ userId, coins, reason, creditId }),
    signal: AbortSignal.timeout(10_000),
  });

  const payload = await response.json().catch(() => ({}));

  if (!response.ok) {
    throw new Error(payload.message || `auth service returned ${response.status}`);
  }

  return payload;
};

export const getPaymentHistory = asyncHandler(async (req, res) => {
  const userId = requireUserId(req);

  const payments = await Billing.find({ userId })
    .sort({ createdAt: -1 })
    .limit(50)
    .select("planId amount interviewCoins status createdAt coinsCredited")
    .lean();

  res.json({ success: true, payments });
});
