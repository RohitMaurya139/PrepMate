/**
 * How far along each section is, for the builder's section list and progress.
 *
 * Progress counts content, not steps: the old wizard said "100% complete" on
 * its last step even with nothing entered.
 */

import { customSectionFor, isCustomKey } from "./layout.js";

/** What every fresher resume needs. Experience is optional: many freshers have none yet. */
export const ESSENTIAL_SECTIONS = Object.freeze(["contact", "summary", "education", "skills", "projects"]);

const filled = (value) => typeof value === "string" && value.trim() !== "";

const wordCount = (value) => (typeof value === "string" ? value.trim().split(/\s+/).filter(Boolean).length : 0);

const hasBullet = (entry) => entry.bullets.some((bullet) => filled(bullet.text));

const status = (complete, started) => (complete ? "complete" : started ? "partial" : "empty");

const CHECKS = {
  contact: ({ contact }) =>
    status(
      filled(contact.name) && filled(contact.email) && filled(contact.phone),
      [contact.name, contact.email, contact.phone, contact.location, contact.linkedin, contact.github].some(filled)
    ),

  summary: ({ summary }) => status(wordCount(summary) >= 20, filled(summary)),

  education: ({ education }) =>
    status(
      education.some(
        (entry) => filled(entry.institution) && filled(entry.degree) && (filled(entry.end) || entry.current || filled(entry.dateText))
      ),
      education.length > 0
    ),

  skills: ({ skillGroups }) => {
    const count = skillGroups.reduce((total, group) => total + group.skills.filter(filled).length, 0);
    return status(count >= 5, count > 0);
  },

  experience: ({ experience }) =>
    status(experience.some((entry) => filled(entry.role) && filled(entry.company) && hasBullet(entry)), experience.length > 0),

  projects: ({ projects }) => status(projects.some((entry) => filled(entry.name) && hasBullet(entry)), projects.length > 0),

  certifications: ({ certifications }) =>
    status(certifications.some((entry) => filled(entry.name)), certifications.length > 0),

  achievements: ({ achievements }) => status(achievements.some((entry) => filled(entry.text)), achievements.length > 0),

  positions: ({ positions }) =>
    status(positions.some((entry) => filled(entry.role) && filled(entry.organisation)), positions.length > 0),

  coursework: ({ coursework }) => status(filled(coursework), false),
};

/** "complete", "partial" or "empty". */
export const sectionStatus = (resume, key) => {
  if (isCustomKey(key)) {
    const section = customSectionFor(resume, key);

    if (!section) return "empty";

    return status(
      filled(section.title) && section.items.some((item) => filled(item.text)),
      filled(section.title) || section.items.length > 0
    );
  }

  return Object.hasOwn(CHECKS, key) ? CHECKS[key](resume) : "empty";
};

export const essentialsProgress = (resume) => ({
  done: ESSENTIAL_SECTIONS.filter((key) => sectionStatus(resume, key) === "complete").length,
  total: ESSENTIAL_SECTIONS.length,
});
