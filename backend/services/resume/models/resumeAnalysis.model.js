import mongoose from "mongoose";

/**
 * One saved report per analysis run.
 *
 * Gives the scorer a history (so a report can say "48 last time, 56 now") and
 * lets an identical upload, against the same target role and rubric version,
 * return the saved report instead of charging again. Keyed by user and file
 * hash rather than by resume, so it keeps working if accounts later hold
 * several resumes.
 */
const resumeAnalysisSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, required: true },
    fileHash: { type: String, required: true },
    rubricVersion: { type: String, required: true },
    targetRoleKey: { type: String, default: "" },
    score: { type: Number, required: true, min: 0, max: 100 },
    band: { type: String, required: true },
    report: { type: mongoose.Schema.Types.Mixed, required: true },
  },
  { timestamps: true, collection: "resumeanalyses" }
);

resumeAnalysisSchema.index({ userId: 1, createdAt: -1 });
resumeAnalysisSchema.index({ userId: 1, fileHash: 1, rubricVersion: 1, targetRoleKey: 1 });

const ResumeAnalysis = mongoose.model("ResumeAnalysis", resumeAnalysisSchema);

export default ResumeAnalysis;
