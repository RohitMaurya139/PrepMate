import mongoose from "mongoose";

/** One job-description match analysis, kept so a paid result is not lost on reload. */
const jdMatchSchema = new mongoose.Schema(
    {
        userId: {
            type: mongoose.Schema.Types.ObjectId,
            required: true,
            index: true,
        },

        // The library resume this was matched against, and its label at the
        // time, so history stays readable after that resume changes or is deleted.
        resumeId: {
            type: mongoose.Schema.Types.ObjectId,
            default: null,
        },

        resumeLabel: {
            type: String,
            default: "",
            trim: true,
        },

        jobTitle: {
            type: String,
            default: "",
            trim: true,
        },

        company: {
            type: String,
            default: "",
            trim: true,
        },

        jobDescription: {
            type: String,
            required: true,
        },

        matchScore: {
            type: Number,
            default: 0,
            min: 0,
            max: 100,
        },

        verdict: {
            type: String,
            default: "",
        },

        matchedSkills: {
            type: [String],
            default: [],
        },

        missingKeywords: {
            type: [String],
            default: [],
        },

        strengths: {
            type: [String],
            default: [],
        },

        gaps: {
            type: [String],
            default: [],
        },

        tailoredBullets: {
            type: [String],
            default: [],
        },

        recommendations: {
            type: [String],
            default: [],
        },
    },
    { timestamps: true }
);

jdMatchSchema.index({ userId: 1, createdAt: -1 });

const JdMatch = mongoose.model("JdMatch", jdMatchSchema);

export default JdMatch;
