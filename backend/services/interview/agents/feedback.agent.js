import feedbackPrompt from "../prompts/feedbackPrompt.js";
import { clampText } from "../../../shared/prompt-input.js";
import { invokeJsonAgent } from "./jsonAgent.js";

/** The prompt asks for ~150 words; this only guards against a runaway reply. */
const MAX_IDEAL_ANSWER_CHARS = 2_000;

const SCORE_FIELDS = [
  "score",
  "correctness",
  "clarity",
  "relevance",
  "detail",
  "efficiency",
  "communication",
  "problemSolving",
  "creativity",
];

export const feedbackAgent = async (data) =>
  invokeJsonAgent(feedbackPrompt(data), {
    agent: "feedback reviewer",
    // Leaves room for the summary call on the last question inside the
    // gateway's 120s LLM timeout.
    deadlineMs: 60_000,
    parse: toFeedback,
  });

/**
 * Normalise so the dashboard averages and the report never meet a NaN, a
 * string score, or a missing field. A reply with neither a score nor any
 * feedback is not a review at all, so the next model gets a chance.
 */
const toFeedback = (parsed) => {
  const text = typeof parsed?.feedback === "string" ? parsed.feedback.trim() : "";
  const hasScore = parsed?.score !== undefined && parsed?.score !== null && Number.isFinite(Number(parsed.score));

  if (!text && !hasScore) throw new Error("the reply had neither a score nor feedback");

  const feedback = {
    feedback: text,
    improvements: Array.isArray(parsed?.improvements)
      ? parsed.improvements.filter((item) => typeof item === "string").slice(0, 5)
      : [],
    idealAnswer: clampText(parsed?.idealAnswer, MAX_IDEAL_ANSWER_CHARS),
  };

  for (const field of SCORE_FIELDS) {
    feedback[field] = clampScore(parsed?.[field]);
  }

  return feedback;
};

const clampScore = (value) => {
  const score = Number(value);
  if (!Number.isFinite(score)) return 0;
  return Math.min(100, Math.max(0, Math.round(score)));
};
