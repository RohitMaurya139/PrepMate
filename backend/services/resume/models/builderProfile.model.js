import mongoose from "mongoose";

/**
 * A structured profile extracted from one uploaded resume, cached so importing
 * it into the builder costs one AI call per upload rather than one per click.
 *
 * Keyed by the resume and the SHA-256 of its extracted text: re-uploading the
 * same text reuses the extraction, new text gets a fresh one. `status` is a
 * claim, so two tabs importing at once share a single model call.
 */
const builderProfileSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      required: true,
      index: true,
    },

    resumeId: {
      type: mongoose.Schema.Types.ObjectId,
      required: true,
    },

    sourceHash: {
      type: String,
      required: true,
    },

    status: {
      type: String,
      enum: ["pending", "ready"],
      default: "pending",
    },

    claimedAt: {
      type: Date,
      default: Date.now,
    },

    profile: {
      type: mongoose.Schema.Types.Mixed,
      default: null,
    },
  },
  { timestamps: true, minimize: false }
);

builderProfileSchema.index({ resumeId: 1, sourceHash: 1 }, { unique: true });

// Personal details don't need to linger: extractions expire after 30 days unused.
builderProfileSchema.index({ updatedAt: 1 }, { expireAfterSeconds: 60 * 60 * 24 * 30 });

const BuilderProfile = mongoose.model("BuilderProfile", builderProfileSchema);

export default BuilderProfile;
