/**
 * Text shared by the printed sheet and the Word export, so both say exactly
 * the same thing.
 */

export const clean = (value) => (typeof value === "string" ? value.trim() : "");

/** Join the non-blank parts: `joined([degree, field], " in ")`. */
export const joined = (values, separator) => values.map(clean).filter(Boolean).join(separator);

/** "CGPA: 8.4/10" or "Percentage: 91%", tolerating a "/10" or "%" typed into the score. */
export const scoreText = ({ scoreType, score }) => {
  const value = clean(score).replace(/\s*\/\s*10$/, "").replace(/\s*%$/, "");

  if (!value) return "";
  if (scoreType === "cgpa") return `CGPA: ${value}/10`;
  if (scoreType === "percentage") return `Percentage: ${value}%`;

  return clean(score);
};
