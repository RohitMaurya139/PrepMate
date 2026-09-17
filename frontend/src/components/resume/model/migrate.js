/**
 * Moving older data into the version 2 resume.
 *
 * - `migrateV1`: the builder's first draft format (one description textarea
 *   per entry, a free-text duration, skills as a comma-separated string).
 * - `mapAnalysedResume`: the scorer's analysis, whose sections are flat lines
 *   of text, into a version 1 draft that `migrateV1` then upgrades.
 *
 * `migrateV1` is deterministic (derived ids, no randomness), so it can run
 * during render without keys changing between renders.
 */

import { parseDuration } from "./dates.js";
import { newId } from "./ids.js";
import { normaliseResume } from "./schema.js";
import { categoriseSkills } from "./skillCatalog.js";

const text = (value) => (typeof value === "string" ? value : "");

const objects = (value) =>
  Array.isArray(value) ? value.filter((item) => item && typeof item === "object" && !Array.isArray(item)) : [];

const BULLET_PREFIX = /^\s*[•●◦▪▫‣⁃∙·*–—-]+\s*/;

/** Description text -> bullet lines, without glyphs or blank lines. */
export const splitBullets = (value) =>
  text(value)
    .split(/\r?\n/)
    .map((line) => line.replace(BULLET_PREFIX, "").trim())
    .filter(Boolean);

/** "8.4", "8.4/10", "CGPA: 9.1" are CGPA; "91%" or "91" are percentages. */
export const parseScore = (value) => {
  const raw = text(value).trim();

  if (!raw) return { scoreType: "", score: "" };

  const percent = /^(?:percentage|marks|score)?\s*:?\s*(\d{1,3}(?:\.\d+)?)\s*%$/i.exec(raw);
  if (percent) return { scoreType: "percentage", score: percent[1] };

  const cgpa = /^(?:c?gpa|cpi|sgpa)?\s*:?\s*(\d{1,2}(?:\.\d+)?)(?:\s*\/\s*10)?$/i.exec(raw);
  if (cgpa && Number(cgpa[1]) <= 10) return { scoreType: "cgpa", score: cgpa[1] };

  const plain = /^(\d{2,3}(?:\.\d+)?)$/.exec(raw);
  if (plain && Number(plain[1]) <= 100) return { scoreType: "percentage", score: plain[1] };

  return { scoreType: "", score: raw };
};

/**
 * Free-text dates -> structured ones, or `dateText` when unreadable. A lone
 * date on an education entry is the passing year, so it becomes the end.
 */
const datesFrom = (value, { loneDateIsEnd = false } = {}) => {
  const raw = text(value).trim();

  if (!raw) return { start: "", end: "", current: false, dateText: "" };

  const parsed = parseDuration(raw);

  if (!parsed) return { start: "", end: "", current: false, dateText: raw };

  if (loneDateIsEnd && !parsed.end && !parsed.current) {
    return { start: "", end: parsed.start, current: false, dateText: "" };
  }

  return { ...parsed, dateText: "" };
};

const idOf = (entry, section, index) => (typeof entry.id === "string" && entry.id ? entry.id : `${section}-${index}`);

const bulletsFrom = (entryId, description) =>
  splitBullets(description).map((line, index) => ({ id: `${entryId}:b${index}`, text: line }));

const slug = (label) => label.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");

/** Ids generated during migration are derived, so migrating twice gives the same result. */
const derivedIds = () => {
  let next = 0;
  return () => `migrated-${(next += 1)}`;
};

export const migrateV1 = (draft) => {
  const v1 = draft && typeof draft === "object" ? draft : {};

  const skills = text(v1.skills)
    .split(/[,;|\n]+/)
    .map((skill) => skill.trim())
    .filter(Boolean);

  return normaliseResume(
    {
      contact: {
        name: text(v1.name),
        email: text(v1.email),
        phone: text(v1.phone),
        location: text(v1.location),
        linkedin: text(v1.linkedin),
        github: text(v1.github),
        links: [],
      },
      targetRole: text(v1.targetRole),
      summary: text(v1.summary),
      skillGroups: categoriseSkills(skills).map((group) => ({ id: `group-${slug(group.label)}`, ...group })),
      experience: objects(v1.experience).map((entry, index) => {
        const id = idOf(entry, "experience", index);

        return {
          id,
          role: text(entry.role),
          company: text(entry.company),
          location: "",
          ...datesFrom(entry.duration),
          bullets: bulletsFrom(id, entry.description),
        };
      }),
      projects: objects(v1.projects).map((entry, index) => {
        const id = idOf(entry, "project", index);

        return {
          id,
          name: text(entry.name),
          techStack: text(entry.techStack),
          repoUrl: text(entry.github),
          liveUrl: "",
          start: "",
          end: "",
          current: false,
          dateText: "",
          bullets: bulletsFrom(id, entry.description),
        };
      }),
      education: objects(v1.education).map((entry, index) => ({
        id: idOf(entry, "education", index),
        institution: text(entry.college),
        degree: text(entry.degree),
        field: text(entry.branch),
        location: "",
        ...datesFrom(entry.year, { loneDateIsEnd: true }),
        ...parseScore(entry.cgpa),
      })),
    },
    { makeId: derivedIds() }
  );
};

/** "Bidding engine - realtime bidding" -> name + description. */
const PROJECT_NAME_SEPARATOR = /\s+[-–—:]\s+|:\s+/;
const MAX_PROJECT_NAME = 60;

const lines = (list) =>
  Array.isArray(list) ? list.filter((item) => typeof item === "string" && item.trim()).map((item) => item.trim()) : [];

const splitProject = (line) => {
  const match = PROJECT_NAME_SEPARATOR.exec(line);

  if (match && match.index > 0 && match.index <= MAX_PROJECT_NAME) {
    return {
      name: line.slice(0, match.index).trim(),
      description: line.slice(match.index + match[0].length).trim(),
    };
  }

  return { name: "", description: line };
};

/**
 * The analysed resume (from the scorer) as a version 1 draft.
 *
 * The analysis stores experience, projects and education as free-text lines,
 * so each line becomes an entry whose remaining fields the user fills in.
 */
export const mapAnalysedResume = (resume) => {
  const draft = {
    name: "",
    email: "",
    phone: "",
    location: "",
    linkedin: "",
    github: "",
    summary: "",
    skills: "",
    experience: [],
    projects: [],
    education: [],
    targetRole: "",
  };

  if (!resume || typeof resume !== "object") return draft;

  return {
    ...draft,
    name: text(resume.name).trim(),
    email: text(resume.email).trim(),
    phone: text(resume.phone).trim(),
    summary: text(resume.summary).trim(),
    targetRole: text(resume.suggestedRole).trim(),
    skills: lines(resume.skills).join(", "),
    experience: lines(resume.experience).map((description) => ({
      id: newId(),
      company: "",
      role: "",
      duration: "",
      description,
    })),
    projects: lines(resume.projects).map((line) => ({
      id: newId(),
      techStack: "",
      github: "",
      ...splitProject(line),
    })),
    education: lines(resume.education).map((college) => ({
      id: newId(),
      college,
      degree: "",
      branch: "",
      cgpa: "",
      year: "",
    })),
  };
};
