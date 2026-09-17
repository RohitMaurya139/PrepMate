// The resume builder's server side. Import is free (the upload was paid for)
// and cached per uploaded text. Bullet rewrites, scoring and tailoring are
// paid, and validate before charging so a bad request never costs coins.

import crypto from "node:crypto";
import mongoose from "mongoose";

import { withCoins } from "../../../shared/coins.js";
import { AppError, asyncHandler, badRequest, notFound, requireUserId } from "../../../shared/http/http.js";
import { clampText } from "../../../shared/prompt-input.js";
import { bulletAssistAgent } from "../agents/assist.agent.js";
import { draftScoreAgent } from "../agents/draftScore.agent.js";
import { profileAgent } from "../agents/profile.agent.js";
import { tailorAgent } from "../agents/tailor.agent.js";
import { BULLET_MODES } from "../lib/bullet-options.js";
import { buildHandles } from "../lib/draft-handles.js";
import { combineScore, staticChecks } from "../lib/draft-score.js";
import { isDraftEmpty, sanitiseDraft } from "../lib/draft-spec.js";
import { findDefaultResume } from "../lib/resumeStore.js";
import BuilderProfile from "../models/builderProfile.model.js";
import Resume from "../models/resume.model.js";

const POLL_MS = 1000;
const WAIT_LIMIT_MS = 60_000;

/** A claim this old belongs to a request that died; the next request may take it over. */
const STALE_CLAIM_MS = 120_000;

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const sha256 = (text) => crypto.createHash("sha256").update(text).digest("hex");

const importInProgress = () =>
  new AppError("Your resume is still being imported. Please try again in a moment.", 409, "IMPORT_IN_PROGRESS");

/** Wait for another request's extraction: "ready" with the profile, "gone" if it failed, or "timeout". */
const waitForProfile = async (key) => {
  const deadline = Date.now() + WAIT_LIMIT_MS;

  while (Date.now() < deadline) {
    await sleep(POLL_MS);

    const current = await BuilderProfile.findOne(key).select("status profile").lean();

    if (!current) return { state: "gone" };
    if (current.status === "ready") return { state: "ready", profile: current.profile };
  }

  return { state: "timeout" };
};

/**
 * Claim the extraction for this resume text. Resolves to the existing record,
 * or null when this request inserted the claim and must do the work itself.
 */
const claim = async (key, userId) => {
  try {
    return await BuilderProfile.findOneAndUpdate(
      key,
      { $setOnInsert: { userId, status: "pending", claimedAt: new Date() } },
      { upsert: true, new: false }
    ).lean();
  } catch (error) {
    // Two first imports raced on the unique index; the other one holds the claim.
    if (error?.code === 11000) return BuilderProfile.findOne(key).lean();
    throw error;
  }
};

const sendProfile = (res, profile, source) => res.status(200).json({ success: true, source, data: profile });

/**
 * POST /builder-import { resumeId? }
 *
 * The user's uploaded resume as structured builder data: entries with roles,
 * dates and bullets, grounded in the resume's own text.
 */
export const importBuilderProfile = asyncHandler(async (req, res) => {
  const userId = requireUserId(req);
  const requestedId = req.body?.resumeId;

  if (requestedId !== undefined && !mongoose.isValidObjectId(requestedId)) {
    throw badRequest("That resume id is not valid.");
  }

  // An explicit id imports that resume. Otherwise the default, the one
  // interviews and roadmaps use: the newest resume could be one only added
  // from JD Match, never analysed and not the one the user chose.
  const resume = requestedId
    ? await Resume.findOne({ _id: requestedId, userId }).select("extractedText").lean()
    : await findDefaultResume(userId, "extractedText");

  if (!resume?.extractedText) {
    throw notFound("Upload your resume in the Resume Scorer first, then import it here.", "RESUME_REQUIRED");
  }

  const key = { resumeId: resume._id, sourceHash: sha256(resume.extractedText) };
  const existing = await claim(key, userId);

  if (existing?.status === "ready") return sendProfile(res, existing.profile, "cache");

  if (existing) {
    const stale = Date.now() - new Date(existing.claimedAt).getTime() > STALE_CLAIM_MS;

    // A live claim: wait for its result instead of paying for a second model call.
    const takenOver =
      stale &&
      (await BuilderProfile.findOneAndUpdate(
        { ...key, status: "pending", claimedAt: existing.claimedAt },
        { $set: { claimedAt: new Date() } },
        { new: true }
      ).lean());

    if (!takenOver) {
      const outcome = await waitForProfile(key);

      if (outcome.state === "ready") return sendProfile(res, outcome.profile, "cache");
      if (outcome.state === "gone") throw new AppError("The import didn't finish. Please try again.", 503, "IMPORT_FAILED");

      throw importInProgress();
    }
  }

  try {
    const profile = await profileAgent(resume.extractedText);

    await BuilderProfile.updateOne(key, { $set: { status: "ready", profile, claimedAt: new Date() } });

    // Extractions of this resume's earlier text are stale now.
    await BuilderProfile.deleteMany({ resumeId: resume._id, sourceHash: { $ne: key.sourceHash } });

    return sendProfile(res, profile, "fresh");
  } catch (error) {
    // Release the claim so the next attempt can run the model again.
    await BuilderProfile.deleteOne({ ...key, status: "pending" }).catch(() => {});
    throw error;
  }
});

const BULLET_MIN_CHARS = 10;
const BULLET_MAX_CHARS = 400;
const JD_MIN_CHARS = 200;
const JD_MAX_CHARS = 15_000;

/** The short context the builder sends with a bullet. */
const BULLET_CONTEXT_FIELDS = ["role", "company", "projectName", "techStack", "skills"];

const readBulletContext = (value) => {
  const source = value && typeof value === "object" && !Array.isArray(value) ? value : {};
  return Object.fromEntries(BULLET_CONTEXT_FIELDS.map((field) => [field, clampText(source[field], 300)]));
};

/**
 * POST /assist/bullet { mode, text, targetRole?, context? }
 *
 * 2-3 rewrites of one bullet. "impact" may contain [X] where a real number
 * belongs; no mode ever adds a number the bullet didn't have.
 */
export const improveBullet = asyncHandler(async (req, res) => {
  requireUserId(req);

  const mode = String(req.body?.mode ?? "");

  if (!BULLET_MODES.includes(mode)) {
    throw badRequest(`Mode must be one of: ${BULLET_MODES.join(", ")}.`, "INVALID_MODE");
  }

  const text = typeof req.body?.text === "string" ? req.body.text.replace(/\s+/g, " ").trim() : "";

  if (text.length < BULLET_MIN_CHARS) throw badRequest("Write a few words in this bullet first, then ask for a rewrite.");
  if (text.length > BULLET_MAX_CHARS) throw badRequest(`Keep a bullet under ${BULLET_MAX_CHARS} characters.`);

  const { result, interviewCoin } = await withCoins({ req, action: "resume-bullet" }, () =>
    bulletAssistAgent({
      mode,
      text,
      targetRole: clampText(req.body?.targetRole, 120),
      context: readBulletContext(req.body?.context),
    })
  );

  res.status(200).json({ success: true, data: result, interviewCoin });
});

/** The request's draft, normalised, with something in it to work on. */
const draftFrom = (req) => {
  const draft = sanitiseDraft(req.body?.draft);

  if (isDraftEmpty(draft)) throw badRequest("Add some content to your resume first.", "DRAFT_EMPTY");

  return draft;
};

const SEVERITY_ORDER = { high: 0, medium: 1, low: 2 };

/**
 * POST /builder-score { draft }
 *
 * A score out of 100 (40% checks, 60% the model's rubric), the rubric, and
 * issues that point at the parts of the draft to fix.
 */
export const scoreDraft = asyncHandler(async (req, res) => {
  requireUserId(req);

  const draft = draftFrom(req);
  const handles = buildHandles(draft);
  const checks = staticChecks(draft);

  const { result: review, interviewCoin } = await withCoins({ req, action: "resume-draft-score" }, () =>
    draftScoreAgent({ draft, handles })
  );

  const issues = [...checks.issues, ...review.issues.map((issue) => ({ ...issue, code: "review" }))].sort(
    (a, b) => SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity]
  );

  res.status(200).json({
    success: true,
    data: {
      score: combineScore({ checksScore: checks.score, categories: review.categories }),
      checksScore: checks.score,
      breakdown: review.categories,
      issues,
      strengths: review.strengths,
    },
    interviewCoin,
  });
});

/**
 * POST /tailor { draft, jobDescription, jobTitle?, company? }
 *
 * Suggestions for fitting the draft to one job, for the user to review.
 * Nothing is applied or stored here.
 */
export const tailorDraft = asyncHandler(async (req, res) => {
  requireUserId(req);

  const draft = draftFrom(req);
  const jobDescription = typeof req.body?.jobDescription === "string" ? req.body.jobDescription.trim() : "";

  if (jobDescription.length < JD_MIN_CHARS) {
    throw badRequest(`Paste the full job description (at least ${JD_MIN_CHARS} characters).`);
  }

  if (jobDescription.length > JD_MAX_CHARS) {
    throw badRequest(`Job descriptions are limited to ${JD_MAX_CHARS.toLocaleString("en-US")} characters.`);
  }

  const handles = buildHandles(draft);

  const { result, interviewCoin } = await withCoins({ req, action: "resume-tailor" }, () =>
    tailorAgent({
      draft,
      handles,
      jobDescription,
      jobTitle: clampText(req.body?.jobTitle, 120),
      company: clampText(req.body?.company, 80),
    })
  );

  res.status(200).json({ success: true, data: result, interviewCoin });
});
