/**
 * The resume, version 2: one normalised shape for the builder, the templates
 * and the API.
 *
 * `normaliseResume` treats its input as untrusted (localStorage, an old draft,
 * an AI import, the server): only known fields survive, each with the right
 * type, within size caps, and every entry gets a unique id. It never trims
 * free text, so it is safe to run on something the user is still typing.
 */

import { DEFAULT_TEMPLATE, TEMPLATE_IDS } from "../templates/registry.js";
import { isDateValue } from "./dates.js";
import { newId } from "./ids.js";
import { CORE_SECTIONS, DEFAULT_ORDER, OPTIONAL_SECTIONS, customSectionKey } from "./layout.js";
import { DEFAULT_ACCENT, DENSITIES, FONTS, PAPERS } from "./print.js";

export { DEFAULT_ACCENT };

/** Kept in step with the resume service's draft sanitiser. */
export const CAPS = Object.freeze({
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

const SHORT = 120;
const URL_CHARS = 300;
const LABEL = 60;
const MAX_ID = 64;

const SCORE_TYPES = ["cgpa", "percentage"];
const ACCENT = /^#[0-9a-f]{6}$/i;

const isObject = (value) => Boolean(value) && typeof value === "object" && !Array.isArray(value);

const clamp = (value, max) => (typeof value === "string" ? value.slice(0, max) : "");

const dateValue = (value) => (isDateValue(value) ? value : "");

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
  withIds(objects(value, CAPS.bullets), makeId, (bullet) => ({ text: clamp(bullet.text, CAPS.bulletChars) }));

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

  achievements: (entry) => ({ text: clamp(entry.text, CAPS.bulletChars) }),

  positions: (entry, makeId) => ({
    role: clamp(entry.role, SHORT),
    organisation: clamp(entry.organisation, SHORT),
    ...datesOf(entry),
    bullets: bulletsOf(entry.bullets, makeId),
  }),
};

const entriesOf = (value, section, makeId) =>
  withIds(objects(value, CAPS.entries), makeId, (entry) => ENTRY_BUILDERS[section](entry, makeId));

const contactOf = (value, makeId) => {
  const contact = isObject(value) ? value : {};

  return {
    name: clamp(contact.name, SHORT),
    email: clamp(contact.email, SHORT),
    phone: clamp(contact.phone, 40),
    location: clamp(contact.location, SHORT),
    linkedin: clamp(contact.linkedin, URL_CHARS),
    github: clamp(contact.github, URL_CHARS),
    links: withIds(objects(contact.links, CAPS.extraLinks), makeId, (link) => ({
      label: clamp(link.label, 40),
      url: clamp(link.url, URL_CHARS),
    })),
  };
};

/** Skills are atomic chips: trimmed, never re-cased, unique across all groups. */
const skillGroupsOf = (value, makeId) => {
  const seen = new Set();
  let remaining = CAPS.skills;

  return withIds(objects(value, CAPS.skillGroups), makeId, (group) => {
    const skills = [];

    for (const raw of Array.isArray(group.skills) ? group.skills : []) {
      if (typeof raw !== "string" || remaining === 0) continue;

      const skill = raw.trim().slice(0, CAPS.skillChars);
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
  withIds(objects(value, CAPS.customSections), makeId, (section) => ({
    title: clamp(section.title, CAPS.headingChars),
    items: withIds(objects(section.items, CAPS.customItems), makeId, (item) => ({
      text: clamp(item.text, CAPS.bulletChars),
    })),
  }));

/** Whether an optional section holds anything. An added entry counts, even while blank. */
const holdsContent = (resume, key) => (key === "coursework" ? resume.coursework.trim() !== "" : resume[key].length > 0);

const settingsOf = (value, resume) => {
  const settings = isObject(value) ? value : {};
  const customKeys = resume.customSections.map((section) => customSectionKey(section.id));
  const known = new Set([...DEFAULT_ORDER, ...customKeys]);

  const knownUnique = (keys) => [...new Set((Array.isArray(keys) ? keys : []).filter((key) => known.has(key)))];

  // The saved order comes first, including optional sections the user added.
  // Core sections are on every resume, optional ones also once they hold
  // something, and custom ones for as long as they exist.
  const sectionOrder = knownUnique(settings.sectionOrder);
  const required = [...CORE_SECTIONS, ...OPTIONAL_SECTIONS.filter((key) => holdsContent(resume, key)), ...customKeys];

  for (const key of required) {
    if (!sectionOrder.includes(key)) sectionOrder.push(key);
  }

  const headings = {};

  if (isObject(settings.headings)) {
    for (const [key, label] of Object.entries(settings.headings)) {
      const text = clamp(label, CAPS.headingChars).trim();
      if (known.has(key) && text) headings[key] = text;
    }
  }

  const density = Number(settings.density);

  return {
    template: TEMPLATE_IDS.includes(settings.template) ? settings.template : DEFAULT_TEMPLATE,
    font: Object.hasOwn(FONTS, settings.font) ? settings.font : "auto",
    accent: typeof settings.accent === "string" && ACCENT.test(settings.accent) ? settings.accent.toLowerCase() : DEFAULT_ACCENT,
    density: Number.isFinite(density) ? Math.min(DENSITIES.length - 1, Math.max(0, Math.round(density))) : 0,
    paper: Object.hasOwn(PAPERS, settings.paper) ? settings.paper : "A4",
    sectionOrder,
    hidden: knownUnique(settings.hidden).filter((key) => sectionOrder.includes(key)),
    headings,
  };
};

export const normaliseResume = (raw, { makeId = newId } = {}) => {
  const source = isObject(raw) ? raw : {};
  const customSections = customSectionsOf(source.customSections, makeId);

  const resume = {
    contact: contactOf(source.contact, makeId),
    targetRole: clamp(source.targetRole, SHORT),
    summary: clamp(source.summary, CAPS.summaryChars),
    skillGroups: skillGroupsOf(source.skillGroups, makeId),
    experience: entriesOf(source.experience, "experience", makeId),
    projects: entriesOf(source.projects, "projects", makeId),
    education: entriesOf(source.education, "education", makeId),
    certifications: entriesOf(source.certifications, "certifications", makeId),
    achievements: entriesOf(source.achievements, "achievements", makeId),
    positions: entriesOf(source.positions, "positions", makeId),
    coursework: clamp(source.coursework, CAPS.courseworkChars),
    customSections,
  };

  return { ...resume, settings: settingsOf(source.settings, resume) };
};

export const emptyResume = () => normaliseResume({});

const CONTACT_TEXT = ["name", "email", "phone", "location", "linkedin", "github"];
const LISTS = ["skillGroups", "experience", "projects", "education", "certifications", "achievements", "positions", "customSections"];

const hasText = (value) => typeof value === "string" && value.trim() !== "";

/** True when nothing has been entered. An added entry counts, even while blank. */
export const isResumeEmpty = (resume) => {
  const contact = resume?.contact ?? {};

  if (CONTACT_TEXT.some((field) => hasText(contact[field]))) return false;
  if (Array.isArray(contact.links) && contact.links.length) return false;
  if (["targetRole", "summary", "coursework"].some((field) => hasText(resume?.[field]))) return false;

  return LISTS.every((list) => !(Array.isArray(resume?.[list]) && resume[list].length));
};
