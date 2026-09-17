import mongoose from "mongoose";

/**
 * One resume in a user's library.
 *
 * An account keeps up to MAX_RESUMES (lib/library.js). `isDefault` marks the
 * one interviews, roadmaps and the builder import use. A resume uploaded
 * without analysis (the free JD Match upload) has only its text and file name
 * until the user pays for the analysis.
 */
const resumeSchema = new mongoose.Schema({
    // Not unique any more: an account holds several resumes. Databases created
    // before the library still carry a unique userId_1 index until
    // backend/scripts/migrate-resume-library.mjs drops it.
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      required: true,
    },

    // The uploaded file's name without its extension, shown in the picker.
    fileName: {
      type: String,
      default: "",
      trim: true,
    },

    // Resumes stored before the library have no value here. The code reads a
    // missing flag as true (lib/library.js), and the migration backfills it.
    analysed: {
      type: Boolean,
      default: true,
    },

    isDefault: {
      type: Boolean,
      default: false,
    },

    extractedText: {
      type: String,
      required: true,
    },

    score: {
      type: Number,
      default: 0,
    },

    summary: {
      type: String,
      default: "",
    },

    name: {
      type: String,
      default: "",
    },

    email: {
      type: String,
      default: "",
    },

    phone: {
      type: String,
      default: "",
    },

    education: {
      type: [String],
      default: [],
    },

    skills: {
      type: [String],
      default: [],
    },

    projects: {
      type: [String],
      default: [],
    },

    experience: {
      type: [String],
      default: [],
    },

    strengths: {
      type: [String],
      default: [],
    },

    weaknesses: {
      type: [String],
      default: [],
    },

    missingSkills: {
      type: [String],
      default: [],
    },

    suggestedRole: {
      type: String,
      default: "",
    },

    recommendations: {
      type: [String],
      default: [],
    },

    // The full marking-scheme report for the latest analysis (analysis/analyse.js).
    // The flat fields above are derived from it for interview, roadmap and the builder.
    report: {
      type: mongoose.Schema.Types.Mixed,
      default: null,
    },

    // Claims the one free re-score of a pre-marking-scheme analysis, so parallel
    // requests can't each start an analysis (see upgradeReport).
    reportUpgradeStartedAt: {
      type: Date,
      default: null,
    },

    // sha256 of the text with whitespace collapsed (`fingerprint` in analysis/analyse.js).
    // Finds the same PDF uploaded again, and the saved analyses of this text.
    fileHash: {
      type: String,
      default: "",
    },

    // What reading the PDF found: { pageCount, links, truncated }. Kept so a resume
    // added without analysis can be analysed later with the same facts.
    pdfMeta: {
      type: mongoose.Schema.Types.Mixed,
      default: null,
    },
},{timestamps:true})

// Listing a library, newest first.
resumeSchema.index({ userId: 1, updatedAt: -1 })

// The same PDF uploaded again updates its entry instead of adding a copy.
resumeSchema.index({ userId: 1, fileHash: 1 })

// At most one default resume per account, enforced by the database.
resumeSchema.index(
  { userId: 1, isDefault: 1 },
  { unique: true, partialFilterExpression: { isDefault: true }, name: "one_default_resume_per_user" }
)

const Resume = mongoose.model("Resume" , resumeSchema)

export default Resume
