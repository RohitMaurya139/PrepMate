import { lintResume } from "../model/lint.js";
import { isResumeEmpty } from "../model/schema.js";
import { refLabel } from "./sectionMeta.js";

/**
 * The words beside the live preview: how full the page is, and the writing
 * checks that are still open. Pure, so they are tested without a browser.
 */

/**
 * "One page, 94% full." from the measured sheet. The same arithmetic as
 * estimatePages: only the height between the margins holds content.
 */
export const fitReadout = (sheetHeight, pages, metrics) => {
  if (!sheetHeight) return "";
  if (pages > 1) return `Prints on ${pages} pages.`;

  const content = Math.max(0, sheetHeight - 2 * metrics.marginPx);
  const percent = Math.min(100, Math.round((content / metrics.usablePx) * 100));

  return `One page, ${percent}% full.`;
};

const CHECK_NAMES = {
  placeholder: "[X] placeholder left",
  "weak-opener": "Weak opener",
  "first-person": "First person",
  "too-long": "Long bullet",
};

/** The checks that pass, said once as a line, in the order they matter. */
const PASS_WORDS = [
  ["first-person", "No first person"],
  ["placeholder", "no placeholders left"],
  ["weak-opener", "no weak openers"],
];

/**
 * Open writing checks, each with the ref of the text it is about, plus one
 * line naming what passes. The "add a number" nudge is left to the bullet
 * itself: it is advice, not a fault, and on every bullet it would drown the list.
 */
export const writingChecks = (resume) => {
  const findings = lintResume(resume);
  const open = findings
    .filter((finding) => finding.severity !== "info" && CHECK_NAMES[finding.code])
    .map((finding) => ({
      code: finding.code,
      ref: finding.ref,
      text: [CHECK_NAMES[finding.code], refLabel(resume, finding.ref)].filter(Boolean).join(" in "),
    }));

  const failing = new Set(open.map((check) => check.code));
  const passing = PASS_WORDS.filter(([code]) => !failing.has(code)).map(([, words]) => words);

  // Nothing written yet means nothing checked: no pass line for an empty resume.
  const pass = !isResumeEmpty(resume) && passing.length ? passing.join(", ").replace(/^./, (first) => first.toUpperCase()) : "";

  return { open, pass };
};
