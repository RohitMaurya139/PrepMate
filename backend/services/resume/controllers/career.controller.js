// Career tools built on a library resume: job-description matching (with a
// free keyword preview) and section-by-section writing help. The paid tools
// validate before charging so a bad request never costs coins.

import { asyncHandler, badRequest, notFound, requireUserId } from "../../../shared/http/http.js";
import { withCoins } from "../../../shared/coins.js";
import { clampText } from "../../../shared/prompt-input.js";
import { ASSIST_SECTIONS, assistAgent } from "../agents/assist.agent.js";
import { jdMatchAgent } from "../agents/jdMatch.agent.js";
import { keywordOverlap } from "../lib/keywords.js";
import { isResumeId, resumeLabel } from "../lib/library.js";
import { findDefaultResume, findOwnResume } from "../lib/resumeStore.js";
import JdMatch from "../models/jdMatch.model.js";
import Resume from "../models/resume.model.js";

const JD_MIN_CHARS = 200;
const JD_MAX_CHARS = 15_000;
const HISTORY_LIMIT = 10;

const ASSIST_MIN_CHARS = 20;
const ASSIST_MAX_CHARS = 3_000;

/** Everything matching needs from a resume, including the text the browser never sees. */
const MATCH_FIELDS = "extractedText skills name suggestedRole fileName analysed updatedAt";

/** The short, flat context the builder sends alongside a section. */
const CONTEXT_FIELDS = ["role", "company", "techStack", "skills", "experienceTitles", "projectNames", "education"];

const text = (value) => (typeof value === "string" ? value.trim() : "");

/** A saved analysis without the pasted description, which the UI already has. */
const toPublicMatch = (match) => {
  const { jobDescription, __v, ...rest } = typeof match.toObject === "function" ? match.toObject() : match;
  return rest;
};

/** Validation shared by the paid match and the free preview. */
const readJobDescription = (body) => {
  const jobDescription = text(body?.jobDescription);

  if (jobDescription.length < JD_MIN_CHARS) {
    throw badRequest(`Paste the full job description (at least ${JD_MIN_CHARS} characters).`);
  }

  if (jobDescription.length > JD_MAX_CHARS) {
    throw badRequest(`Job descriptions are limited to ${JD_MAX_CHARS.toLocaleString("en-US")} characters.`);
  }

  return jobDescription;
};

/**
 * The resume to match: the one the user picked, or their default for clients
 * that send no id. Read server-side, because matching needs the full extracted
 * PDF text, which never reaches the browser.
 */
const resolveMatchResume = async (userId, resumeId) => {
  if (resumeId !== undefined && resumeId !== null && resumeId !== "") {
    if (!isResumeId(resumeId)) throw badRequest("That resume id is not valid.", "INVALID_RESUME_ID");

    const chosen = await findOwnResume(userId, resumeId, MATCH_FIELDS);

    if (!chosen) throw notFound("That resume is no longer in your library.", "RESUME_NOT_FOUND");

    return chosen;
  }

  const fallback =
    (await findDefaultResume(userId, MATCH_FIELDS)) ??
    (await Resume.findOne({ userId }).sort({ updatedAt: -1, _id: -1 }).select(MATCH_FIELDS).lean());

  if (!fallback) throw notFound("Add a resume first, then try again.", "RESUME_REQUIRED");

  return fallback;
};

export const analyseJobMatch = asyncHandler(async (req, res) => {
  const userId = requireUserId(req);
  const jobDescription = readJobDescription(req.body);
  const jobTitle = clampText(req.body?.jobTitle, 120);
  const company = clampText(req.body?.company, 80);

  // Resolved before charging: a missing or someone else's resume costs nothing.
  const resume = await resolveMatchResume(userId, req.body?.resumeId);

  const { result: match, interviewCoin } = await withCoins({ req, action: "jd-match" }, async () => {
    const analysis = await jdMatchAgent({ resume, jobDescription, jobTitle, company });

    return JdMatch.create({
      userId,
      resumeId: resume._id,
      resumeLabel: resumeLabel(resume),
      jobTitle,
      company,
      jobDescription,
      ...analysis,
    });
  });

  res.status(201).json({ success: true, data: toPublicMatch(match), interviewCoin });
});

/** Free and instant: which of the job's skills the resume shows, with no model call. */
export const previewJobMatch = asyncHandler(async (req, res) => {
  const userId = requireUserId(req);
  const jobDescription = readJobDescription(req.body);
  const resume = await resolveMatchResume(userId, req.body?.resumeId);

  res.status(200).json({
    success: true,
    data: {
      resumeId: String(resume._id),
      resumeLabel: resumeLabel(resume),
      ...keywordOverlap(jobDescription, resume.extractedText),
    },
  });
});

export const listJobMatches = asyncHandler(async (req, res) => {
  const userId = requireUserId(req);

  const matches = await JdMatch.find({ userId })
    .select("-jobDescription -__v")
    .sort({ createdAt: -1 })
    .limit(HISTORY_LIMIT)
    .lean();

  res.status(200).json({ success: true, data: matches });
});

const readContext = (value) => {
  const source = value && typeof value === "object" && !Array.isArray(value) ? value : {};
  return Object.fromEntries(CONTEXT_FIELDS.map((field) => [field, clampText(source[field], 300)]));
};

export const assistResume = asyncHandler(async (req, res) => {
  requireUserId(req);

  const section = String(req.body?.section ?? "");

  if (!ASSIST_SECTIONS.includes(section)) {
    throw badRequest(`Section must be one of: ${ASSIST_SECTIONS.join(", ")}`);
  }

  const draft = text(req.body?.text);

  if (draft.length > ASSIST_MAX_CHARS) {
    throw badRequest(`Keep this section under ${ASSIST_MAX_CHARS.toLocaleString("en-US")} characters.`);
  }

  const context = readContext(req.body?.context);
  const hasContext = Object.values(context).some(Boolean);

  // A summary can be drafted from the rest of the resume; bullet points need
  // real text to rewrite, or the model would have to invent the experience.
  if (draft.length < ASSIST_MIN_CHARS && !(section === "summary" && hasContext)) {
    throw badRequest(
      section === "summary"
        ? "Add your skills, experience or a short draft first, then ask for a summary."
        : `Describe this entry in at least ${ASSIST_MIN_CHARS} characters first.`
    );
  }

  const { result, interviewCoin } = await withCoins({ req, action: "resume-assist" }, () =>
    assistAgent({ section, text: draft, targetRole: clampText(req.body?.targetRole, 120), context })
  );

  res.status(200).json({ success: true, data: result, interviewCoin });
});
