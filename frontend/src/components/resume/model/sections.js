/**
 * Adding, removing and renaming the sections of a resume.
 *
 * Core sections are on every resume and can only be hidden. Optional sections
 * (certifications, achievements, positions, coursework) and custom sections
 * are on it once the user adds them, so a fresher's section list starts short.
 */

import { newId } from "./ids.js";
import { CORE_SECTIONS, OPTIONAL_SECTIONS, SECTION_LABELS, customSectionFor, customSectionKey, isCustomKey } from "./layout.js";
import { CAPS } from "./schema.js";

/** The "Add section" choice that creates a new custom section. */
export const NEW_CUSTOM_SECTION = "custom";

const BLANKS = {
  certifications: () => ({ name: "", issuer: "", date: "", link: "" }),
  achievements: () => ({ text: "" }),
  positions: () => ({ role: "", organisation: "", start: "", end: "", current: false, dateText: "", bullets: [] }),
};

/** A new, empty entry (without an id) for an optional list section, or null for any other section. */
export const blankEntry = (section) => (Object.hasOwn(BLANKS, section) ? BLANKS[section]() : null);

/** The editor's sections: contact details first, then the resume's sections in order. */
export const editorSections = (resume) => [
  "contact",
  ...resume.settings.sectionOrder.filter((key) => Object.hasOwn(SECTION_LABELS, key) || Boolean(customSectionFor(resume, key))),
];

/** What "Add section" offers: optional sections not on the resume yet, then a custom section while there is room. */
export const addableSections = (resume) => [
  ...OPTIONAL_SECTIONS.filter((key) => !resume.settings.sectionOrder.includes(key)),
  ...(resume.customSections.length < CAPS.customSections ? [NEW_CUSTOM_SECTION] : []),
];

const withSettings = (resume, settings, content = {}) => ({ ...resume, ...content, settings: { ...resume.settings, ...settings } });

/**
 * Put a section at the end of the resume, with an empty entry ready to fill in.
 * Returns `{ resume, key }`, where `key` is the section to open, or null when
 * nothing could be added.
 */
export const addSection = (resume, kind, { makeId = newId } = {}) => {
  const { sectionOrder } = resume.settings;

  if (kind === NEW_CUSTOM_SECTION) {
    if (resume.customSections.length >= CAPS.customSections) return { resume, key: null };

    const section = { id: makeId(), title: "", items: [{ id: makeId(), text: "" }] };
    const key = customSectionKey(section.id);

    return {
      resume: withSettings(resume, { sectionOrder: [...sectionOrder, key] }, { customSections: [...resume.customSections, section] }),
      key,
    };
  }

  if (!OPTIONAL_SECTIONS.includes(kind)) return { resume, key: null };
  if (sectionOrder.includes(kind)) return { resume, key: kind };

  const entry = blankEntry(kind);
  const content = entry && resume[kind].length === 0 ? { [kind]: [{ id: makeId(), ...entry }] } : {};

  return { resume: withSettings(resume, { sectionOrder: [...sectionOrder, kind] }, content), key: kind };
};

const without = (headings, key) => Object.fromEntries(Object.entries(headings).filter(([item]) => item !== key));

/**
 * Take an optional or custom section off the resume, with everything in it.
 * Anything else (core sections, contact details, a section not on the resume)
 * is left as it is.
 */
export const removeSection = (resume, key) => {
  const { sectionOrder, hidden, headings } = resume.settings;
  const removable = OPTIONAL_SECTIONS.includes(key) || isCustomKey(key);

  if (!removable || CORE_SECTIONS.includes(key) || !sectionOrder.includes(key)) return resume;

  const settings = {
    sectionOrder: sectionOrder.filter((item) => item !== key),
    hidden: hidden.filter((item) => item !== key),
    headings: without(headings, key),
  };

  if (isCustomKey(key)) {
    return withSettings(resume, settings, {
      customSections: resume.customSections.filter((section) => customSectionKey(section.id) !== key),
    });
  }

  return withSettings(resume, settings, { [key]: key === "coursework" ? "" : [] });
};

/**
 * Change the heading printed for a section. For a built-in section, an empty
 * heading or its standard name goes back to the default; a custom section's
 * heading is its title.
 */
export const renameSection = (resume, key, heading) => {
  const text = (typeof heading === "string" ? heading.trim() : "").slice(0, CAPS.headingChars);

  if (isCustomKey(key)) {
    const section = customSectionFor(resume, key);

    if (!section) return resume;

    return {
      ...resume,
      customSections: resume.customSections.map((item) => (item === section ? { ...item, title: text } : item)),
    };
  }

  if (!Object.hasOwn(SECTION_LABELS, key)) return resume;

  const headings = without(resume.settings.headings, key);

  if (text && text !== SECTION_LABELS[key]) headings[key] = text;

  return withSettings(resume, { headings });
};

/** The editor section that holds a ref from the AI (a review issue, a tailoring suggestion), or null. */
export const sectionKeyOf = (ref) => {
  const section = ref?.section;

  if (section === "contact") return "contact";
  if (section === "skillGroups") return "skills";
  if (section === "customSections") return ref.entryId ? customSectionKey(ref.entryId) : null;

  return Object.hasOwn(SECTION_LABELS, section) ? section : null;
};

/** The id of the field a ref points at: a bullet's textarea or an entry's card. Null for a whole section. */
export const elementIdOf = (ref) => {
  if (!ref?.entryId) return null;
  if (ref.bulletId) return `bullet-${ref.bulletId}`;

  // Achievements are edited as a list of one-line items, like bullets.
  if (ref.section === "achievements") return `bullet-${ref.entryId}`;

  return `entry-${ref.entryId}`;
};
