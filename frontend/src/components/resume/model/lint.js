/**
 * Writing checks for resume text, run in the browser as the user types: free
 * and instant. The paid review (POST /api/resume/builder-score) repeats a few
 * of them server-side and adds a model's judgement.
 */

/** Openers that describe a duty rather than what was done. */
const WEAK_OPENERS = [
  "worked on",
  "worked with",
  "responsible for",
  "helped",
  "involved in",
  "assisted",
  "participated in",
  "tasked with",
  "duties included",
];

const BULLET_GLYPH = /^\s*[•●◦▪▫‣⁃∙·*–—-]+\s*/;

/** "I" and "my", but not "I/O", "iOS" or the "me" in "Acme". Kept in step with the resume service's checks. */
const FIRST_PERSON = /(?<![\w/])I(?![\w/])|\b[Mm](?:e|y|ine|yself)\b/;

const PLACEHOLDER = /\[X\]/i;
const PLACEHOLDERS = /\[X\]/gi;
const DIGIT = /\d/;

export const LONG_BULLET_CHARS = 200;

const MESSAGES = {
  placeholder: "Replace [X] with the real number, or remove it.",
  "weak-opener": "Start with what you did, like “Built”, “Led” or “Reduced”, rather than a duty.",
  "first-person": "Leave out “I” and “my”, and start with an action verb.",
  "too-long": `Over ${LONG_BULLET_CHARS} characters. One or two lines reads best.`,
  "no-number": "If you have a number, add it: users, requests, time saved or team size.",
};

const finding = (code, severity) => ({ code, severity, message: MESSAGES[code] });

/** Findings for one bullet, most serious first. Severity is "error", "warning" or "info". */
export const lintBullet = (text) => {
  const line = typeof text === "string" ? text.replace(BULLET_GLYPH, "").trim() : "";

  if (!line) return [];

  const lower = line.toLowerCase();
  const findings = [];
  const hasPlaceholder = PLACEHOLDER.test(line);

  if (hasPlaceholder) findings.push(finding("placeholder", "error"));
  if (WEAK_OPENERS.some((opener) => lower === opener || lower.startsWith(`${opener} `))) findings.push(finding("weak-opener", "warning"));
  if (FIRST_PERSON.test(line)) findings.push(finding("first-person", "warning"));
  if (line.length > LONG_BULLET_CHARS) findings.push(finding("too-long", "warning"));

  // A placeholder already says a number belongs there.
  if (!hasPlaceholder && !DIGIT.test(line)) findings.push(finding("no-number", "info"));

  return findings;
};

/** Checks for prose that isn't a bullet (the summary, achievements, custom items). */
const lintProse = (text) => {
  const line = typeof text === "string" ? text.trim() : "";

  if (!line) return [];

  const findings = [];

  if (PLACEHOLDER.test(line)) findings.push(finding("placeholder", "error"));
  if (FIRST_PERSON.test(line)) findings.push(finding("first-person", "warning"));

  return findings;
};

/** Findings across the resume, each with the ref of the text it is about. */
export const lintResume = (resume) => {
  const findings = [];
  const collect = (ref, list) => list.forEach((item) => findings.push({ ...item, ref }));

  collect({ section: "summary" }, lintProse(resume.summary));

  for (const section of ["experience", "projects", "positions"]) {
    for (const entry of resume[section]) {
      for (const bullet of entry.bullets) {
        collect({ section, entryId: entry.id, bulletId: bullet.id }, lintBullet(bullet.text));
      }
    }
  }

  for (const achievement of resume.achievements) {
    collect({ section: "achievements", entryId: achievement.id }, lintProse(achievement.text));
  }

  for (const section of resume.customSections) {
    for (const item of section.items) {
      collect({ section: "customSections", entryId: section.id, bulletId: item.id }, lintProse(item.text));
    }
  }

  return findings;
};

/** How many [X] placeholders are left anywhere, so Download can warn before they print. */
export const placeholderCount = (resume) =>
  [
    resume.summary,
    resume.coursework,
    ...["experience", "projects", "positions"].flatMap((section) => resume[section].flatMap((entry) => entry.bullets.map((bullet) => bullet.text))),
    ...resume.achievements.map((achievement) => achievement.text),
    ...resume.customSections.flatMap((section) => section.items.map((item) => item.text)),
  ].reduce((total, text) => total + (typeof text === "string" ? (text.match(PLACEHOLDERS)?.length ?? 0) : 0), 0);
