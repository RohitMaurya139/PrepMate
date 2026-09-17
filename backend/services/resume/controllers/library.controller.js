// The resume library: list, add without analysis (free), read one, analyse,
// choose the default and delete. Analysing follows the upload's rules: free
// when this text already has a saved report for the target role, otherwise
// paid. POST /upload still adds and analyses in one step for the Scorer and the
// interview setup.

import { asyncHandler, badRequest, conflict, notFound, requireUserId } from "../../../shared/http/http.js";
import { withCoins } from "../../../shared/coins.js";
import { analyseResume, fingerprint, legacyFields, normaliseRole, roleKey } from "../analysis/analyse.js";
import { RUBRIC_VERSION } from "../analysis/marks.js";
import extractPdf, { MAX_CHARS as MAX_STORED_TEXT } from "../config/pdf.js";
import { cleanFileName, isAnalysed, isResumeId, toLibrary, toLibraryItem, toPublicResume } from "../lib/library.js";
import {
  assertLibraryHasRoom,
  createResume,
  findDefaultResume,
  findLibraryResumeByHash,
  findOwnResume,
  forgetCachedDefault,
  makeDefault,
  removeResume,
} from "../lib/resumeStore.js";
import { discardUpload } from "../middleware/multer.js";
import Resume from "../models/resume.model.js";
import ResumeAnalysis from "../models/resumeAnalysis.model.js";

const LIST_FIELDS = "fileName name suggestedRole score analysed isDefault createdAt updatedAt";

const resumeIdFrom = (req) => {
  const { id } = req.params;

  if (!isResumeId(id)) throw badRequest("That resume id is not valid.", "INVALID_RESUME_ID");

  return id;
};

export const listResumes = asyncHandler(async (req, res) => {
  const userId = requireUserId(req);

  const resumes = await Resume.find({ userId }).select(LIST_FIELDS).lean();

  res.status(200).json({ success: true, data: toLibrary(resumes) });
});

/**
 * Save a PDF's text to the library without analysing it. Free: there is no
 * model call. The same text again returns its existing entry (200) instead of
 * adding a copy; a new entry is a 201.
 */
export const addResume = asyncHandler(async (req, res) => {
  const file = req.file;

  try {
    const userId = requireUserId(req);

    if (!file) throw badRequest("A resume PDF is required");

    const pdf = await extractPdf(file.path);
    const fileHash = fingerprint(pdf.text);

    const existing = await findLibraryResumeByHash(userId, fileHash, LIST_FIELDS);

    if (existing) {
      return res.status(200).json({ success: true, data: toLibraryItem(existing), existing: true });
    }

    // A new text needs room. Checked after reading, so a duplicate still resolves when the library is full.
    await assertLibraryHasRoom(userId);

    const created = await createResume({
      userId,
      extractedText: pdf.text,
      fileHash,
      pdfMeta: { pageCount: pdf.pageCount, links: pdf.links, truncated: pdf.truncated },
      fileName: cleanFileName(file.originalname),
      analysed: false,
      isDefault: false,
    });

    return res.status(201).json({ success: true, data: toLibraryItem(created.toObject()), existing: false });
  } finally {
    await discardUpload(file);
  }
});

export const getLibraryResume = asyncHandler(async (req, res) => {
  const userId = requireUserId(req);

  const resume = await findOwnResume(userId, resumeIdFrom(req));

  if (!resume) throw notFound("Resume not found", "RESUME_NOT_FOUND");

  res.status(200).json({ success: true, data: toPublicResume(resume) });
});

/**
 * Analyse a resume that was only added. Free when this text already has a
 * saved report for the target role; otherwise charged like an upload and
 * refunded if anything fails.
 */
export const analyseLibraryResume = asyncHandler(async (req, res) => {
  const userId = requireUserId(req);
  const resumeId = resumeIdFrom(req);
  const targetRole = normaliseRole(req.body?.targetRole);

  const stored = await findOwnResume(userId, resumeId, "extractedText fileHash pdfMeta analysed");

  if (!stored) throw notFound("Resume not found", "RESUME_NOT_FOUND");

  if (isAnalysed(stored)) throw conflict("This resume has already been analysed.", "RESUME_ALREADY_ANALYSED");

  const fileHash = stored.fileHash || fingerprint(stored.extractedText);
  const pdfMeta = stored.pdfMeta ?? {};
  const reuseKey = { userId, fileHash, rubricVersion: RUBRIC_VERSION, targetRoleKey: roleKey(targetRole) };

  /** Saves the report only while the resume is still unanalysed, so two clicks can't both store one. */
  const saveReport = async (report) => {
    const updated = await Resume.findOneAndUpdate(
      { _id: resumeId, userId, analysed: false },
      { $set: { ...legacyFields(report), report, fileHash, analysed: true } },
      { returnDocument: "after", projection: { extractedText: 0 }, lean: true }
    );

    if (updated) return updated;

    // Analysed by another request, or deleted, while the model was working. Inside withCoins this refunds.
    if (await Resume.exists({ _id: resumeId, userId })) {
      throw conflict("This resume has already been analysed.", "RESUME_ALREADY_ANALYSED");
    }

    throw notFound("Resume not found", "RESUME_NOT_FOUND");
  };

  // The same text against the same target role gets its saved report back at no cost.
  const saved = await ResumeAnalysis.findOne(reuseKey).sort({ createdAt: -1 }).lean();

  let analysed;
  let interviewCoin;

  if (saved) {
    analysed = await saveReport(saved.report);
  } else {
    const previous = await ResumeAnalysis.findOne({ userId }).sort({ createdAt: -1 }).select("score createdAt").lean();

    ({ result: analysed, interviewCoin } = await withCoins({ req, action: "resume-analysis" }, async () => {
      const report = {
        ...(await analyseResume({
          text: stored.extractedText,
          pageCount: pdfMeta.pageCount ?? null,
          links: pdfMeta.links ?? null,
          targetRole,
        })),
        truncated: pdfMeta.truncated ?? stored.extractedText.length >= MAX_STORED_TEXT,
        previous: previous ? { score: previous.score, analysedAt: previous.createdAt } : null,
        analysedAt: new Date().toISOString(),
      };

      const analysis = await ResumeAnalysis.create({ ...reuseKey, score: report.score, band: report.band, report });

      try {
        return await saveReport(report);
      } catch (error) {
        // A report is kept only together with its resume.
        await ResumeAnalysis.deleteOne({ _id: analysis._id }).catch(() => {});
        throw error;
      }
    }));
  }

  // The first analysed resume becomes the default, so interviews can use it.
  // The report is saved, and any charge settled, by now. So a failure here is
  // logged, not answered: an error would read as a failed analysis the user
  // paid for, and a retry would only get RESUME_ALREADY_ANALYSED.
  let isDefault = analysed.isDefault === true;

  try {
    if (!(await Resume.exists({ userId, isDefault: true }))) {
      await makeDefault(userId, resumeId);
      isDefault = true;
    }
  } catch (error) {
    console.error(`[resume] analysed resume ${resumeId} could not be made the default for ${userId}: ${error.message}`);

    // makeDefault may have got partway: answer with the flag as stored, and drop a cached default it may have left stale.
    isDefault = Boolean(await Resume.exists({ _id: resumeId, userId, isDefault: true }).catch(() => null));
    await forgetCachedDefault(userId);
  }

  res.status(200).json({
    success: true,
    message: saved
      ? "This resume was already analysed for that role, so the saved report was reused at no cost."
      : "Resume analyzed successfully",
    data: toPublicResume({ ...analysed, isDefault }),
    reused: Boolean(saved),
    interviewCoin,
  });
});

export const setDefaultResume = asyncHandler(async (req, res) => {
  const userId = requireUserId(req);
  const resumeId = resumeIdFrom(req);

  const resume = await findOwnResume(userId, resumeId, "analysed");

  if (!resume) throw notFound("Resume not found", "RESUME_NOT_FOUND");

  // Interviews and roadmaps personalise from the analysis, so the default needs one.
  if (!isAnalysed(resume)) {
    throw conflict("Score this resume before using it for interviews and roadmaps.", "RESUME_NOT_ANALYSED");
  }

  await makeDefault(userId, resumeId);

  res.status(200).json({ success: true, data: toPublicResume(await findDefaultResume(userId)) });
});

export const deleteLibraryResume = asyncHandler(async (req, res) => {
  const userId = requireUserId(req);

  await removeResume(userId, resumeIdFrom(req));

  const nextDefault = await findDefaultResume(userId);

  res.status(200).json({
    success: true,
    message: "Resume deleted",
    data: { defaultResume: nextDefault ? toPublicResume(nextDefault) : null },
  });
});
