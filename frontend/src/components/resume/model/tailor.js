/**
 * Applying the tailoring suggestions the user ticked.
 *
 * The suggestions were made for the resume as it was when tailoring ran.
 * Anything that no longer fits -- a skill group whose skills have changed, a
 * bullet that was deleted -- is skipped rather than forced in. Ticked keywords
 * become skills, filed under the catalogue group they belong to.
 */

import { newId } from "./ids.js";
import { refKey, updateAt } from "./paths.js";
import { CAPS } from "./schema.js";
import { categoriseSkills } from "./skillCatalog.js";

/** The same skills, in any order. */
const sameSkills = (current, proposed) =>
  Array.isArray(proposed) && current.length === proposed.length && [...current].sort().join("\n") === [...proposed].sort().join("\n");

const addSkill = (resume, keyword, makeId) => {
  const skill = typeof keyword === "string" ? keyword.trim().slice(0, CAPS.skillChars) : "";
  const existing = resume.skillGroups.flatMap((group) => group.skills);

  if (!skill || existing.length >= CAPS.skills || existing.some((item) => item.toLowerCase() === skill.toLowerCase())) {
    return resume;
  }

  const label = categoriseSkills([skill])[0]?.label ?? "Other";
  const home =
    resume.skillGroups.find((group) => group.label.trim().toLowerCase() === label.toLowerCase()) ??
    (resume.skillGroups.length >= CAPS.skillGroups ? resume.skillGroups.at(-1) : null);

  if (home) {
    return updateAt(resume, { section: "skillGroups", entryId: home.id }, (group) => ({ ...group, skills: [...group.skills, skill] }));
  }

  return { ...resume, skillGroups: [...resume.skillGroups, { id: makeId(), label, skills: [skill] }] };
};

/**
 * `choice` says what was ticked: `{ summary: boolean, skillOrder: [groupId],
 * bullets: [refKey], keywords: [keyword] }`. Returns the same resume when
 * nothing applies, so undo can tell whether anything changed.
 */
export const applyTailoring = (resume, suggestions, choice, { makeId = newId } = {}) => {
  let next = resume;

  const summary = typeof suggestions?.summary === "string" ? suggestions.summary.trim() : "";

  if (choice.summary && summary && summary !== resume.summary) {
    next = { ...next, summary: summary.slice(0, CAPS.summaryChars) };
  }

  for (const { ref, skills } of suggestions?.skillOrder ?? []) {
    if (!ref || !choice.skillOrder.includes(ref.entryId)) continue;

    next = updateAt(next, { section: "skillGroups", entryId: ref.entryId }, (group) =>
      sameSkills(group.skills, skills) && group.skills.some((skill, index) => skill !== skills[index])
        ? { ...group, skills: [...skills] }
        : group
    );
  }

  for (const { ref, text } of suggestions?.bullets ?? []) {
    if (!ref || typeof text !== "string" || !choice.bullets.includes(refKey(ref))) continue;

    const rewritten = text.slice(0, CAPS.bulletChars);

    next = updateAt(next, ref, (bullet) => (bullet.text === rewritten ? bullet : { ...bullet, text: rewritten }));
  }

  for (const { keyword } of suggestions?.missingKeywords ?? []) {
    if (choice.keywords.includes(keyword)) next = addSkill(next, keyword, makeId);
  }

  return next;
};
