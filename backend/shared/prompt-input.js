/**
 * Bound what the browser can push into a prompt.
 *
 * The frontend sends the stored resume along with interview and roadmap
 * requests. Forwarding that object verbatim let any client pour megabytes of
 * text (and arbitrary instructions) into every model call. Only the fields the
 * prompts use survive, each capped, so token cost stays predictable.
 */

export const LIMITS = Object.freeze({
  summary: 1_500,
  suggestedRole: 120,
  listItems: 20,
  listItem: 300,
});

const LIST_FIELDS = [
  "skills",
  "projects",
  "experience",
  "education",
  "strengths",
  "weaknesses",
  "missingSkills",
  "recommendations",
];

export const clampText = (value, max) => (typeof value === "string" ? value.trim().slice(0, max) : "");

const toItemText = (item) => {
  if (typeof item === "string") return item;
  if (typeof item === "number") return String(item);
  if (item && typeof item === "object") return JSON.stringify(item);
  return "";
};

const clampList = (value) =>
  Array.isArray(value)
    ? value
        .map((item) => clampText(toItemText(item), LIMITS.listItem))
        .filter(Boolean)
        .slice(0, LIMITS.listItems)
    : [];

export const sanitizeResume = (resume) => {
  if (!resume || typeof resume !== "object" || Array.isArray(resume)) return null;

  const score = Number(resume.score);

  return {
    summary: clampText(resume.summary, LIMITS.summary),
    suggestedRole: clampText(resume.suggestedRole, LIMITS.suggestedRole),
    score: Number.isFinite(score) ? Math.min(100, Math.max(0, Math.round(score))) : null,
    ...Object.fromEntries(LIST_FIELDS.map((field) => [field, clampList(resume[field])])),
  };
};

/** Enough to personalise with: a summary or at least one skill. */
export const hasResumeContent = (resume) => Boolean(resume && (resume.summary || resume.skills?.length));
