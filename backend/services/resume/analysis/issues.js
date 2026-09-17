/**
 * Issues the code can prove, each with the exact marks it costs.
 *
 * Every issue carries a fixed gain (the matching penalty in marks.js), a
 * severity, and the resume's own line as evidence. The model adds judgement
 * issues on top of these; analyse.js drops model issues that repeat them.
 */

import { CONTACT_POINTS, PENALTIES } from "./marks.js";

const issue = (fields) => ({ source: "check", evidence: "", ...fields });

export const deterministicIssues = (facts) => {
  const issues = [];
  const { contact, examples = {} } = facts;

  if (facts.instructionLines.length) {
    issues.push(issue({
      id: "hidden-text", category: "ats", severity: "high", gain: PENALTIES.hiddenInstructions,
      title: "Text addressed to AI screeners",
      evidence: facts.instructionLines[0],
      why: "Screening tools and recruiters treat instructions aimed at them as an attempt to game the process.",
      fix: "Delete the line, and check the file for white or tiny text that came with a template.",
    }));
  }

  if (facts.unreadableText) {
    issues.push(issue({
      id: "unreadable-text", category: "ats", severity: "high", gain: PENALTIES.unreadableText,
      title: "Parts of the text can't be read cleanly",
      why: "ATS software reads the same garbled text, so skills and dates can be missed.",
      fix: "Export the PDF again from Word or Google Docs with standard fonts, and keep text out of images.",
    }));
  }

  if (facts.spacedHeadings.length) {
    issues.push(issue({
      id: "spaced-headings", category: "ats", severity: "high", gain: PENALTIES.spacedHeadings,
      title: "Spaced-out headings read as single letters",
      evidence: facts.spacedHeadings[0],
      why: "ATS software reads a heading like this as separate one-letter words, so it can't find the section.",
      fix: "Use normal letter spacing and style headings with size or weight instead.",
    }));
  }

  if (facts.pageCount !== null && facts.pageCount > 1) {
    issues.push(issue({
      id: "page-count", category: "ats",
      severity: facts.pageCount > 2 ? "high" : "medium",
      gain: facts.pageCount > 2 ? PENALTIES.longerThanTwoPages : PENALTIES.twoPages,
      title: `${facts.pageCount} pages is long for a fresher resume`,
      why: "A first screen takes seconds, and one page keeps your strongest work in view.",
      fix: "Drop school-level details, merge small projects and tighten bullets until it fits one page.",
    }));
  }

  const missingSections = [
    ["education", "Education"],
    ["skills", "Skills"],
  ].filter(([section]) => !facts.sections.includes(section)).map(([, label]) => label);

  if (!facts.sections.includes("experience") && !facts.sections.includes("projects")) missingSections.push("Projects or Experience");

  if (missingSections.length) {
    issues.push(issue({
      id: "missing-sections", category: "ats", severity: "medium", gain: missingSections.length * PENALTIES.missingSection,
      title: `Standard sections not found: ${missingSections.join(", ")}`,
      why: "ATS software files your details under recognised headings.",
      fix: "Use plain headings such as Education, Skills, Projects and Experience.",
    }));
  }

  if (!contact.email) {
    issues.push(issue({
      id: "no-email", category: "contact", severity: "high", gain: CONTACT_POINTS.email,
      title: "No email address",
      why: "Without an email address a recruiter has no easy way to reply.",
      fix: "Add a professional email address to the header.",
    }));
  }

  if (!contact.phone) {
    issues.push(issue({
      id: "no-phone", category: "contact", severity: "medium", gain: CONTACT_POINTS.phone,
      title: "No phone number",
      evidence: examples.contact,
      why: "Many recruiters in India call shortlisted candidates before emailing.",
      fix: "Add a phone number with the country code, such as +91.",
    }));
  }

  const hasCodeProfile = Boolean(contact.github || contact.portfolio);

  if (!contact.linkedin || !hasCodeProfile) {
    const neither = !contact.linkedin && !hasCodeProfile;

    issues.push(issue({
      id: "profile-links", category: "contact",
      severity: neither ? "high" : "medium",
      gain: neither
        ? CONTACT_POINTS.linkedin + CONTACT_POINTS.codeProfile + CONTACT_POINTS.clickable
        : !contact.linkedin ? CONTACT_POINTS.linkedin : CONTACT_POINTS.codeProfile,
      title: neither ? "No LinkedIn or GitHub link" : !contact.linkedin ? "No LinkedIn link" : "No GitHub or portfolio link",
      evidence: examples.contact,
      why: "Recruiters use LinkedIn to confirm your details, and a GitHub or portfolio link lets them see your work.",
      fix: "Add the missing links to the header as clickable URLs.",
    }));
  } else if (facts.clickableLinks && facts.clickableLinks.total === 0) {
    issues.push(issue({
      id: "clickable-links", category: "contact", severity: "low", gain: CONTACT_POINTS.clickable,
      title: "Profile links aren't clickable",
      evidence: examples.contact,
      why: "A recruiter reading on screen has to copy and paste them.",
      fix: "Turn the URLs into hyperlinks before exporting the PDF.",
    }));
  }

  if (facts.personalDetails.length) {
    issues.push(issue({
      id: "personal-details", category: "writing", severity: "high", gain: PENALTIES.personalDetails,
      title: "Personal details take space your projects need",
      evidence: examples.personalDetails,
      why: "Recruiters don't need them to shortlist you, and they push your projects further down the page.",
      fix: "Delete them. Keep your name, city, phone, email and profile links.",
    }));
  }

  if (facts.genericObjective) {
    issues.push(issue({
      id: "generic-objective", category: "writing", severity: "medium", gain: PENALTIES.genericObjective,
      title: "The career objective could belong to anyone",
      evidence: examples.objective,
      why: "The top lines decide whether the rest gets read.",
      fix: "Replace it with two lines: target role, strongest skills and one proof point.",
    }));
  }

  if (facts.dateStyles.length > 1) {
    issues.push(issue({
      id: "date-formats", category: "writing", severity: "low", gain: PENALTIES.mixedDateFormats,
      title: "Dates use more than one format",
      evidence: facts.dateStyles.map((entry) => entry.example).join(" · "),
      why: "Mixed formats look careless and can confuse ATS date parsing.",
      fix: "Pick one style, such as “Jun 2025 – Aug 2025”, and use it everywhere.",
    }));
  }

  if (facts.bullets.firstPerson) {
    issues.push(issue({
      id: "first-person", category: "writing", severity: "low", gain: PENALTIES.firstPerson,
      title: "Bullets use “I” or “my”",
      evidence: examples.firstPerson,
      why: "Resume bullets conventionally drop the pronoun, so “I” reads as informal.",
      fix: "Start each bullet with the verb: “Built…”, “Led…”, “Cut…”.",
    }));
  }

  if (facts.nonTechnicalSkills.length) {
    issues.push(issue({
      id: "skills-list", category: "writing", severity: "low", gain: PENALTIES.nonTechnicalSkills,
      title: "Soft skills or office basics listed as skills",
      evidence: examples.nonTechnicalSkills,
      why: "Skills lists are scanned for tools and technologies, and “Team player” proves nothing on its own.",
      fix: "Keep tools and technologies under Skills, and show soft skills through a project or role.",
    }));
  }

  if (facts.declaration) {
    issues.push(issue({
      id: "declaration", category: "writing", severity: "low", gain: PENALTIES.declaration,
      title: "A “Declaration” section isn't needed",
      evidence: examples.declaration,
      why: "It uses space without telling a recruiter anything new.",
      fix: "Remove it.",
    }));
  }

  return issues;
};

/** Topics the checks already report: a model issue naming one is a duplicate in any category. */
export const CHECKED_TOPICS = /\b(?:date of birth|dob|father|mother|marital|religion|nationality|personal (?:details|information)|date formats?|first[- ]person|pronouns?|objective|declaration|soft[- ]skills?|office (?:basics|skills)|ms office|phone number|email address|spaced[- ]out|letter[- ]spacing|hidden (?:text|instructions?))\b/i;

/**
 * Profile-link topics count as duplicates only for contact issues: "no LinkedIn"
 * repeats the check, but "link your GitHub repos" is a genuine projects issue.
 */
export const CONTACT_TOPICS = /\b(?:linked ?in|github|portfolio|profile links?|professional profiles?|online presence|contact (?:details|information|links?))\b/i;
