/**
 * The rewrites the writing assistant offers, checked before the user sees them.
 *
 * A model asked to improve a line will happily add "by 40%". A rewrite may keep
 * the numbers the user wrote but never invent one: "improve" and "shorten" drop
 * options that do, and "impact" turns an invented number into [X] for the user
 * to replace with the real figure, or delete.
 */

import { clampText } from "../../../shared/prompt-input.js";
import { hasNewNumbers, maskNewNumbers } from "./grounding.js";

export const BULLET_MODES = Object.freeze(["improve", "shorten", "impact"]);

const MAX_OPTIONS = 3;
const BULLET_CHARS = 400;
const SECTION_CHARS = 2_000;
const TIP_CHARS = 200;

const BULLET_GLYPH = /^\s*[•●◦▪▫‣⁃∙·*–—-]+\s*/;

const noUsableOption = () => new Error("the reply had no usable rewrite");

const rawOptions = (parsed) =>
  Array.isArray(parsed?.options) ? parsed.options.filter((option) => typeof option === "string") : [];

/** Up to three options, without blanks, repeats (ignoring case) or the text being rewritten. */
const distinct = (options, original = "") => {
  const seen = new Set([original.trim().toLowerCase()]);
  const result = [];

  for (const option of options) {
    const key = option.toLowerCase();

    if (!option || seen.has(key)) continue;

    seen.add(key);
    result.push(option);

    if (result.length === MAX_OPTIONS) break;
  }

  return result;
};

/**
 * Rewrites of one bullet in the given mode. Throws when none is usable, so the
 * model router gives the next model a turn.
 */
export const bulletOptions = (parsed, { original, mode }) => {
  const source = String(original ?? "").replace(/\s+/g, " ").trim();

  let options = rawOptions(parsed).map((option) =>
    option.replace(/\s+/g, " ").trim().replace(BULLET_GLYPH, "").slice(0, BULLET_CHARS).trim()
  );

  options =
    mode === "impact"
      ? options.map((option) => maskNewNumbers(option, source))
      : options.filter((option) => !hasNewNumbers(option, source));

  if (mode === "shorten") options = options.filter((option) => option.length < source.length);

  const usable = distinct(options, source);

  if (!usable.length) throw noUsableOption();

  return usable;
};

/**
 * Rewrites of a whole section (a summary, or an entry's bullets as lines).
 * `source` is everything the rewrite may draw on: the text and its context.
 * A reply with a single `improved` text is accepted as one option.
 */
export const sectionOptions = (parsed, { source }) => {
  const candidates = rawOptions(parsed).length
    ? rawOptions(parsed)
    : typeof parsed?.improved === "string"
      ? [parsed.improved]
      : [];

  const usable = distinct(
    candidates.map((option) => clampText(option, SECTION_CHARS)).filter((option) => !hasNewNumbers(option, source))
  );

  if (!usable.length) throw noUsableOption();

  return usable;
};

export const tipsFrom = (parsed) =>
  (Array.isArray(parsed?.tips) ? parsed.tips : [])
    .map((tip) => clampText(tip, TIP_CHARS))
    .filter(Boolean)
    .slice(0, MAX_OPTIONS);
