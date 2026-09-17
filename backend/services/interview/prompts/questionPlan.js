/**
 * Which difficulty each interview question should have.
 *
 * Computed in code rather than left to the model, so the prompt can state an
 * exact order and the agent can enforce it on whatever the model returns.
 */

export const DIFFICULTY_MODES = ["mixed", "easy", "medium", "hard"];

/** "mixed" ramps easy -> medium -> hard in thirds; a fixed level repeats. */
export const buildQuestionPlan = ({ questionCount = 6, difficulty = "mixed" } = {}) => {
  if (!DIFFICULTY_MODES.includes(difficulty)) {
    throw new Error(`Unknown interview difficulty "${difficulty}"`);
  }

  const count = Math.max(1, Math.floor(Number(questionCount) || 1));

  if (difficulty !== "mixed") return Array(count).fill(difficulty);

  const easy = Math.floor(count / 3);
  const hard = Math.floor(count / 3);
  const medium = count - easy - hard;

  return [...Array(easy).fill("easy"), ...Array(medium).fill("medium"), ...Array(hard).fill("hard")];
};

/** About a third of a technical interview is coding, and always at least one question. */
export const codingQuestionCount = (questionCount) => Math.max(1, Math.floor(questionCount / 3));

export const describePlan = (plan) =>
  plan.map((difficulty, index) => `Q${index + 1} -> ${difficulty}`).join("\n");
