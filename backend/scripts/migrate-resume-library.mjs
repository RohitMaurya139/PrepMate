/**
 * One-off migration to the resume library (several resumes per account).
 *
 *   cd backend && node scripts/migrate-resume-library.mjs
 *
 * Run it once the resume service with the library code is deployed: the old
 * upload code relies on the unique index this drops. Idempotent, so safe to
 * run again. It
 *   1. creates the library's indexes (the ones resume.model.js declares), so
 *      lookups by user stay indexed even before a resume process has booted
 *      with the new model;
 *   2. drops the old unique `userId_1` index, which allowed one resume per user;
 *   3. marks every resume stored before the library as analysed (all of them were);
 *   4. stores each resume's text fingerprint, which uploads use to recognise the
 *      same PDF, and corrects any that no longer matches the stored text;
 *   5. gives each user without a default their newest analysed resume as the default.
 *
 * Step 4 reads every resume's text once per run. The end-to-end suite runs the
 * migration automatically before its tests.
 */

import crypto from "node:crypto";
import path from "node:path";
import { fileURLToPath } from "node:url";
import mongoose from "mongoose";

import { loadBackendEnv } from "./load-env.mjs";

const DUPLICATE_KEY = 11000;

/** The indexes resume.model.js declares, with the same keys, options and names, so mongoose treats them as its own. */
const LIBRARY_INDEXES = [
  { key: { userId: 1, updatedAt: -1 } },
  { key: { userId: 1, fileHash: 1 } },
  {
    key: { userId: 1, isDefault: 1 },
    unique: true,
    partialFilterExpression: { isDefault: true },
    name: "one_default_resume_per_user",
  },
];

/**
 * A copy of `fingerprint` in services/resume/analysis/analyse.js. That module
 * loads the model agents, which a migration should not. The unit test
 * migrate-resume-library.test.mjs fails if the two ever disagree.
 */
export const textFingerprint = (text) =>
  crypto.createHash("sha256").update(String(text ?? "").replace(/\s+/g, " ").trim()).digest("hex");

export const migrateResumeLibrary = async (db, { log = console.log } = {}) => {
  const resumes = db.collection("resumes");
  const summary = { droppedUniqueIndex: false, markedAnalysed: 0, hashesSet: 0, defaultsSet: 0 };

  // Before the old index goes, so no lookup by user is ever unindexed. On a
  // brand-new database this also creates the collection.
  await resumes.createIndexes(LIBRARY_INDEXES);

  const indexes = await resumes.indexes();

  if (indexes.some((index) => index.name === "userId_1" && index.unique)) {
    await resumes.dropIndex("userId_1");
    summary.droppedUniqueIndex = true;
  }

  const analysed = await resumes.updateMany({ analysed: { $exists: false } }, { $set: { analysed: true } });
  summary.markedAnalysed = analysed.modifiedCount;

  // Every stored fingerprint must describe the stored text, including one written before this ran.
  const stored = resumes.find({ extractedText: { $type: "string" } }).project({ extractedText: 1, fileHash: 1 });

  for await (const resume of stored) {
    const fileHash = textFingerprint(resume.extractedText);

    if (resume.fileHash !== fileHash) {
      await resumes.updateOne({ _id: resume._id }, { $set: { fileHash } });
      summary.hashesSet += 1;
    }
  }

  // One pass per user: whether an analysed resume is already the default, and
  // the newest analysed one, in the service's order (newest update, then newest id).
  const withoutDefault = resumes.aggregate(
    [
      { $match: { analysed: true } },
      { $sort: { userId: 1, updatedAt: -1, _id: -1 } },
      { $group: { _id: "$userId", hasDefault: { $max: "$isDefault" }, resumeId: { $first: "$_id" } } },
      { $match: { hasDefault: { $ne: true } } },
    ],
    { allowDiskUse: true }
  );

  for await (const { resumeId } of withoutDefault) {
    try {
      const result = await resumes.updateOne({ _id: resumeId }, { $set: { isDefault: true } });
      summary.defaultsSet += result.modifiedCount;
    } catch (error) {
      // The service chose a default for this user while the migration ran; that choice stands.
      if (error?.code !== DUPLICATE_KEY) throw error;
    }
  }

  // Everything else is explicitly not the default.
  await resumes.updateMany({ isDefault: { $exists: false } }, { $set: { isDefault: false } });

  log(`[migrate-resume-library] ${JSON.stringify(summary)}`);

  return summary;
};

/** True when this file was started with `node`, false when the e2e suite imports it. */
const isMain = () => {
  const entry = process.argv[1];

  if (!entry) return false;

  const self = fileURLToPath(import.meta.url);
  const started = path.resolve(entry);

  return process.platform === "win32" ? self.toLowerCase() === started.toLowerCase() : self === started;
};

if (isMain()) {
  loadBackendEnv();

  await mongoose.connect(process.env.MONGODB_URL, { serverSelectionTimeoutMS: 10_000 });

  try {
    await migrateResumeLibrary(mongoose.connection.db);
  } finally {
    await mongoose.disconnect();
  }
}
