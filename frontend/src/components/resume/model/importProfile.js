/**
 * The resume service's structured import (POST /api/resume/builder-import)
 * as a builder resume.
 *
 * The profile arrives in the version 2 shape without ids or settings. Only
 * content fields are read from it. The current layout (template, colours,
 * section order, headings) is kept, except that nothing imported starts out
 * hidden: a hidden section would look like part of the import went missing.
 */

import { newId } from "./ids.js";
import { normaliseResume } from "./schema.js";
import { categoriseSkills } from "./skillCatalog.js";

const CONTENT_FIELDS = [
  "contact",
  "summary",
  "experience",
  "projects",
  "education",
  "certifications",
  "achievements",
  "positions",
  "coursework",
];

const isObject = (value) => Boolean(value) && typeof value === "object" && !Array.isArray(value);

/** Skills the model left without group labels are sorted into the builder's groups. */
const skillGroupsFrom = (value) => {
  const groups = Array.isArray(value) ? value.filter(isObject) : [];
  const labelled = groups.some((group) => typeof group.label === "string" && group.label.trim());

  if (!groups.length || labelled) return groups;

  return categoriseSkills(groups.flatMap((group) => (Array.isArray(group.skills) ? group.skills : [])));
};

export const resumeFromProfile = (profile, { settings, targetRole = "", makeId = newId } = {}) => {
  const source = isObject(profile) ? profile : {};
  const content = Object.fromEntries(CONTENT_FIELDS.map((field) => [field, source[field]]));

  return normaliseResume(
    {
      ...content,
      targetRole,
      skillGroups: skillGroupsFrom(source.skillGroups),
      settings: isObject(settings) ? { ...settings, hidden: [] } : undefined,
    },
    { makeId }
  );
};
