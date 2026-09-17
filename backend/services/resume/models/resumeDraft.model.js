import mongoose from "mongoose";

/**
 * A resume made in the resume builder.
 *
 * `data` is the builder's version 2 resume, checked by lib/draft-spec before
 * every write. `version` goes up with each save, so a save based on an older
 * version (another tab, another device) is refused instead of overwriting it.
 * Separate from the uploaded `Resume`, which the scorer and JD Match analyse.
 */
const resumeDraftSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      required: true,
    },

    title: {
      type: String,
      required: true,
      trim: true,
      maxlength: 80,
    },

    schemaVersion: {
      type: Number,
      default: 2,
    },

    data: {
      type: mongoose.Schema.Types.Mixed,
      required: true,
    },

    version: {
      type: Number,
      default: 1,
      min: 1,
    },
  },
  { timestamps: true, minimize: false }
);

// The builder lists an account's resumes, most recently edited first.
resumeDraftSchema.index({ userId: 1, updatedAt: -1 });

const ResumeDraft = mongoose.model("ResumeDraft", resumeDraftSchema);

export default ResumeDraft;
