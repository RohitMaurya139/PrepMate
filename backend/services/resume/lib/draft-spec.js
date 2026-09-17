/**
 * The resume builder's draft, as the server accepts it.
 *
 * Mirrors the builder's `normaliseResume` (frontend/src/components/resume/
 * model/schema.js): the same keys, caps and repairs, so a draft sent for
 * scoring, tailoring or saving means exactly what the builder showed.
 * draft-spec.test.js checks that the two give identical results.
 */

import crypto from "node:crypto";

import { AppError } from "../../../shared/http/http.js";

export const DRAFT_CAPS = Object.freeze({
  entries: 12,
  bullets: 10,
  bulletChars: 400,
  summaryChars: 1200,
  skillGroups: 10,
  skills: 60,
  skillChars: 60,
  customSections: 5,
  customItems: 12,
  extraLinks: 3,
  courseworkChars: 600,
  headingChars: 60,
});

/** Far above any real resume (a full one is about 20 KB of JSON). */
export const MAX_DRAFT_BYTES = 200_000;

export const TEMPLATE_IDS = Object.freeze(["classic", "latex", "modern", "compact"]);
export const FONT_IDS = Object.freeze(["tinos", "source-serif-4", "inter", "source-sans-3"]);
export const PAPER_IDS = Object.freeze(["A4", "Letter"]);

const DEFAULT_TEMPLATE = "classic";
const DEFAULT_ACCENT = "#1f3a8a";
const DENSITY_LEVELS = 4;

export const CORE_SECTIONS = Object.freeze(["summary", "education", "skills", "experience", "projects"]);
export const OPTIONAL_SECTIONS = Object.freeze(["certifications", "achievements", "positions", "coursework"]);
export const DEFAULT_ORDER = Object.freeze([...CORE_SECTIONS, ...OPTIONAL_SECTIONS]);

export const customSectionKey = (id) => `custom:${id}`;

const SHORT = 120;
const URL_CHARS = 300;
const LABEL = 60;
const MAX_ID = 64;

const SCORE_TYPES = ["cgpa", "percentage"];
const ACCENT = /^#[0-9a-f]{6}$/i;
const DATE_VALUE = /^\d{4}(?:-(?:0[1-9]|1[0-2]))?$/;

const isObject = (value) => Boolean(value) && typeof value === "object" && !Array.isArray(value);

const clamp = (value, max) => (typeof value === "string" ? value.slice(0, max) : "");

const dateValue = (value) => (typeof value === "string" && DATE_VALUE.test(value) ? value : "");

const objects = (value, max) => (Array.isArray(value) ? value.filter(isObject).slice(0, max) : []);

/** Keep valid, unique ids; replace missing or repeated ones. */
const withIds = (items, makeId, build) => {
  const used = new Set();

  return items.map((item) => {
    let id = typeof item.id === "string" && item.id && item.id.length <= MAX_ID ? item.id : "";

    while (!id || used.has(id)) id = makeId();

    used.add(id);

    return { id, ...build(item) };
  });
};

const bulletsOf = (value, makeId) =>
  withIds(objects(value, DRAFT_CAPS.bullets), makeId, (bullet) => ({ text: clamp(bullet.text, DRAFT_CAPS.bulletChars) }));

const datesOf = (entry) => ({
  start: dateValue(entry.start),
  end: dateValue(entry.end),
  current: entry.current === true,
  dateText: clamp(entry.dateText, LABEL),
});

const ENTRY_BUILDERS = {
  experience: (entry, makeId) => ({
    role: clamp(entry.role, SHORT),
    company: clamp(entry.company, SHORT),
    location: clamp(entry.location, SHORT),
    ...datesOf(entry),
    bullets: bulletsOf(entry.bullets, makeId),
  }),

  projects: (entry, makeId) => ({
    name: clamp(entry.name, SHORT),
    techStack: clamp(entry.techStack, URL_CHARS),
    repoUrl: clamp(entry.repoUrl, URL_CHARS),
    liveUrl: clamp(entry.liveUrl, URL_CHARS),
    ...datesOf(entry),
    bullets: bulletsOf(entry.bullets, makeId),
  }),

  education: (entry) => ({
    institution: clamp(entry.institution, SHORT),
    degree: clamp(entry.degree, SHORT),
    field: clamp(entry.field, SHORT),
    location: clamp(entry.location, SHORT),
    ...datesOf(entry),
    scoreType: SCORE_TYPES.includes(entry.scoreType) ? entry.scoreType : "",
    score: clamp(entry.score, 20),
  }),

  certifications: (entry) => ({
    name: clamp(entry.name, SHORT),
    issuer: clamp(entry.issuer, SHORT),
    date: dateValue(entry.date),
    link: clamp(entry.link, URL_CHARS),
  }),

  achievements: (entry) => ({ text: clamp(entry.text, DRAFT_CAPS.bulletChars) }),

  positions: (entry, makeId) => ({
    role: clamp(entry.role, SHORT),
    organisation: clamp(entry.organisation, SHORT),
    ...datesOf(entry),
    bullets: bulletsOf(entry.bullets, makeId),
  }),
};

const entriesOf = (value, section, makeId) =>
  withIds(objects(value, DRAFT_CAPS.entries), makeId, (entry) => ENTRY_BUILDERS[section](entry, makeId));

const contactOf = (value, makeId) => {
  const contact = isObject(value) ? value : {};

  return {
    name: clamp(contact.name, SHORT),
    email: clamp(contact.email, SHORT),
    phone: clamp(contact.phone, 40),
    location: clamp(contact.location, SHORT),
    linkedin: clamp(contact.linkedin, URL_CHARS),
    github: clamp(contact.github, URL_CHARS),
    links: withIds(objects(contact.links, DRAFT_CAPS.extraLinks), makeId, (link) => ({
      label: clamp(link.label, 40),
      url: clamp(link.url, URL_CHARS),
    })),
  };
};

/** Skills are trimmed, never re-cased, and unique across all groups. */
const skillGroupsOf = (value, makeId) => {
  const seen = new Set();
  let remaining = DRAFT_CAPS.skills;

  return withIds(objects(value, DRAFT_CAPS.skillGroups), makeId, (group) => {
    const skills = [];

    for (const raw of Array.isArray(group.skills) ? group.skills : []) {
      if (typeof raw !== "string" || remaining === 0) continue;

      const skill = raw.trim().slice(0, DRAFT_CAPS.skillChars);
      const key = skill.toLowerCase();

      if (!skill || seen.has(key)) continue;

      seen.add(key);
      skills.push(skill);
      remaining -= 1;
    }

    return { label: clamp(group.label, 40), skills };
  });
};

const customSectionsOf = (value, makeId) =>
  withIds(objects(value, DRAFT_CAPS.customSections), makeId, (section) => ({
    title: clamp(section.title, DRAFT_CAPS.headingChars),
    items: withIds(objects(section.items, DRAFT_CAPS.customItems), makeId, (item) => ({
      text: clamp(item.text, DRAFT_CAPS.bulletChars),
    })),
  }));

/** Whether an optional section holds anything. An added entry counts, even while blank. */
const holdsContent = (draft, key) => (key === "coursework" ? draft.coursework.trim() !== "" : draft[key].length > 0);

const settingsOf = (value, draft) => {
  const settings = isObject(value) ? value : {};
  const customKeys = draft.customSections.map((section) => customSectionKey(section.id));
  const known = new Set([...DEFAULT_ORDER, ...customKeys]);

  const knownUnique = (keys) => [...new Set((Array.isArray(keys) ? keys : []).filter((key) => known.has(key)))];

  // As in the builder: the saved order first, then core sections, optional
  // sections that hold something, and custom sections.
  const sectionOrder = knownUnique(settings.sectionOrder);
  const required = [...CORE_SECTIONS, ...OPTIONAL_SECTIONS.filter((key) => holdsContent(draft, key)), ...customKeys];

  for (const key of required) {
    if (!sectionOrder.includes(key)) sectionOrder.push(key);
  }

  const headings = {};

  if (isObject(settings.headings)) {
    for (const [key, label] of Object.entries(settings.headings)) {
      const text = clamp(label, DRAFT_CAPS.headingChars).trim();
      if (known.has(key) && text) headings[key] = text;
    }
  }

  const density = Number(settings.density);

  return {
    template: TEMPLATE_IDS.includes(settings.template) ? settings.template : DEFAULT_TEMPLATE,
    font: FONT_IDS.includes(settings.font) ? settings.font : "auto",
    accent: typeof settings.accent === "string" && ACCENT.test(settings.accent) ? settings.accent.toLowerCase() : DEFAULT_ACCENT,
    density: Number.isFinite(density) ? Math.min(DENSITY_LEVELS - 1, Math.max(0, Math.round(density))) : 0,
    paper: PAPER_IDS.includes(settings.paper) ? settings.paper : "A4",
    sectionOrder,
    hidden: knownUnique(settings.hidden).filter((key) => sectionOrder.includes(key)),
    headings,
  };
};

const byteSize = (value) => {
  try {
    return Buffer.byteLength(JSON.stringify(value), "utf8");
  } catch {
    return Number.POSITIVE_INFINITY;
  }
};

/**
 * A draft from the browser, normalised. Throws 400 DRAFT_INVALID for anything
 * but an object, and 413 DRAFT_TOO_LARGE before doing any work on a huge one.
 */
export const sanitiseDraft = (raw, { makeId = () => crypto.randomUUID() } = {}) => {
  if (!isObject(raw)) {
    throw new AppError("The resume draft is missing or malformed.", 400, "DRAFT_INVALID");
  }

  if (byteSize(raw) > MAX_DRAFT_BYTES) {
    throw new AppError("This resume is too large to process. Remove some content and try again.", 413, "DRAFT_TOO_LARGE");
  }

  const customSections = customSectionsOf(raw.customSections, makeId);

  const draft = {
    contact: contactOf(raw.contact, makeId),
    targetRole: clamp(raw.targetRole, SHORT),
    summary: clamp(raw.summary, DRAFT_CAPS.summaryChars),
    skillGroups: skillGroupsOf(raw.skillGroups, makeId),
    experience: entriesOf(raw.experience, "experience", makeId),
    projects: entriesOf(raw.projects, "projects", makeId),
    education: entriesOf(raw.education, "education", makeId),
    certifications: entriesOf(raw.certifications, "certifications", makeId),
    achievements: entriesOf(raw.achievements, "achievements", makeId),
    positions: entriesOf(raw.positions, "positions", makeId),
    coursework: clamp(raw.coursework, DRAFT_CAPS.courseworkChars),
    customSections,
  };

  return { ...draft, settings: settingsOf(raw.settings, draft) };
};

const filled = (value) => typeof value === "string" && value.trim() !== "";

const anyFilled = (items, fields) => items.some((item) => fields.some((field) => filled(item[field])));

const anyBullet = (items, list = "bullets") => items.some((item) => item[list].some((bullet) => filled(bullet.text)));

/** True when a draft has nothing to score or tailor. Contact details and settings alone don't count. */
export const isDraftEmpty = (draft) =>
  !(
    filled(draft.summary) ||
    filled(draft.coursework) ||
    draft.skillGroups.some((group) => group.skills.some(filled)) ||
    anyFilled(draft.experience, ["role", "company"]) ||
    anyBullet(draft.experience) ||
    anyFilled(draft.projects, ["name"]) ||
    anyBullet(draft.projects) ||
    anyFilled(draft.education, ["institution", "degree"]) ||
    anyFilled(draft.certifications, ["name"]) ||
    anyFilled(draft.achievements, ["text"]) ||
    anyFilled(draft.positions, ["role", "organisation"]) ||
    anyBullet(draft.positions) ||
    anyBullet(draft.customSections, "items")
  );
