/**
 * Tailoring suggestions, checked against the draft and the job description.
 *
 * - a skill order may only rearrange a group's own skills
 * - a rewritten bullet must point at a real bullet, and may use only the
 *   numbers that bullet already has
 * - a rewritten summary may use only numbers found somewhere in the draft
 * - a missing keyword must appear in the job description and not already in
 *   the draft, and is always marked "add only if true"
 */

import { clampText } from "../../../shared/prompt-input.js";
import { containsTerm, hasNewNumbers } from "./grounding.js";

export const TAILOR_LIMITS = Object.freeze({
  bullets: 15,
  keywords: 10,
  summaryChars: 1200,
  bulletChars: 400,
  reasonChars: 160,
  keywordChars: 60,
});

export const KEYWORD_PLACES = Object.freeze(["skills", "summary", "experience", "projects"]);

const BULLET_SECTIONS = ["experience", "projects", "positions"];
const BULLET_GLYPH = /^\s*[•●◦▪▫‣⁃∙·*–—-]+\s*/;

const isObject = (value) => Boolean(value) && typeof value === "object" && !Array.isArray(value);

const objects = (value) => (Array.isArray(value) ? value.filter(isObject) : []);

/** Everything the draft says, for checking what a suggestion may rely on. */
const draftText = (draft) =>
  [
    draft.targetRole,
    draft.summary,
    draft.coursework,
    ...draft.skillGroups.flatMap((group) => [group.label, ...group.skills]),
    ...draft.experience.flatMap((entry) => [entry.role, entry.company, entry.location, ...entry.bullets.map((bullet) => bullet.text)]),
    ...draft.projects.flatMap((entry) => [entry.name, entry.techStack, ...entry.bullets.map((bullet) => bullet.text)]),
    ...draft.education.flatMap((entry) => [entry.institution, entry.degree, entry.field, entry.score]),
    ...draft.certifications.flatMap((entry) => [entry.name, entry.issuer]),
    ...draft.achievements.map((entry) => entry.text),
    ...draft.positions.flatMap((entry) => [entry.role, entry.organisation, ...entry.bullets.map((bullet) => bullet.text)]),
    ...draft.customSections.flatMap((section) => [section.title, ...section.items.map((item) => item.text)]),
  ]
    .filter(Boolean)
    .join("\n");

const skillOrderFrom = (reply, { draft, handles }) => {
  const reordered = new Set();
  const result = [];

  for (const item of objects(reply.skillOrder)) {
    const ref = handles.resolve(item.handle);
    const group = ref?.section === "skillGroups" && !ref.bulletId ? draft.skillGroups.find((entry) => entry.id === ref.entryId) : null;

    if (!group || reordered.has(group.id)) continue;

    const byName = new Map(group.skills.map((skill) => [skill.toLowerCase(), skill]));
    const chosen = [
      ...new Set((Array.isArray(item.skills) ? item.skills : []).map((skill) => byName.get(String(skill).trim().toLowerCase())).filter(Boolean)),
    ];
    const skills = [...chosen, ...group.skills.filter((skill) => !chosen.includes(skill))];

    if (skills.every((skill, index) => skill === group.skills[index])) continue;

    reordered.add(group.id);
    result.push({ ref, skills });
  }

  return result;
};

const bulletsFrom = (reply, { draft, handles }) => {
  const rewritten = new Set();
  const result = [];

  for (const item of objects(reply.bullets)) {
    const ref = handles.resolve(item.handle);

    if (!ref?.bulletId || !BULLET_SECTIONS.includes(ref.section)) continue;

    const original =
      draft[ref.section].find((entry) => entry.id === ref.entryId)?.bullets.find((bullet) => bullet.id === ref.bulletId)?.text.trim() ?? "";

    const text = clampText(item.text, 2_000).replace(/\s+/g, " ").replace(BULLET_GLYPH, "").slice(0, TAILOR_LIMITS.bulletChars).trim();
    const key = `${ref.section}/${ref.entryId}/${ref.bulletId}`;

    if (!original || !text || rewritten.has(key) || text.toLowerCase() === original.toLowerCase() || hasNewNumbers(text, original)) {
      continue;
    }

    rewritten.add(key);
    result.push({ ref, text, reason: clampText(item.reason, TAILOR_LIMITS.reasonChars) });

    if (result.length === TAILOR_LIMITS.bullets) break;
  }

  return result;
};

const keywordsFrom = (reply, { existing, jobDescription }) => {
  const seen = new Set();
  const result = [];

  for (const item of objects(reply.missingKeywords)) {
    const keyword = clampText(item.keyword, TAILOR_LIMITS.keywordChars);
    const key = keyword.toLowerCase();

    if (!keyword || seen.has(key) || !containsTerm(jobDescription, keyword) || containsTerm(existing, keyword)) continue;

    seen.add(key);
    result.push({ keyword, where: KEYWORD_PLACES.includes(item.where) ? item.where : "skills", addOnlyIfTrue: true });

    if (result.length === TAILOR_LIMITS.keywords) break;
  }

  return result;
};

/** Throws when nothing usable is left, so the next model gets a turn. */
export const normaliseTailor = (parsed, { draft, handles, jobDescription }) => {
  const reply = isObject(parsed) ? parsed : {};
  const existing = draftText(draft);

  const proposed = clampText(reply.summary, TAILOR_LIMITS.summaryChars);
  const summary = proposed && proposed !== draft.summary.trim() && !hasNewNumbers(proposed, existing) ? proposed : "";

  const skillOrder = skillOrderFrom(reply, { draft, handles });
  const bullets = bulletsFrom(reply, { draft, handles });
  const missingKeywords = keywordsFrom(reply, { existing, jobDescription: String(jobDescription ?? "") });

  if (!summary && !skillOrder.length && !bullets.length && !missingKeywords.length) {
    throw new Error("the reply had no usable suggestions");
  }

  return { summary, skillOrder, bullets, missingKeywords };
};
