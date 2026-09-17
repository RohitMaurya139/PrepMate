/**
 * Seed, or remove, an analysed resume for one user: for UI tests and demos.
 *
 *   cd backend && node scripts/seed-scorer-report.mjs --user=<userId>
 *   cd backend && node scripts/seed-scorer-report.mjs --user=<userId> --remove
 *
 * The report comes from the real analysis pipeline (checks, marks, ranking)
 * run on the PLANTED sample with canned model replies, so it needs no API key
 * and is identical every time. DEVELOPMENT ONLY: it writes straight to MongoDB
 * and Redis and has no HTTP surface.
 */

import mongoose from "mongoose";
import Redis from "ioredis";

import { loadBackendEnv } from "./load-env.mjs";
import { analyseResume, fingerprint, legacyFields, roleKey } from "../services/resume/analysis/analyse.js";
import { PLANTED, SAMPLE_EVALUATION, SAMPLE_PROFILE } from "../services/resume/analysis/fixtures.js";
import { RUBRIC_VERSION } from "../services/resume/analysis/marks.js";

loadBackendEnv();

const userId = process.argv.find((arg) => arg.startsWith("--user="))?.split("=")[1] ?? "";
const REMOVE = process.argv.includes("--remove");
const TARGET_ROLE = "Full Stack Developer";
const DAY_MS = 24 * 60 * 60 * 1000;

if (!/^[0-9a-f]{24}$/i.test(userId)) {
  console.error("Usage: node scripts/seed-scorer-report.mjs --user=<24-character userId> [--remove]");
  process.exit(1);
}

await mongoose.connect(process.env.MONGODB_URL, { serverSelectionTimeoutMS: 10_000 });

// Redis only holds a 24-hour cache here, so an unreachable Redis must not fail the seed.
const redis = new Redis(process.env.REDIS_URL ?? "redis://127.0.0.1:6379", { maxRetriesPerRequest: 1 });
redis.on("error", () => {});

const owner = new mongoose.Types.ObjectId(userId);
const resumes = mongoose.connection.collection("resumes");
const analyses = mongoose.connection.collection("resumeanalyses");

try {
  if (REMOVE) {
    await resumes.deleteMany({ userId: owner });
    await analyses.deleteMany({ userId: owner });
    console.log(`Removed the seeded resume and reports for ${userId}.`);
  } else if (process.argv.includes("--legacy")) {
    // An analysis from before the marking scheme: flat fields as the old prompt
    // returned them for PLANTED (empty weaknesses included), and no report.
    const now = new Date();

    await resumes.updateOne(
      { userId: owner, isDefault: true },
      {
        $set: {
          userId: owner,
          extractedText: PLANTED,
          fileName: "planted-sample",
          fileHash: fingerprint(PLANTED),
          analysed: true,
          isDefault: true,
          report: null,
          name: SAMPLE_PROFILE.name,
          email: SAMPLE_PROFILE.email,
          phone: SAMPLE_PROFILE.phone,
          summary: SAMPLE_PROFILE.summary,
          suggestedRole: "Full Stack Web Developer",
          score: 78,
          skills: [...SAMPLE_PROFILE.skills.technical, ...SAMPLE_PROFILE.skills.tools],
          projects: [],
          education: [],
          experience: [],
          strengths: ["Hard working", "Team player"],
          weaknesses: [],
          missingSkills: ["TypeScript", "Docker", "AWS or other cloud platforms"],
          recommendations: [
            "Add a professional LinkedIn profile link.",
            "Quantify internship contributions (e.g., reduced bug resolution time by X%).",
          ],
          updatedAt: now,
        },
        $setOnInsert: { createdAt: now },
      },
      { upsert: true }
    );

    console.log(`Seeded a pre-marking-scheme analysis for ${userId}: 78/100 and no report.`);
  } else {
    const agents = {
      extractProfile: async () => ({ value: SAMPLE_PROFILE, provider: "seed", model: "canned" }),
      evaluateResume: async () => ({ value: SAMPLE_EVALUATION, provider: "seed", model: "canned" }),
    };

    const analysed = await analyseResume({ text: PLANTED, pageCount: 1, links: [], targetRole: TARGET_ROLE }, agents);
    const now = new Date();

    const report = {
      ...analysed,
      truncated: false,
      // A believable earlier attempt, so the "since last upload" state renders.
      previous: { score: Math.max(0, analysed.score - 8), analysedAt: new Date(now.getTime() - 11 * DAY_MS) },
      analysedAt: now.toISOString(),
    };

    await analyses.insertOne({
      userId: owner,
      fileHash: fingerprint(PLANTED),
      rubricVersion: RUBRIC_VERSION,
      targetRoleKey: roleKey(TARGET_ROLE),
      score: report.score,
      band: report.band,
      report,
      createdAt: now,
      updatedAt: now,
    });

    await resumes.updateOne(
      { userId: owner, isDefault: true },
      {
        $set: {
          ...legacyFields(report),
          report,
          userId: owner,
          extractedText: PLANTED,
          fileName: "planted-sample",
          fileHash: fingerprint(PLANTED),
          analysed: true,
          isDefault: true,
          updatedAt: now,
        },
        $setOnInsert: { createdAt: now },
      },
      { upsert: true }
    );

    console.log(`Seeded an analysed resume for ${userId}: ${report.score}/100, ${report.band}.`);
  }

  // The resume service caches get-resume per user; drop it so the next read sees this change.
  await redis.del(`resume:${userId}`).catch((error) => {
    console.warn(`Could not clear the cached resume (${error.message}); the cache entry expires within 24 hours.`);
  });
} finally {
  await redis.quit().catch(() => {});
  await mongoose.disconnect().catch(() => {});
}
