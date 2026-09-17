/**
 * Seed, or remove, an uploaded resume whose builder import is already cached,
 * for one user: for UI tests of "Import resume", with no model call.
 *
 *   cd backend && node scripts/seed-builder-import.mjs --user=<userId>
 *   cd backend && node scripts/seed-builder-import.mjs --user=<userId> --remove
 *
 * Writes a resume plus the extraction the resume service caches for it (keyed
 * by the resume id and the SHA-256 of its text), so POST
 * /api/resume/builder-import answers from the cache. Seeding replaces any
 * resume the user already has. DEVELOPMENT ONLY: it writes straight to MongoDB
 * and Redis and has no HTTP surface.
 */

import crypto from "node:crypto";
import mongoose from "mongoose";
import Redis from "ioredis";

import { loadBackendEnv } from "./load-env.mjs";

loadBackendEnv();

const userId = process.argv.find((arg) => arg.startsWith("--user="))?.split("=")[1] ?? "";
const REMOVE = process.argv.includes("--remove");

if (!/^[0-9a-f]{24}$/i.test(userId)) {
  console.error("Usage: node scripts/seed-builder-import.mjs --user=<24-character userId> [--remove]");
  process.exit(1);
}

const RESUME_TEXT = `AARAV MEHTA
Bengaluru, Karnataka | +91 91234 56789 | aarav.mehta@example.invalid | linkedin.com/in/aarav-mehta | github.com/aaravmehta

SUMMARY
Computer Science student who builds backend services in Go and Node.js.

EXPERIENCE
Backend Engineering Intern, Northwind Logistics, Bengaluru | Jan 2025 - Jun 2025
- Built a shipment tracking API in Go serving 40,000 requests a day
- Cut report generation time from 9 minutes to 2 by moving queries to PostgreSQL views

PROJECTS
QueueLite | Go, Redis | github.com/aaravmehta/queuelite
- Lightweight job queue with retries and dead-letter handling

EDUCATION
B.E. Computer Science, Lakeside Institute of Technology, Bengaluru | 2022 - 2026 | CGPA 8.7/10

SKILLS
Languages: Go, JavaScript, SQL
Frameworks: Node.js, Express, React
Databases: PostgreSQL, Redis

CERTIFICATIONS AND ACHIEVEMENTS
Google Cloud Digital Leader (2025)
Finalist, Smart India Hackathon 2024`;

/** The grounded profile the import agent produces for RESUME_TEXT. */
const PROFILE = {
  contact: {
    name: "Aarav Mehta",
    email: "aarav.mehta@example.invalid",
    phone: "+91 91234 56789",
    location: "Bengaluru, Karnataka",
    linkedin: "linkedin.com/in/aarav-mehta",
    github: "github.com/aaravmehta",
    links: [],
  },
  summary: "Computer Science student who builds backend services in Go and Node.js.",
  skillGroups: [
    { label: "Languages", skills: ["Go", "JavaScript", "SQL"] },
    { label: "Frameworks & Libraries", skills: ["Node.js", "Express", "React"] },
    { label: "Databases", skills: ["PostgreSQL", "Redis"] },
  ],
  experience: [
    {
      role: "Backend Engineering Intern",
      company: "Northwind Logistics",
      location: "Bengaluru",
      start: "2025-01",
      end: "2025-06",
      current: false,
      dateText: "",
      bullets: [
        { text: "Built a shipment tracking API in Go serving 40,000 requests a day" },
        { text: "Cut report generation time from 9 minutes to 2 by moving queries to PostgreSQL views" },
      ],
    },
  ],
  projects: [
    {
      name: "QueueLite",
      techStack: "Go, Redis",
      repoUrl: "github.com/aaravmehta/queuelite",
      liveUrl: "",
      start: "",
      end: "",
      current: false,
      dateText: "",
      bullets: [{ text: "Lightweight job queue with retries and dead-letter handling" }],
    },
  ],
  education: [
    {
      institution: "Lakeside Institute of Technology",
      degree: "B.E.",
      field: "Computer Science",
      location: "Bengaluru",
      start: "2022",
      end: "2026",
      current: true,
      dateText: "",
      scoreType: "cgpa",
      score: "8.7",
    },
  ],
  certifications: [{ name: "Google Cloud Digital Leader", issuer: "", date: "2025", link: "" }],
  achievements: [{ text: "Finalist, Smart India Hackathon 2024" }],
  positions: [],
  coursework: "",
};

await mongoose.connect(process.env.MONGODB_URL, { serverSelectionTimeoutMS: 10_000 });

// Redis only holds the get-resume cache here, so an unreachable Redis must not fail the seed.
const redis = new Redis(process.env.REDIS_URL ?? "redis://127.0.0.1:6379", { maxRetriesPerRequest: 1 });
redis.on("error", () => {});

const owner = new mongoose.Types.ObjectId(userId);
const resumes = mongoose.connection.collection("resumes");
const profiles = mongoose.connection.collection("builderprofiles");

try {
  await resumes.deleteMany({ userId: owner });
  await profiles.deleteMany({ userId: owner });

  if (REMOVE) {
    console.log(`Removed the seeded resume and builder import for ${userId}.`);
  } else {
    const now = new Date();

    const { insertedId } = await resumes.insertOne({
      userId: owner,
      extractedText: RESUME_TEXT,
      report: null,
      name: PROFILE.contact.name,
      email: PROFILE.contact.email,
      phone: PROFILE.contact.phone,
      summary: PROFILE.summary,
      suggestedRole: "Backend Developer",
      skills: PROFILE.skillGroups.flatMap((group) => group.skills),
      createdAt: now,
      updatedAt: now,
    });

    await profiles.insertOne({
      userId: owner,
      resumeId: insertedId,
      sourceHash: crypto.createHash("sha256").update(RESUME_TEXT).digest("hex"),
      status: "ready",
      claimedAt: now,
      profile: PROFILE,
      createdAt: now,
      updatedAt: now,
    });

    console.log(`Seeded an uploaded resume with a ready builder import for ${userId}.`);
  }

  // The resume service caches get-resume per user; drop it so the next read sees this change.
  await redis.del(`resume:${userId}`).catch((error) => {
    console.warn(`Could not clear the cached resume (${error.message}); the cache entry expires within 24 hours.`);
  });
} finally {
  await redis.quit().catch(() => {});
  await mongoose.disconnect().catch(() => {});
}
