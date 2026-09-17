/**
 * The fresher marking scheme: 100 marks over seven categories.
 *
 * Code measures what can be counted (facts from checks.js); the model rates
 * only the three judgement categories, on an anchored 0-4 scale. The server
 * turns both into marks, so the model never writes the final number and a
 * provider switch can move a score by rating levels, not by whim.
 */

/** Bump when weights, anchors or prompts change: saved reports are reused only within a version. */
export const RUBRIC_VERSION = "2026-09-v2";

export const CATEGORIES = Object.freeze([
  { id: "ats", label: "ATS readability", max: 15 },
  { id: "contact", label: "Contact and links", max: 10 },
  { id: "impact", label: "Impact and evidence", max: 25 },
  { id: "projects", label: "Projects and internships", max: 20 },
  { id: "skills", label: "Skills for the target role", max: 15 },
  { id: "education", label: "Education and credentials", max: 5 },
  { id: "writing", label: "Writing and hygiene", max: 10 },
]);

export const CATEGORY_IDS = CATEGORIES.map((category) => category.id);

/** The categories the model rates, and the marks each 0-4 rating is scaled to. */
export const RATED_CATEGORIES = Object.freeze({ impact: 15, projects: 20, skills: 15 });

export const BANDS = Object.freeze([
  { min: 85, label: "Interview-ready" },
  { min: 70, label: "Good" },
  { min: 50, label: "Getting there" },
  { min: 0, label: "Needs work" },
]);

export const bandFor = (score) => (BANDS.find((band) => score >= band.min) ?? BANDS[BANDS.length - 1]).label;

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

const missingCoreSections = (facts) =>
  ["education", "skills"].filter((section) => !facts.sections.includes(section)).length +
  (facts.sections.includes("experience") || facts.sections.includes("projects") ? 0 : 1);

/** Marks lost to each deterministic finding. issues.js uses the same numbers as "gain". */
export const PENALTIES = Object.freeze({
  unreadableText: 6,
  twoPages: 3,
  longerThanTwoPages: 6,
  spacedHeadings: 4,
  missingSection: 2,
  hiddenInstructions: 5,
  personalDetails: 3,
  mixedDateFormats: 2,
  firstPerson: 2,
  nonTechnicalSkills: 1,
  genericObjective: 1,
  declaration: 1,
});

export const CONTACT_POINTS = Object.freeze({ email: 3, phone: 2, linkedin: 2, codeProfile: 2, clickable: 1 });

const atsMarks = (facts) => {
  let marks = 15;

  if (facts.unreadableText) marks -= PENALTIES.unreadableText;
  if (facts.pageCount === 2) marks -= PENALTIES.twoPages;
  if (facts.pageCount > 2) marks -= PENALTIES.longerThanTwoPages;
  if (facts.spacedHeadings.length) marks -= PENALTIES.spacedHeadings;
  marks -= missingCoreSections(facts) * PENALTIES.missingSection;
  if (facts.instructionLines.length) marks -= PENALTIES.hiddenInstructions;

  return clamp(marks, 0, 15);
};

const contactMarks = ({ contact, clickableLinks }) => {
  const hasProfile = Boolean(contact.linkedin || contact.github || contact.portfolio);

  let marks = 0;
  if (contact.email) marks += CONTACT_POINTS.email;
  if (contact.phone) marks += CONTACT_POINTS.phone;
  if (contact.linkedin) marks += CONTACT_POINTS.linkedin;
  if (contact.github || contact.portfolio) marks += CONTACT_POINTS.codeProfile;
  // Link annotations unknown (text-only input) counts as clickable rather than guessing.
  if (hasProfile && (clickableLinks === null || clickableLinks.total > 0)) marks += CONTACT_POINTS.clickable;

  return clamp(marks, 0, 10);
};

const educationMarks = (facts, profile) => {
  const education = profile?.education ?? [];

  let marks = 0;
  if (facts.sections.includes("education") || education.length) marks += 2;
  if (education.some((entry) => entry.degree)) marks += 1;
  if (education.some((entry) => entry.start || entry.end)) marks += 1;
  if (education.some((entry) => entry.score) || (profile?.certifications ?? []).length) marks += 1;

  return clamp(marks, 0, 5);
};

const writingMarks = (facts) => {
  let marks = 10;

  if (facts.personalDetails.length) marks -= PENALTIES.personalDetails;
  if (facts.dateStyles.length > 1) marks -= PENALTIES.mixedDateFormats;
  if (facts.bullets.firstPerson) marks -= PENALTIES.firstPerson;
  if (facts.nonTechnicalSkills.length) marks -= PENALTIES.nonTechnicalSkills;
  if (facts.genericObjective) marks -= PENALTIES.genericObjective;
  if (facts.declaration) marks -= PENALTIES.declaration;

  return clamp(marks, 0, 10);
};

/** Up to 10 marks for bullets that carry numbers and avoid duty phrasing. */
const impactCodeMarks = ({ bullets }) => {
  if (!bullets.total) return 0;

  const quantifiedShare = bullets.quantified / bullets.total;
  const weakShare = bullets.weak / bullets.total;

  return clamp(Math.round(quantifiedShare * 6 + (1 - weakShare) * 4), 0, 10);
};

const ratedMarks = (rating, weight) => Math.round((clamp(Number(rating) || 0, 0, 4) / 4) * weight);

/**
 * @param {{ facts: object, profile: object, ratings: { impact: {rating:number}, projects: {rating:number}, skills: {rating:number} } }} input
 * @returns {{ score: number, band: string, categories: Array<{id:string,label:string,max:number,marks:number}> }}
 */
export const computeMarks = ({ facts, profile, ratings }) => {
  const marksById = {
    ats: atsMarks(facts),
    contact: contactMarks(facts),
    impact: impactCodeMarks(facts) + ratedMarks(ratings?.impact?.rating, RATED_CATEGORIES.impact),
    projects: ratedMarks(ratings?.projects?.rating, RATED_CATEGORIES.projects),
    skills: ratedMarks(ratings?.skills?.rating, RATED_CATEGORIES.skills),
    education: educationMarks(facts, profile),
    writing: writingMarks(facts),
  };

  const categories = CATEGORIES.map((category) => ({
    ...category,
    marks: clamp(marksById[category.id], 0, category.max),
  }));

  const score = clamp(categories.reduce((total, category) => total + category.marks, 0), 0, 100);

  return { score, band: bandFor(score), categories };
};

const SEVERITY_RANK = { high: 0, medium: 1, low: 2 };

/**
 * Give every issue an estimated gain and order them fix-first.
 *
 * Deterministic issues arrive with an exact gain (the penalty they cause). A
 * judgement issue is assumed to recover at most half of its category's open
 * marks, shared with the other issues in that category, so the projection
 * stays conservative.
 */
export const rankIssues = ({ categories, issues }) => {
  const open = Object.fromEntries(categories.map((category) => [category.id, category.max - category.marks]));
  const judgementCounts = {};

  for (const issue of issues) {
    if (!Number.isFinite(issue.gain)) judgementCounts[issue.category] = (judgementCounts[issue.category] ?? 0) + 1;
  }

  return issues
    .map((issue) => {
      if (Number.isFinite(issue.gain)) return { ...issue, gain: clamp(issue.gain, 0, open[issue.category] ?? 0) };

      // Only the rated categories move with the model's judgement. A spelling note
      // under "writing" is worth fixing but changes no marks, so it claims none.
      if (!(issue.category in RATED_CATEGORIES)) return { ...issue, gain: 0 };

      const share = Math.max(2, judgementCounts[issue.category] ?? 1);
      return { ...issue, gain: clamp(Math.round((open[issue.category] ?? 0) / share), 0, open[issue.category] ?? 0) };
    })
    .sort((a, b) => SEVERITY_RANK[a.severity] - SEVERITY_RANK[b.severity] || b.gain - a.gain);
};

export const TOP_FIXES = 5;

export const projectScore = (score, rankedIssues, top = TOP_FIXES) =>
  clamp(score + rankedIssues.slice(0, top).reduce((total, issue) => total + issue.gain, 0), 0, 100);
