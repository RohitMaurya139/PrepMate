// Upload flow: pdf -> temp file -> text, pages and links -> the library resume
// with the same text, or room for a new one -> saved report for the same text
// and target role (free) or charge coins -> checks + two model calls -> marks
// -> mongo (history + library resume, which becomes the default) -> redis
// cache -> temp file deleted (always, even on failure).

import { cacheGet, cacheSet } from "../../../shared/redis/redis.js";
import { asyncHandler, badRequest, conflict, notFound, requireUserId } from "../../../shared/http/http.js";
import { withCoins } from "../../../shared/coins.js";
import { analyseResume, fingerprint, legacyFields, normaliseRole, roleKey } from "../analysis/analyse.js";
import { RUBRIC_VERSION } from "../analysis/marks.js";
import extractPdf, { MAX_CHARS as MAX_STORED_TEXT } from "../config/pdf.js";
import { cleanFileName, isAnalysed, isResumeId, toPublicResume } from "../lib/library.js";
import {
  assertLibraryHasRoom,
  createResume,
  findDefaultResume,
  findLibraryResumeByHash,
  findOwnResume,
  forgetCachedDefault,
  makeDefault,
  removeResume,
  resumeCacheKey,
} from "../lib/resumeStore.js";
import { discardUpload } from "../middleware/multer.js";
import Resume from "../models/resume.model.js";
import ResumeAnalysis from "../models/resumeAnalysis.model.js";

const CACHE_TTL_SECONDS = 60 * 60 * 24;

/** Writes that only claim or release the free re-score, so they don't reorder the library. */
const CLAIM_WRITE = { timestamps: false };

export const uploadResume = asyncHandler(async (req, res) => {
  // Declared outside the try so the cleanup path can always see it. Previously
  // `const file = req.file` lived inside the try, and the catch block that
  // referenced it threw a ReferenceError on every failed upload.
  const file = req.file;

  try {
    const userId = requireUserId(req);

    if (!file) throw badRequest("A resume PDF is required");

    const targetRole = normaliseRole(req.body?.targetRole);

    // Read the PDF before charging: an unreadable file must not cost coins.
    const pdf = await extractPdf(file.path);
    const fileHash = fingerprint(pdf.text);
    const pdfMeta = { pageCount: pdf.pageCount, links: pdf.links, truncated: pdf.truncated };

    // The same text again updates its library entry. A new text needs room,
    // checked here, before anything is charged.
    const existing = await findLibraryResumeByHash(userId, fileHash, "_id");

    if (!existing) await assertLibraryHasRoom(userId);

    const reuseKey = {
      userId,
      fileHash,
      rubricVersion: RUBRIC_VERSION,
      targetRoleKey: roleKey(targetRole),
    };

    /**
     * The resume is persisted in this one call: the entry with the same text,
     * or a new one. Either way it is marked analysed (the entry may have been
     * added from the JD Match page without a score) and becomes the default,
     * which is what replacing the only resume used to mean.
     */
    const saveResume = async (report) => {
      const fields = { ...legacyFields(report), report, extractedText: pdf.text, pdfMeta, analysed: true };

      let stored;
      let createdId = null;

      if (existing) {
        stored = await Resume.findOneAndUpdate(
          { _id: existing._id, userId },
          { $set: fields },
          { returnDocument: "after", lean: true }
        );

        // Deleted while the analysis ran. Inside withCoins this refunds.
        if (!stored) throw notFound("Resume not found", "RESUME_NOT_FOUND");
      } else {
        // Again, right before inserting: the analysis ran for up to a minute
        // after the first check, and another upload may have filled the
        // library meanwhile. Inside withCoins this refunds.
        await assertLibraryHasRoom(userId);

        const created = await createResume({
          userId,
          ...fields,
          fileHash,
          fileName: cleanFileName(file.originalname),
          isDefault: false,
        });

        createdId = created._id;
        stored = created.toObject();
      }

      try {
        await makeDefault(userId, stored._id);
      } catch (error) {
        // A new entry is kept only when the whole save succeeds. Left behind
        // after the refund, it would be a scored resume for free, and uploading
        // the PDF again would charge a second time. Only the entry this request
        // created goes: an updated one was already the user's. A plain delete,
        // not removeResume, which would also drop earlier saved reports of this text.
        if (createdId) await Resume.deleteOne({ _id: createdId, userId }).catch(() => {});

        // makeDefault may have moved the flag before failing.
        await forgetCachedDefault(userId);
        throw error;
      }

      return { ...stored, isDefault: true };
    };

    // The same text against the same target role gets its saved report back
    // at no cost. Re-uploading used to charge again and could change the advice.
    const saved = await ResumeAnalysis.findOne(reuseKey).sort({ createdAt: -1 }).lean();

    let resume;
    let interviewCoin;

    if (saved) {
      resume = await saveResume(saved.report);
    } else {
      const previous = await ResumeAnalysis.findOne({ userId }).sort({ createdAt: -1 }).select("score createdAt").lean();

      // History and resume are saved inside withCoins, so a failure refunds.
      ({ result: resume, interviewCoin } = await withCoins({ req, action: "resume-analysis" }, async () => {
        const report = {
          ...(await analyseResume({ text: pdf.text, pageCount: pdf.pageCount, links: pdf.links, targetRole })),
          truncated: pdf.truncated,
          previous: previous ? { score: previous.score, analysedAt: previous.createdAt } : null,
          analysedAt: new Date().toISOString(),
        };

        const analysis = await ResumeAnalysis.create({ ...reuseKey, score: report.score, band: report.band, report });

        try {
          return await saveResume(report);
        } catch (error) {
          // A report is kept only together with its resume.
          await ResumeAnalysis.deleteOne({ _id: analysis._id }).catch(() => {});
          throw error;
        }
      }));
    }

    const data = toPublicResume(resume);

    await cacheSet(resumeCacheKey(userId), data, CACHE_TTL_SECONDS);

    // makeDefault cleared the cache well before this write, so a default switch
    // in between (from another tab) would leave get-resume serving this resume
    // for a day. Checked after writing: a switch that lands later clears the
    // cache itself. The upload may already be paid for, so this never fails the
    // request; if the check can't run, the entry is dropped to be safe.
    const stillDefault = await findDefaultResume(userId, "_id").then(
      (current) => String(current?._id) === String(resume._id),
      () => false
    );

    if (!stillDefault) await forgetCachedDefault(userId);

    return res.status(200).json({
      success: true,
      message: saved
        ? "You've already analysed this resume for that role, so your saved report was reused at no cost."
        : "Resume analyzed successfully",
      data,
      reused: Boolean(saved),
      interviewCoin,
    });
  } finally {
    // Always remove the temp upload, success or failure.
    await discardUpload(file);
  }
});

export const getResume = asyncHandler(async (req, res) => {
  const userId = requireUserId(req);

  const cached = await cacheGet(resumeCacheKey(userId));

  if (cached) {
    // toPublicResume here too, for entries cached before extractedText was dropped.
    return res.status(200).json({ success: true, source: "redis", data: toPublicResume(cached) });
  }

  // The default resume: what interviews, roadmaps and the builder import use.
  const resume = await findDefaultResume(userId);

  if (!resume) throw notFound("Resume not found");

  const data = toPublicResume(resume);

  await cacheSet(resumeCacheKey(userId), data, CACHE_TTL_SECONDS);

  res.status(200).json({ success: true, source: "mongodb", data });
});

/** How long a started free re-score keeps other requests out, in case the process dies mid-analysis. */
const UPGRADE_CLAIM_MS = 5 * 60 * 1000;

const reportExists = () =>
  conflict("This resume already has a marking-scheme report. Upload a new version to score it again.", "REPORT_EXISTS");

/**
 * Re-score an analysis made before the marking scheme, from the text saved at
 * upload: free, and only once per resume. The atomic claim lets exactly one
 * request run the analysis, so repeated clicks can't spend the shared model budget.
 * The saved text has no page count or link annotations, so those checks are skipped.
 * Re-scores the resume in `resumeId`, or the default when none is sent.
 */
export const upgradeReport = asyncHandler(async (req, res) => {
  const userId = requireUserId(req);
  const targetRole = normaliseRole(req.body?.targetRole);
  const resumeId = req.body?.resumeId;

  if (resumeId !== undefined && resumeId !== null && resumeId !== "" && !isResumeId(resumeId)) {
    throw badRequest("That resume id is not valid.", "INVALID_RESUME_ID");
  }

  const current = resumeId
    ? await findOwnResume(userId, resumeId, "report analysed")
    : await findDefaultResume(userId, "report analysed");

  if (!current) {
    throw resumeId
      ? notFound("Resume not found", "RESUME_NOT_FOUND")
      : notFound("Upload your resume in the Resume Scorer first.", "RESUME_REQUIRED");
  }

  // A resume added without a score has no report either, but its first analysis is paid.
  if (!isAnalysed(current)) {
    throw conflict("Score this resume first. The free re-score is only for older analyses.", "RESUME_NOT_ANALYSED");
  }

  if (current.report) throw reportExists();

  const claimed = await Resume.findOneAndUpdate(
    {
      _id: current._id,
      userId,
      analysed: { $ne: false },
      report: null,
      $or: [{ reportUpgradeStartedAt: null }, { reportUpgradeStartedAt: { $lt: new Date(Date.now() - UPGRADE_CLAIM_MS) } }],
    },
    { $set: { reportUpgradeStartedAt: new Date() } },
    { returnDocument: "after", projection: { extractedText: 1 }, lean: true, ...CLAIM_WRITE }
  );

  if (!claimed) {
    throw conflict("Your new report is already being prepared. Refresh the page in a minute.", "UPGRADE_IN_PROGRESS");
  }

  try {
    const storedHash = fingerprint(claimed.extractedText);

    const report = {
      ...(await analyseResume({ text: claimed.extractedText, pageCount: null, links: null, targetRole })),
      upgradedFromStoredText: true,
      truncated: claimed.extractedText.length >= MAX_STORED_TEXT,
      previous: null,
      analysedAt: new Date().toISOString(),
    };

    const analysis = await ResumeAnalysis.create({
      userId,
      fileHash: storedHash,
      rubricVersion: RUBRIC_VERSION,
      targetRoleKey: roleKey(targetRole),
      score: report.score,
      band: report.band,
      report,
    });

    // The same document, no upsert, and only while it still has no report: if
    // the resume was deleted mid-analysis the deletion wins, and if a paid
    // upload of the same PDF saved a full report meanwhile (with the page and
    // link checks this one skips), that report stays. Like every write that
    // stores a report, this marks the resume analysed and records its text's fingerprint.
    const resume = await Resume.findOneAndUpdate(
      { _id: claimed._id, userId, report: null },
      { $set: { ...legacyFields(report), report, analysed: true, fileHash: storedHash } },
      { returnDocument: "after" }
    );

    if (!resume) {
      // Don't leave a report of deleted personal data behind, or a second report beside the one that won.
      await ResumeAnalysis.deleteOne({ _id: analysis._id }).catch(() => {});

      if (await Resume.exists({ _id: claimed._id, userId })) throw reportExists();

      throw notFound("Resume not found", "RESUME_NOT_FOUND");
    }

    // The re-scored resume need not be the default, so the cached default is dropped rather than overwritten.
    await forgetCachedDefault(userId);

    return res.status(200).json({
      success: true,
      message: "Your resume was re-scored with the new marking scheme, at no cost.",
      data: toPublicResume(resume),
    });
  } catch (error) {
    // Release the claim so the user can try again straight away.
    await Resume.updateOne(
      { _id: claimed._id, userId, report: null },
      { $set: { reportUpgradeStartedAt: null } },
      CLAIM_WRITE
    ).catch(() => {});
    throw error;
  }
});

/** Kept for older clients: deletes the default resume. The library routes delete by id. */
export const deleteResume = asyncHandler(async (req, res) => {
  const userId = requireUserId(req);

  const resume = await findDefaultResume(userId, "_id");

  if (!resume) throw notFound("Resume not found");

  // Only this resume's saved reports and builder import go with it; the rest of the library keeps theirs.
  await removeResume(userId, resume._id);

  res.status(200).json({ success: true, message: "Resume deleted" });
});
