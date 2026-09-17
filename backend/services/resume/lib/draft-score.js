/**
 * Scoring a resume builder draft: checks that need no AI, plus a model's rubric.
 *
 * The final score is 40% checks and 60% rubric, computed here. A total the
 * model reports is never used: it drifts between providers and can't be checked.
 */

import { clampText } from "../../../shared/prompt-input.js";

export const SCORE_CATEGORIES = Object.freeze([
  Object.freeze({ key: "impact", label: "Impact and results" }),
  Object.freeze({ key: "clarity", label: "Clarity and concision" }),
  Object.freeze({ key: "relevance", label: "Relevance to the target role" }),
  Object.freeze({ key: "skills", label: "Skills and keywords" }),
  Object.freeze({ key: "structure", label: "Structure and completeness" }),
]);

export const SEVERITIES = Object.freeze(["high", "medium", "low"]);

const PENALTY = Object.freeze({ high: 15, medium: 6, low: 2 });

const SUMMARY_WORDS = Object.freeze({ min: 30, max: 90 });
const LONG_BULLET_CHARS = 200;
const BULLETS_PER_ENTRY = Object.freeze({ min: 2, max: 6 });
const MAX_MODEL_ISSUES = 12;
const MAX_STRENGTHS = 5;

/** "I" and "my", but not "I/O", "iOS" or the "me" in "Acme". */
const FIRST_PERSON = /(?<![\w/])I(?![\w/])|\b[Mm](?:e|y|ine|yself)\b/;
const PLACEHOLDER = /\[X\]/i;
const DIGIT = /\d/;

const ORGANISATION = Object.freeze({ experience: "company", positions: "organisation" });

const isObject = (value) => Boolean(value) && typeof value === "object" && !Array.isArray(value);

const filled = (value) => typeof value === "string" && value.trim() !== "";

const wordCount = (text) => text.trim().split(/\s+/).filter(Boolean).length;

const comparable = (text) => text.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

/** Issues any reader would raise, each pointing at the part to fix, and a score from 100 down. */
export const staticChecks = (draft) => {
  const issues = [];
  const add = (code, severity, ref, message) => issues.push({ code, severity, ref, message });

  if (!filled(draft.contact.email)) {
    add("missing-email", "high", { section: "contact" }, "Add your email address so recruiters can contact you.");
  }

  if (!filled(draft.contact.phone)) {
    add("missing-phone", "medium", { section: "contact" }, "Add a phone number: campus recruiters often call first.");
  }

  if (filled(draft.summary)) {
    const ref = { section: "summary" };
    const words = wordCount(draft.summary);

    if (words < SUMMARY_WORDS.min || words > SUMMARY_WORDS.max) {
      add("summary-length", "medium", ref, `Your summary has ${words} words. Between ${SUMMARY_WORDS.min} and ${SUMMARY_WORDS.max} reads best.`);
    }

    if (FIRST_PERSON.test(draft.summary)) {
      add("first-person", "medium", ref, "Write the summary without “I” or “my”, as in “Backend developer who…”.");
    }

    if (PLACEHOLDER.test(draft.summary)) {
      add("placeholder-left", "high", ref, "Replace [X] with the real number, or remove it.");
    }
  }

  const seen = new Set();

  for (const section of ["experience", "projects", "positions"]) {
    for (const entry of draft[section]) {
      const bullets = entry.bullets.filter((bullet) => filled(bullet.text));
      const titled = section === "projects" ? filled(entry.name) : filled(entry.role) || filled(entry[ORGANISATION[section]]);
      const entryRef = { section, entryId: entry.id };

      if (!titled && !bullets.length) continue;

      if (bullets.length < BULLETS_PER_ENTRY.min) {
        add("too-few-bullets", "low", entryRef, "Add another bullet point: two to four show what you did.");
      }

      if (bullets.length > BULLETS_PER_ENTRY.max) {
        add("too-many-bullets", "low", entryRef, `Keep this to ${BULLETS_PER_ENTRY.max} bullet points at most, and cut the weakest.`);
      }

      if (section !== "positions" && bullets.length && !bullets.some((bullet) => DIGIT.test(bullet.text))) {
        add("no-metrics", "low", entryRef, "Add a number that shows scale or results, such as users, requests or time saved.");
      }

      for (const bullet of bullets) {
        const ref = { section, entryId: entry.id, bulletId: bullet.id };
        const text = bullet.text.trim();
        const key = comparable(text);

        if (text.length > LONG_BULLET_CHARS) {
          add("bullet-too-long", "medium", ref, `This bullet is ${text.length} characters. Under ${LONG_BULLET_CHARS} keeps it to one or two lines.`);
        }

        if (PLACEHOLDER.test(text)) {
          add("placeholder-left", "high", ref, "Replace [X] with the real number, or remove it.");
        }

        if (FIRST_PERSON.test(text)) {
          add("first-person", "medium", ref, "Start with an action verb instead of “I” or “my”.");
        }

        if (key && seen.has(key)) {
          add("duplicate-bullet", "medium", ref, "This bullet repeats another one. Remove it or say something new.");
        }

        seen.add(key);
      }
    }
  }

  const penalty = issues.reduce((total, issue) => total + PENALTY[issue.severity], 0);

  return { issues, score: Math.max(0, 100 - penalty) };
};

/** 40% checks, 60% rubric (categories are marked out of 10). */
export const combineScore = ({ checksScore, categories }) => {
  const marks = categories.map((category) => category.score).filter(Number.isFinite);
  const rubric = marks.length ? (marks.reduce((total, mark) => total + mark, 0) / marks.length) * 10 : checksScore;

  return Math.round(0.4 * checksScore + 0.6 * rubric);
};

/**
 * The model's rubric, issues and strengths. Every category must be marked,
 * or the reply is refused and the next model gets a turn. Issues whose handle
 * doesn't resolve are dropped.
 */
export const normaliseScoreReply = (parsed, { handles }) => {
  const reply = isObject(parsed) ? parsed : {};
  const breakdown = Array.isArray(reply.breakdown) ? reply.breakdown.filter(isObject) : [];

  const categories = SCORE_CATEGORIES.map(({ key, label }) => {
    const item = breakdown.find((entry) => String(entry.category ?? "").trim().toLowerCase() === key);
    const mark = Number(item?.score);

    if (!item || !Number.isFinite(mark)) return null;

    return { key, label, score: Math.min(10, Math.max(0, Math.round(mark))), comment: clampText(item.comment, 200) };
  });

  if (categories.some((category) => !category)) throw new Error("the reply's rubric left out a category");

  const issues = (Array.isArray(reply.issues) ? reply.issues : [])
    .filter(isObject)
    .map((issue) => {
      const ref = handles.resolve(issue.handle);
      const message = clampText(issue.message, 200);

      if (!ref || !message) return null;

      return { ref, severity: SEVERITIES.includes(issue.severity) ? issue.severity : "low", message };
    })
    .filter(Boolean)
    .slice(0, MAX_MODEL_ISSUES);

  const strengths = (Array.isArray(reply.strengths) ? reply.strengths : [])
    .map((strength) => clampText(strength, 160))
    .filter(Boolean)
    .slice(0, MAX_STRENGTHS);

  return { categories, issues, strengths };
};
