/**
 * Database rules for the resume library, shared by the upload, library and JD
 * match controllers, so "which resume is the default" is decided in one place.
 */

import { cacheDel } from "../../../shared/redis/redis.js";
import { conflict, notFound } from "../../../shared/http/http.js";
import { resumeLibraryMigrated } from "../config/db.js";
import BuilderProfile from "../models/builderProfile.model.js";
import Resume from "../models/resume.model.js";
import ResumeAnalysis from "../models/resumeAnalysis.model.js";
import { MAX_RESUMES, libraryRoomProblem, pickFallbackDefault } from "./library.js";

/** The default resume is cached under the user, as it was when there was only one. */
export const resumeCacheKey = (userId) => `resume:${userId}`;

export const forgetCachedDefault = (userId) => cacheDel(resumeCacheKey(userId));

const libraryNotMigrated = () =>
  conflict("Keeping more than one resume is not available yet. Please try again later.", "RESUME_LIBRARY_NOT_MIGRATED");

/**
 * Refuse a new resume, before anything is charged, when the library is full,
 * or when the database still refuses a second resume per account (the
 * migration has not run; see config/db.js). Without that second check an
 * upload would be charged and run both model calls, only for the insert to
 * fail and refund.
 *
 * Callers read the PDF first on purpose: text already in the library updates
 * its entry and needs no room, so they call this only for new text. The upload
 * calls it again right before inserting, because its analysis runs in between.
 */
export const assertLibraryHasRoom = async (userId) => {
  const count = await Resume.countDocuments({ userId });
  const problem = libraryRoomProblem({ count, migrated: resumeLibraryMigrated() });

  if (problem === "RESUME_LIMIT") {
    throw conflict(
      `You can keep up to ${MAX_RESUMES} resumes. Delete one in the Resume Scorer, then try again.`,
      "RESUME_LIMIT"
    );
  }

  if (problem === "RESUME_LIBRARY_NOT_MIGRATED") throw libraryNotMigrated();
};

/**
 * Save a new resume. A duplicate-key error on `userId` alone means the
 * database still has the old one-resume-per-user index (the migration has not
 * run), which deserves a clearer answer than a generic 409. assertLibraryHasRoom
 * normally refuses first; this still catches a database migrated back, or a
 * first resume inserted by two requests at once.
 */
export const createResume = async (fields) => {
  try {
    return await Resume.create(fields);
  } catch (error) {
    const keys = Object.keys(error?.keyPattern ?? {});

    if (error?.code === 11000 && keys.length === 1 && keys[0] === "userId") {
      console.error("[resume] a second resume was refused by the old unique index; run scripts/migrate-resume-library.mjs");
      throw libraryNotMigrated();
    }

    throw error;
  }
};

/**
 * The resume interviews, roadmaps and the builder use: the one marked default,
 * or, for resumes stored before the migration, the newest analysed one.
 */
export const findDefaultResume = async (userId, projection = "-extractedText") =>
  (await Resume.findOne({ userId, isDefault: true }).select(projection).lean()) ??
  (await Resume.findOne({ userId, analysed: { $ne: false } })
    .sort({ updatedAt: -1, _id: -1 })
    .select(projection)
    .lean());

/** One resume, only if it belongs to this user. */
export const findOwnResume = (userId, resumeId, projection = "-extractedText") =>
  Resume.findOne({ _id: resumeId, userId }).select(projection).lean();

/**
 * Options for writes that only move the default flag. Without `timestamps: false`
 * Mongoose stamps `updatedAt`, and switching the default would reorder the library.
 */
const FLAG_WRITE = { timestamps: false };

/**
 * Make one of the user's resumes the default and clear the flag on the others.
 * Checks ownership first, so a wrong id can never leave the user with no default.
 */
export const makeDefault = async (userId, resumeId) => {
  if (!(await Resume.exists({ _id: resumeId, userId }))) {
    throw notFound("Resume not found", "RESUME_NOT_FOUND");
  }

  const switchDefault = async () => {
    await Resume.updateMany(
      { userId, isDefault: true, _id: { $ne: resumeId } },
      { $set: { isDefault: false } },
      FLAG_WRITE
    );
    await Resume.updateOne({ _id: resumeId, userId }, { $set: { isDefault: true } }, FLAG_WRITE);
  };

  try {
    await switchDefault();
  } catch (error) {
    // Two requests switching at once can collide on the one-default index.
    // One retry clears whichever resume the other request has just marked.
    if (error?.code !== 11000) throw error;

    await switchDefault();
  }

  await forgetCachedDefault(userId);
};

/** The user's resume with this text, so the same PDF uploaded twice updates one entry instead of filling the library. */
export const findLibraryResumeByHash = async (userId, fileHash, projection = "-extractedText") =>
  fileHash ? Resume.findOne({ userId, fileHash }).select(projection).lean() : null;

/**
 * Delete one resume together with what was derived from it: its saved score
 * reports (they quote the same personal details) and its builder import. If no
 * default is left, the newest analysed resume takes over.
 */
export const removeResume = async (userId, resumeId) => {
  const deleted = await Resume.findOneAndDelete({ _id: resumeId, userId }).select("_id isDefault fileHash").lean();

  if (!deleted) throw notFound("Resume not found", "RESUME_NOT_FOUND");

  // A second copy of the same text (only possible through a race) keeps the reports.
  if (deleted.fileHash && !(await Resume.exists({ userId, fileHash: deleted.fileHash }))) {
    await ResumeAnalysis.deleteMany({ userId, fileHash: deleted.fileHash });
  }

  await BuilderProfile.deleteMany({ resumeId: deleted._id });

  if (!(await Resume.exists({ userId, isDefault: true }))) {
    const remaining = await Resume.find({ userId }).select("_id analysed updatedAt").lean();
    const next = pickFallbackDefault(remaining);

    if (next) await Resume.updateOne({ _id: next._id, userId }, { $set: { isDefault: true } }, FLAG_WRITE);
  }

  await forgetCachedDefault(userId);

  return deleted;
};
