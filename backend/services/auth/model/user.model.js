import mongoose from "mongoose";

/**
 * A receipt for one recent coin charge.
 *
 * It is written in the same atomic update as the debit, so a charge can never
 * exist without the receipt that refunds it, and a retried charge carrying the
 * same id is recognised instead of charging twice.
 */
const coinHoldSchema = new mongoose.Schema(
  {
    id: { type: String, required: true },
    coins: { type: Number, required: true },
    action: { type: String, default: "unknown" },
    at: { type: Date, required: true },

    // Set when the caller promised to settle the charge once its work succeeds.
    // A hold still pending after the refund window paid for work that never
    // finished, and is refunded (lib/coin-sweeper.js). No default: legacy
    // holds, and settled ones, don't carry the field at all.
    pending: { type: Boolean },

    // When the work this charge paid for completed. A settled charge is final.
    settledAt: { type: Date },
  },
  { _id: false }
);

const userSchema = new mongoose.Schema(
  {
    firebaseUid: {
      type: String,
      required: true,
      unique: true,
      index: true,
    },

    name: {
      type: String,
      trim: true,
      default: "",
    },

    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
      index: true,
    },

    interviewCoin: {
      type: Number,
      default: 150,
      // Guards against a balance ever going negative through a bad write.
      min: 0,
    },

    coinHolds: {
      type: [coinHoldSchema],
      default: [],
    },

    // Receipt ids refunded before their charge arrived. A spend that times out
    // is refunded speculatively, and the charge must not land after that.
    voidedHolds: {
      type: [
        new mongoose.Schema(
          { id: { type: String, required: true }, at: { type: Date, required: true } },
          { _id: false }
        ),
      ],
      default: [],
      select: false,
    },

    // Ids of credits already applied (Razorpay order ids), so a credit retried
    // after a timeout is a no-op rather than a second payout.
    coinCredits: {
      type: [String],
      default: [],
      select: false,
    },
  },
  { timestamps: true }
);

// Refunds and settles look a receipt up by its id.
userSchema.index({ "coinHolds.id": 1 }, { name: "coin_hold_id" });

// The sweep looks for charges still pending past the refund window. Partial,
// so only accounts with paid work in flight (or orphaned) are in the index.
userSchema.index(
  { "coinHolds.pending": 1, "coinHolds.at": 1 },
  { name: "pending_coin_holds", partialFilterExpression: { "coinHolds.pending": true } }
);

const User = mongoose.model("User", userSchema);

export default User;
