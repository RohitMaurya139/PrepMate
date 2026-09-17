import mongoose from "mongoose";

const billingSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },

    planId: {
      type: String,
      required: true,
    },

    amount: {
      type: Number,
      required: true,
    },

    interviewCoins: {
      type: Number,
      required: true,
    },

    razorpayOrderId: {
      type: String,
      required: true,
      // Unique so a replayed webhook/verify can never create a second record.
      unique: true,
      index: true,
    },

    razorpayPaymentId: String,
    razorpaySignature: String,

    status: {
      type: String,
      enum: ["created", "paid", "failed"],
      default: "created",
      index: true,
    },

    /**
     * Idempotency flag for coin delivery. Kept separate from `status` because
     * "payment verified" and "coins actually credited" are two different
     * facts, and a retry must be able to finish the second one.
     */
    coinsCredited: {
      type: Boolean,
      default: false,
    },

    creditedAt: Date,

    /**
     * Set when a verify claims the order and credits it with the order id as
     * auth's idempotency key, which makes crediting it again safe. Orders
     * without it were settled by older code and are never credited again.
     */
    creditStartedAt: Date,

    /** When auth confirmed the coins (or confirmed they had already arrived). */
    creditConfirmedAt: Date,
  },
  { timestamps: true }
);

const Billing = mongoose.model("Billing", billingSchema);

export default Billing;
