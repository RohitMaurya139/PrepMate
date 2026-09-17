/**
 * Turn model replies into bounded, verified report data.
 *
 * Replies are untrusted. A wrapper object, a string score or a missing list
 * used to be saved as an empty analysis and charged for. Each parser here
 * either returns a complete value or throws, and a throw makes the router try
 * the next model (withCoins refunds if every model fails). Objects are never
 * stringified into text fields, and quotes are checked against the resume.
 */

import { clampText } from "../../../shared/prompt-input.js";
import { CATEGORY_IDS } from "./marks.js";

const isObject = (value) => Boolean(value) && typeof value === "object" && !Array.isArray(value);

const text = (value, max) => clampText(typeof value === "number" ? String(value) : value, max);

/** Strings only: an object inside a string list is dropped, never JSON.stringified. */
const list = (value, max, maxChars) =>
  Array.isArray(value) ? value.map((item) => text(item, maxChars)).filter(Boolean).slice(0, max) : [];

/** Objects, or plain strings mapped onto the entry's main field. */
const entries = (value, { fromObject, fromString, keep, max }) =>
  Array.isArray(value)
    ? value
        .map((item) => (isObject(item) ? fromObject(item) : typeof item === "string" ? fromString(item) : null))
        .filter((entry) => entry && keep(entry))
        .slice(0, max)
    : [];

/** `{"resume": {...}}` or `{"analysis": {...}}`: unwrap one level when the expected keys are inside. */
export const unwrap = (parsed, expectedKeys) => {
  if (!isObject(parsed) || expectedKeys.some((key) => key in parsed)) return parsed;

  const inner = Object.values(parsed).filter(isObject);

  return inner.length === 1 && expectedKeys.some((key) => key in inner[0]) ? inner[0] : parsed;
};

/* ------------------------------------------------------------ extraction */

const PROFILE_KEYS = ["name", "education", "experience", "projects", "skills"];

export const parseProfile = (parsed) => {
  const source = unwrap(parsed, PROFILE_KEYS);

  if (!isObject(source)) throw new Error("expected a JSON object describing the resume");

  const skills = isObject(source.skills) ? source.skills : { technical: source.skills };

  const profile = {
    name: text(source.name, 120),
    email: text(source.email, 160),
    phone: text(source.phone, 40),
    location: text(source.location, 120),
    links: entries(source.links, {
      fromObject: (link) => ({ label: text(link.label, 40), url: text(link.url, 300) }),
      fromString: (url) => ({ label: "", url: text(url, 300) }),
      keep: (link) => Boolean(link.url),
      max: 6,
    }),
    summary: text(source.summary, 1_500),
    education: entries(source.education, {
      fromObject: (entry) => ({
        institution: text(entry.institution, 160),
        degree: text(entry.degree, 120),
        field: text(entry.field, 120),
        start: text(entry.start, 20),
        end: text(entry.end, 20),
        score: text(entry.score, 40),
      }),
      fromString: (line) => ({ institution: "", degree: text(line, 200), field: "", start: "", end: "", score: "" }),
      keep: (entry) => Boolean(entry.institution || entry.degree),
      max: 6,
    }),
    experience: entries(source.experience, {
      fromObject: (entry) => ({
        role: text(entry.role, 120),
        company: text(entry.company, 120),
        start: text(entry.start, 20),
        end: text(entry.end, 20),
        bullets: list(entry.bullets, 8, 400),
      }),
      fromString: (line) => ({ role: text(line, 200), company: "", start: "", end: "", bullets: [] }),
      keep: (entry) => Boolean(entry.role || entry.company),
      max: 8,
    }),
    projects: entries(source.projects, {
      fromObject: (entry) => ({
        name: text(entry.name, 120),
        stack: list(entry.stack, 12, 40),
        link: text(entry.link, 300),
        bullets: list(entry.bullets, 6, 400),
      }),
      fromString: (line) => ({ name: text(line, 200), stack: [], link: "", bullets: [] }),
      keep: (entry) => Boolean(entry.name || entry.bullets.length),
      max: 8,
    }),
    skills: {
      technical: list(skills.technical, 40, 60),
      tools: list(skills.tools, 30, 60),
      soft: list(skills.soft, 15, 60),
    },
    certifications: list(source.certifications, 10, 200),
    achievements: list(source.achievements, 10, 300),
    suggestedRole: text(source.suggestedRole, 120),
  };

  const substance =
    profile.education.length + profile.experience.length + profile.projects.length +
    profile.skills.technical.length + profile.skills.tools.length;

  if (!substance) throw new Error("the reply had no education, experience, projects or skills");

  return profile;
};

/* ------------------------------------------------------------ evaluation */

export const RATED_IDS = ["impact", "projects", "skills"];
const SEVERITIES = ["high", "medium", "low"];

const CATEGORY_HINTS = [
  [/impact|result|achiev|quantif|metric/i, "impact"],
  [/project|intern|experience|work/i, "projects"],
  [/skill|keyword|tech/i, "skills"],
  [/contact|link|linkedin|github|email|phone/i, "contact"],
  [/ats|format|layout|readab|parse|page/i, "ats"],
  [/educat|degree|certif|cgpa/i, "education"],
  [/writ|grammar|spell|hygiene|tone|language/i, "writing"],
];

export const categoryOf = (value) => {
  const raw = String(value ?? "").trim().toLowerCase();
  if (CATEGORY_IDS.includes(raw)) return raw;
  return CATEGORY_HINTS.find(([pattern]) => pattern.test(raw))?.[1] ?? "impact";
};

/**
 * A 0-4 rating. Small overshoots (a 5, a -1) are clamped; a value far off the
 * scale, like 78 from "78/100", means the model used the wrong scale, so the
 * reply is rejected rather than silently read as a top rating.
 */
const ratingOf = (value) => {
  const number = typeof value === "number" ? value : Number.parseFloat(String(value ?? ""));

  if (!Number.isFinite(number) || number > 10 || number < -10) return null;

  return Math.min(4, Math.max(0, Math.round(number)));
};

export const parseEvaluation = (parsed) => {
  const source = unwrap(parsed, ["ratings", "issues", "verdict"]);

  if (!isObject(source) || !isObject(source.ratings)) {
    throw new Error("expected ratings for impact, projects and skills");
  }

  const ratings = {};

  for (const id of RATED_IDS) {
    const entry = source.ratings[id];
    const rating = ratingOf(isObject(entry) ? entry.rating : entry);

    if (rating === null) throw new Error(`missing a 0-4 rating for ${id}`);

    ratings[id] = {
      rating,
      evidence: isObject(entry) ? text(entry.evidence, 300) : "",
      reason: isObject(entry) ? text(entry.reason, 300) : "",
    };
  }

  const issues = Array.isArray(source.issues)
    ? source.issues
        .filter(isObject)
        .map((issue) => ({
          source: "model",
          title: text(issue.title, 140),
          category: categoryOf(issue.category),
          severity: SEVERITIES.includes(String(issue.severity).toLowerCase()) ? String(issue.severity).toLowerCase() : "medium",
          evidence: text(issue.evidence, 300),
          why: text(issue.why, 300),
          fix: text(issue.fix, 300),
        }))
        .filter((issue) => issue.title && issue.fix)
        .slice(0, 8)
    : [];

  if (!issues.length && !RATED_IDS.every((id) => ratings[id].rating === 4)) {
    throw new Error("the reply listed no issues");
  }

  return {
    verdict: text(source.verdict, 300),
    ratings,
    strengths: Array.isArray(source.strengths)
      ? source.strengths
          .map((strength) =>
            isObject(strength)
              ? { point: text(strength.point, 200), evidence: text(strength.evidence, 300) }
              : { point: text(strength, 200), evidence: "" }
          )
          .filter((strength) => strength.point)
          .slice(0, 5)
      : [],
    issues,
    rewrites: Array.isArray(source.rewrites)
      ? source.rewrites
          .filter(isObject)
          .map((rewrite) => ({ before: text(rewrite.before, 400), after: text(rewrite.after, 400) }))
          .filter((rewrite) => rewrite.before && rewrite.after && rewrite.before !== rewrite.after)
          .slice(0, 5)
      : [],
    skillsFound: list(source.skillsFound, 25, 60),
    skillsMissing: list(source.skillsMissing, 12, 60),
  };
};

/* ------------------------------------------------------- evidence checks */

const forMatching = (value) =>
  String(value ?? "")
    .replace(/^\s*(?:\.\.\.|…)|(?:\.\.\.|…)\s*$/g, "")
    .toLowerCase()
    .replace(/[‘’]/g, "'")
    .replace(/[^a-z0-9%+#.' ]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();

/** True when the quote appears in the resume, ignoring case, punctuation and line breaks. */
export const quoteAppears = (quote, sourceText) => {
  const needle = forMatching(quote);
  if (needle.length < 8) return false;

  const haystack = forMatching(sourceText);
  if (haystack.includes(needle)) return true;

  // Long quotes get trimmed or joined across lines: their opening is enough.
  return needle.length > 60 && haystack.includes(needle.slice(0, 40));
};

const numbersOutsidePlaceholders = (value) => value.replace(/\[[^\]]*\]/g, " ").match(/\d+(?:\.\d+)?/g) ?? [];

/** A rewrite may only use numbers the resume already has; anything else must stay a [placeholder]. */
export const inventsNumbers = (after, sourceText) =>
  numbersOutsidePlaceholders(after).some((number) => !sourceText.includes(number));

export const verifyEvidence = (evaluation, sourceText) => {
  const keep = (quote) => (quoteAppears(quote, sourceText) ? quote : "");

  return {
    ...evaluation,
    ratings: Object.fromEntries(
      Object.entries(evaluation.ratings).map(([id, entry]) => [id, { ...entry, evidence: keep(entry.evidence) }])
    ),
    strengths: evaluation.strengths.map((strength) => ({ ...strength, evidence: keep(strength.evidence) })),
    issues: evaluation.issues.map((issue) => ({ ...issue, evidence: keep(issue.evidence) })),
    rewrites: evaluation.rewrites.filter(
      (rewrite) => quoteAppears(rewrite.before, sourceText) && !inventsNumbers(rewrite.after, sourceText)
    ),
  };
};
