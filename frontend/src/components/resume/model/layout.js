/**
 * Which sections a resume shows, in what order, and under which headings.
 */

/** On every resume. They can be hidden, but not removed. */
export const CORE_SECTIONS = Object.freeze(["summary", "education", "skills", "experience", "projects"]);

/** On a resume once the user adds them, or once they hold something (after an import, say). */
export const OPTIONAL_SECTIONS = Object.freeze(["certifications", "achievements", "positions", "coursework"]);

/** Education and skills come early: for a fresher they carry more weight than experience. */
export const DEFAULT_ORDER = Object.freeze([...CORE_SECTIONS, ...OPTIONAL_SECTIONS]);

/** Conventional headings, which ATS parsers use to split a resume into sections. */
export const SECTION_LABELS = Object.freeze({
  summary: "Summary",
  education: "Education",
  skills: "Technical Skills",
  experience: "Experience",
  projects: "Projects",
  certifications: "Certifications",
  achievements: "Achievements",
  positions: "Positions of Responsibility",
  coursework: "Relevant Coursework",
});

const CUSTOM_PREFIX = "custom:";

export const customSectionKey = (id) => `${CUSTOM_PREFIX}${id}`;

export const isCustomKey = (key) => typeof key === "string" && key.startsWith(CUSTOM_PREFIX);

export const customSectionFor = (resume, key) =>
  isCustomKey(key) ? (resume.customSections.find((section) => customSectionKey(section.id) === key) ?? null) : null;

const filled = (value) => typeof value === "string" && value.trim().length > 0;

const CONTENT_CHECKS = {
  summary: (resume) => filled(resume.summary),
  education: (resume) => resume.education.some((entry) => filled(entry.institution) || filled(entry.degree)),
  skills: (resume) => resume.skillGroups.some((group) => group.skills.some(filled)),
  experience: (resume) => resume.experience.some((entry) => filled(entry.role) || filled(entry.company)),
  projects: (resume) => resume.projects.some((entry) => filled(entry.name)),
  certifications: (resume) => resume.certifications.some((entry) => filled(entry.name)),
  achievements: (resume) => resume.achievements.some((entry) => filled(entry.text)),
  positions: (resume) => resume.positions.some((entry) => filled(entry.role) || filled(entry.organisation)),
  coursework: (resume) => filled(resume.coursework),
};

/** True when the section has something worth printing. */
export const hasContent = (resume, key) => {
  if (isCustomKey(key)) {
    const section = customSectionFor(resume, key);
    return Boolean(section?.items.some((item) => filled(item.text)));
  }

  return Object.hasOwn(CONTENT_CHECKS, key) ? CONTENT_CHECKS[key](resume) : false;
};

/** Section keys to print, in the saved order, without hidden or empty ones. */
export const visibleSections = (resume) => {
  const hidden = new Set(resume.settings.hidden);

  return resume.settings.sectionOrder.filter((key) => !hidden.has(key) && hasContent(resume, key));
};

export const sectionLabel = (resume, key) => {
  const custom = resume.settings.headings?.[key];

  if (filled(custom)) return custom.trim();

  if (isCustomKey(key)) return customSectionFor(resume, key)?.title.trim() || "Additional Information";

  return Object.hasOwn(SECTION_LABELS, key) ? SECTION_LABELS[key] : "";
};
