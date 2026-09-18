/**
 * Where one interview report stands among the candidate's completed ones:
 * "Your best of nine · previous best 79". Pure, so it can be unit tested.
 */
import { numberWord } from "../dashboard/dashboardSummary.js";

/**
 * @param {number} score           this interview's overall score
 * @param {string} id              this interview's id
 * @param {Array}  interviews      the list GET /api/interview/all returns
 * @returns {string} one line, or "" when the list is unavailable
 */
export const standingLine = (score, id, interviews) => {
  if (!Array.isArray(interviews) || !Number.isFinite(score)) return "";

  const completed = interviews.filter((item) => item?.status === "completed");
  const others = completed
    .filter((item) => String(item._id) !== String(id))
    .map((item) => Number(item.overallScore))
    .filter(Number.isFinite);

  if (!others.length) return "Your first completed interview";

  const count = numberWord(others.length + 1);
  const bestOther = Math.max(...others);

  if (score > bestOther) return `Your best of ${count} · previous best ${bestOther}`;
  if (score === bestOther) return `Level with your best of ${count}`;
  return `Your best of ${count} is ${bestOther}`;
};

/** "Questions 4 to 6 scored 82, 79 and 90." for the collapsed tail of the list. */
export const hiddenScoresLine = (questions, from) => {
  const rest = (questions ?? []).slice(from);
  if (!rest.length) return "";

  const scores = rest.map((question) => Number(question?.feedback?.score) || 0);
  const list = scores.length === 1 ? `${scores[0]}` : `${scores.slice(0, -1).join(", ")} and ${scores.at(-1)}`;
  const range = rest.length === 1 ? `Question ${from + 1}` : `Questions ${from + 1} to ${from + rest.length}`;

  return `${range} scored ${list}.`;
};
