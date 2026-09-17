/**
 * Keeping AI output honest against a source text: no numbers the source
 * never mentions, and mostly the source's own words.
 *
 * Used when importing a structured profile from an uploaded resume, and when
 * rewriting bullets: a model asked to "improve" a line will happily add
 * "by 40%" to it, and a fresher's resume must not claim results that never happened.
 */

const NUMBER = /\d+(?:[.,]\d+)*/g;

/** Words too common to show that a line came from the source. */
const STOP_WORDS = new Set([
  "the", "and", "for", "with", "from", "that", "this", "into", "onto", "using", "used", "use", "over", "under",
  "was", "were", "are", "has", "have", "had", "its", "our", "their", "your", "you", "his", "her", "they", "them",
  "then", "than", "also", "via", "per", "each", "all", "any", "can", "will", "would", "should", "which", "who",
  "when", "where", "what", "how", "not", "but", "out", "off", "about", "more", "most", "such", "other", "only",
  "very", "just", "both", "while", "during", "after", "before", "within", "across", "through", "between", "including",
]);

/** "1,500" and "1500" are the same number; "35%" is 35. */
export const numbersIn = (text) =>
  new Set((String(text ?? "").match(NUMBER) ?? []).map((number) => number.replace(/,/g, "")));

export const hasNewNumbers = (candidate, source) => {
  const allowed = numbersIn(source);
  return [...numbersIn(candidate)].some((number) => !allowed.has(number));
};

/** Replace numbers the source doesn't contain with a placeholder the user must fill in. */
export const maskNewNumbers = (candidate, source, mask = "[X]") => {
  const allowed = numbersIn(source);
  return String(candidate ?? "").replace(NUMBER, (match) => (allowed.has(match.replace(/,/g, "")) ? match : mask));
};

/** Significant lower-case words; keeps "node.js", "c++" and "b.tech" whole. */
const wordsOf = (text) =>
  (String(text ?? "").toLowerCase().match(/[a-z0-9][a-z0-9+#.]*/g) ?? [])
    .map((word) => word.replace(/\.+$/, ""))
    .filter((word) => word.length > 2 && !STOP_WORDS.has(word));

/** The share of a candidate's significant words that also appear in the source (1 when it has none). */
export const tokenOverlap = (candidate, source) => {
  const words = wordsOf(candidate);

  if (!words.length) return 1;

  const known = new Set(wordsOf(source));

  return words.filter((word) => known.has(word)).length / words.length;
};

export const isGrounded = (candidate, source, { minOverlap = 0.6 } = {}) =>
  tokenOverlap(candidate, source) >= minOverlap && !hasNewNumbers(candidate, source);

const escapeRegExp = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** Whether `text` names `term` as a whole word: "Go" isn't in "Google", while "C++" and "Node.js" match. */
export const containsTerm = (text, term) => {
  const needle = typeof term === "string" ? term.trim().toLowerCase() : "";

  if (!needle) return false;

  return new RegExp(`(^|[^a-z0-9])${escapeRegExp(needle)}($|[^a-z0-9+#])`).test(String(text ?? "").toLowerCase());
};
