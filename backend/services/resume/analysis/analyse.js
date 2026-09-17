/**
 * The resume analysis pipeline.
 *
 *   PDF text ─┬─ runChecks (code) ────────────┬─ computeMarks ─ rankIssues ─ report
 *             ├─ extractProfile (model) ──────┤
 *             └─ evaluateResume (model, 0-4) ─┘
 *
 * The two model calls run in parallel. Their quotes are checked against the
 * text, model issues that repeat a deterministic check are dropped, and the
 * score is computed in code from facts plus ratings.
 */

import crypto from "node:crypto";

import { evaluateResume, extractProfile } from "../agents/resume.agent.js";
import { runChecks } from "./checks.js";
import { CHECKED_TOPICS, CONTACT_TOPICS, deterministicIssues } from "./issues.js";
import { RUBRIC_VERSION, computeMarks, projectScore, rankIssues } from "./marks.js";
import { verifyEvidence } from "./validate.js";

/** Same text -> same hash, whatever the file was called or how its lines wrap. */
export const fingerprint = (text) =>
  crypto.createHash("sha256").update(String(text ?? "").replace(/\s+/g, " ").trim()).digest("hex");

export const normaliseRole = (value) => (typeof value === "string" ? value.replace(/\s+/g, " ").trim().slice(0, 120) : "");

/** "Backend developer" and "backend  Developer" reuse one saved report. */
export const roleKey = (value) => normaliseRole(value).toLowerCase();

const servedBy = (result) => (result?.provider ? `${result.provider}:${result.model}` : "");

/**
 * A model issue naming a topic the checks already report is a duplicate: the
 * prompt asks the model not to repeat them, and in live runs it sometimes did
 * anyway ("No professional profile links"). Link words count only for contact issues.
 */
const repeatsACheck = (issue) => {
  // Models often write "First‑person" with a non-breaking hyphen: match it as a plain one.
  const title = issue.title.replace(/[‐-―−]/g, "-");

  return CHECKED_TOPICS.test(title) || (issue.category === "contact" && CONTACT_TOPICS.test(title));
};

/**
 * @param {{ text: string, pageCount?: number|null, links?: Array|null, targetRole?: string }} input
 * @param {{ extractProfile?: Function, evaluateResume?: Function }} agents  injectable for tests
 */
export const analyseResume = async ({ text, pageCount = null, links = null, targetRole = "" }, agents = {}) => {
  const extract = agents.extractProfile ?? extractProfile;
  const evaluate = agents.evaluateResume ?? evaluateResume;

  const role = normaliseRole(targetRole);
  const { facts, checks } = runChecks({ text, pageCount, links });

  const [profileResult, evaluationResult] = await Promise.all([
    extract(text),
    evaluate({ text, facts, targetRole: role }),
  ]);

  const profile = profileResult.value;
  const evaluation = verifyEvidence(evaluationResult.value, text);

  const modelIssues = evaluation.issues
    .filter((issue) => !repeatsACheck(issue))
    .map((issue, index) => ({ id: `model-${index + 1}`, ...issue }));

  const marks = computeMarks({ facts, profile, ratings: evaluation.ratings });
  const issues = rankIssues({ categories: marks.categories, issues: [...deterministicIssues(facts), ...modelIssues] });

  return {
    rubricVersion: RUBRIC_VERSION,
    // What the user typed (or ""): the reuse key is built from this, so the
    // upload form pre-fills it rather than the suggested role.
    requestedRole: role,
    targetRole: role || profile.suggestedRole,
    score: marks.score,
    band: marks.band,
    projectedScore: projectScore(marks.score, issues),
    verdict: evaluation.verdict,
    categories: marks.categories,
    ratings: evaluation.ratings,
    checks,
    issues,
    strengths: evaluation.strengths,
    rewrites: evaluation.rewrites,
    skills: { found: evaluation.skillsFound, missing: evaluation.skillsMissing },
    profile,
    facts: {
      pageCount: facts.pageCount,
      wordCount: facts.wordCount,
      bullets: facts.bullets,
      sections: facts.sections,
    },
    models: { profile: servedBy(profileResult), evaluation: servedBy(evaluationResult) },
  };
};

const joined = (parts, separator = ", ") =>
  parts.map((part) => (typeof part === "string" ? part.trim() : "")).filter(Boolean).join(separator);

const dateRange = (entry) => joined([entry.start, entry.end], " - ");

/**
 * The flat Resume fields that interview, roadmap, JD Match and the builder
 * import already read. Plain strings only: the old analysis stored objects as
 * JSON text here, which reached those prompts and the builder verbatim.
 */
export const legacyFields = (report) => {
  const { profile } = report;

  return {
    name: profile.name,
    email: profile.email,
    phone: profile.phone,
    summary: profile.summary,
    suggestedRole: report.targetRole || profile.suggestedRole,
    score: report.score,
    skills: [...new Set([...profile.skills.technical, ...profile.skills.tools])],
    projects: profile.projects.map((project) =>
      joined([joined([project.name, project.stack.length ? `(${project.stack.join(", ")})` : ""], " "), project.bullets.join(" ")], " - ")
    ),
    education: profile.education.map((entry) => joined([entry.degree, entry.field, entry.institution, dateRange(entry), entry.score])),
    experience: profile.experience.map((entry) =>
      joined([joined([joined([entry.role, entry.company]), dateRange(entry) ? `(${dateRange(entry)})` : ""], " "), entry.bullets.join(" ")], ": ")
    ),
    strengths: report.strengths.map((strength) => strength.point),
    weaknesses: report.issues.map((issue) => issue.title),
    missingSkills: report.skills.missing,
    recommendations: report.issues.map((issue) => issue.fix),
  };
};
