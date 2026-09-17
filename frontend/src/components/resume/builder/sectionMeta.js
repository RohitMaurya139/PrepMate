/** What the builder shows for each section it can edit. */

import { customSectionFor, isCustomKey, sectionLabel } from "../model/layout.js";
import { sectionKeyOf } from "../model/sections.js";

export const CONTACT_LABEL = "Contact details";

export const SECTION_HELP = Object.freeze({
  contact: "How recruiters reach you. Email, phone and profile links become clickable in the PDF.",
  summary: "Two to four sentences on who you are, what you are good at and the role you want.",
  education: "Your degree first. Add Class XII and Class X if the companies you apply to ask for them.",
  skills: "Group skills by type. They print exactly as you type them, so gRPC stays gRPC.",
  experience: "Internships, part-time work and freelance jobs, most recent first.",
  projects: "What you built, the tools you used, and what it achieved.",
  certifications:
    "Certificates from courses and exams you have passed, like AWS, Google Cloud, NPTEL or Coursera. Add the credential link if there is one.",
  achievements: "Hackathon results, coding contest ranks, scholarships and awards. A number makes each one concrete.",
  positions: "Leadership in clubs, societies, fests or student bodies, and what you achieved in the role.",
  coursework: "Subjects that match the jobs you want, separated by commas. Most useful while your experience section is short.",
});

const CUSTOM_HELP = "A section of your own, like Languages, Volunteering or Publications. Keep it short and relevant to the job.";

export const sectionHelp = (key) => {
  if (isCustomKey(key)) return CUSTOM_HELP;

  return Object.hasOwn(SECTION_HELP, key) ? SECTION_HELP[key] : "";
};

/** The choices in "Add section", keyed like `addableSections` returns them. */
export const ADD_SECTION_TEXT = Object.freeze({
  certifications: { label: "Certifications", description: "AWS, NPTEL, Coursera and other certificates" },
  achievements: { label: "Achievements", description: "Hackathons, contest ranks, scholarships, awards" },
  positions: { label: "Positions of Responsibility", description: "Club, society and fest leadership" },
  coursework: { label: "Relevant Coursework", description: "Subjects that match the job" },
  custom: { label: "Custom section", description: "Languages, volunteering, publications and more" },
});

export const STATUS_TEXT = Object.freeze({ complete: "complete", partial: "in progress", empty: "not started" });

const ENTRY_TITLES = {
  experience: (entry) => entry.role || entry.company,
  projects: (entry) => entry.name,
  education: (entry) => entry.degree || entry.institution,
  certifications: (entry) => entry.name,
  positions: (entry) => entry.role || entry.organisation,
  skillGroups: (entry) => entry.label,
};

const itemLabel = (index) => `item ${index + 1}`;

/**
 * Where a ref points, in words: "Experience · Software Development Intern ·
 * bullet 2". Parts that no longer exist are left off; a ref to an unknown
 * section gives "".
 */
export const refLabel = (resume, ref) => {
  const key = sectionKeyOf(ref);

  if (!key) return "";

  const parts = [key === "contact" ? CONTACT_LABEL : sectionLabel(resume, key)];

  if (ref.entryId && isCustomKey(key)) {
    const position = customSectionFor(resume, key)?.items.findIndex((item) => item.id === ref.bulletId) ?? -1;

    if (position >= 0) parts.push(itemLabel(position));
  } else if (ref.entryId) {
    const list = Array.isArray(resume[ref.section]) ? resume[ref.section] : [];
    const index = list.findIndex((entry) => entry.id === ref.entryId);
    const entry = list[index];

    if (entry && ref.section === "achievements") {
      parts.push(itemLabel(index));
    } else if (entry) {
      parts.push(ENTRY_TITLES[ref.section]?.(entry)?.trim() || `entry ${index + 1}`);

      const bullet = ref.bulletId && Array.isArray(entry.bullets) ? entry.bullets.findIndex((item) => item.id === ref.bulletId) : -1;

      if (bullet >= 0) parts.push(`bullet ${bullet + 1}`);
    }
  }

  return parts.filter(Boolean).join(" · ");
};
