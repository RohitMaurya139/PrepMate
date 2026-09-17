/**
 * Edits shared by the section forms. `update` is the builder's functional
 * state setter, so every change applies to the latest resume.
 */

import { newId } from "../../model/ids.js";
import { splitBullets } from "../../model/migrate.js";
import { getAt, moveById, removeById, updateAt } from "../../model/paths.js";
import { CAPS } from "../../model/schema.js";

export const allSkills = (resume) => resume.skillGroups.flatMap((group) => group.skills);

/** "Role · Company", skipping blanks. */
export const joinTitle = (...parts) =>
  parts
    .map((part) => (typeof part === "string" ? part.trim() : ""))
    .filter(Boolean)
    .join(" · ");

/** Add, patch, move and remove entries of one list section, with undo on remove. */
export const listActions = ({ update, undo, section, itemName }) => ({
  add: (blank) => {
    const entry = { id: newId(), ...blank };
    update((resume) => ({ ...resume, [section]: [...resume[section], entry] }));
    return entry.id;
  },

  patch: (id, fields) => update((resume) => updateAt(resume, { section, entryId: id }, (entry) => ({ ...entry, ...fields }))),

  move: (id, delta) => update((resume) => ({ ...resume, [section]: moveById(resume[section], id, delta) })),

  remove: (entry, index) => {
    update((resume) => ({ ...resume, [section]: removeById(resume[section], entry.id) }));

    undo?.push(`${itemName} removed`, () =>
      update((resume) =>
        resume[section].some((item) => item.id === entry.id)
          ? resume
          : { ...resume, [section]: [...resume[section].slice(0, index), entry, ...resume[section].slice(index)] }
      )
    );
  },
});

/**
 * Replace an entry's bullets with AI-written text. Undo restores the old
 * bullets only while the new ones are untouched, so it never discards edits.
 */
export const applyBulletText = ({ resume, update, undo, ref, text }) => {
  const previous = getAt(resume, ref)?.bullets;
  const bullets = splitBullets(text)
    .slice(0, CAPS.bullets)
    .map((line) => ({ id: newId(), text: line.slice(0, CAPS.bulletChars) }));

  if (!previous || !bullets.length) return;

  update((current) => updateAt(current, ref, (entry) => ({ ...entry, bullets })));

  undo?.push("AI suggestion applied", () =>
    update((current) => updateAt(current, ref, (entry) => (entry.bullets === bullets ? { ...entry, bullets: previous } : entry)))
  );
};

/** Replace one bullet's text with an AI rewrite. Undo restores it only while the rewrite is untouched. */
export const applyBulletOption = ({ resume, update, undo, ref, text }) => {
  const previous = getAt(resume, ref)?.text;
  const next = text.slice(0, CAPS.bulletChars);

  if (typeof previous !== "string") return;

  update((current) => updateAt(current, ref, (bullet) => ({ ...bullet, text: next })));

  undo?.push("AI rewrite applied", () =>
    update((current) => updateAt(current, ref, (bullet) => (bullet.text === next ? { ...bullet, text: previous } : bullet)))
  );
};

/** Replace a top-level text field (the summary) with AI-written text, with the same undo rule. */
export const applyText = ({ resume, update, undo, field, text, max = CAPS.summaryChars }) => {
  const previous = resume[field];
  const next = text.slice(0, max);

  update((current) => ({ ...current, [field]: next }));

  undo?.push("AI suggestion applied", () =>
    update((current) => (current[field] === next ? { ...current, [field]: previous } : current))
  );
};

/** What the writing assistant needs to draft a summary: the rest of the resume, in brief. */
export const summaryContext = (resume) => ({
  skills: allSkills(resume).join(", "),
  experienceTitles: resume.experience
    .map((entry) => [entry.role, entry.company].map((part) => part.trim()).filter(Boolean).join(" at "))
    .filter(Boolean)
    .join("; "),
  projectNames: resume.projects.map((project) => project.name.trim()).filter(Boolean).join(", "),
  education: resume.education
    .map((entry) => [entry.degree, entry.field, entry.institution].map((part) => part.trim()).filter(Boolean).join(", "))
    .filter(Boolean)
    .join("; "),
});
