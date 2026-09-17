import summaryPrompt from "../prompts/summaryPrompt.js";
import { invokeJsonAgent } from "./jsonAgent.js";

export const summaryAgent = async (data) =>
  invokeJsonAgent(summaryPrompt(data), {
    agent: "summary writer",
    // Runs right after the final answer's feedback call, so it gets a shorter
    // deadline; summaryNode falls back to a computed report if it expires.
    deadlineMs: 45_000,
    parse: toReport,
  });

/**
 * The controller writes these straight onto the interview document, so every
 * field has to exist and have the right type -- a missing overallScore used to
 * throw after the answer had already been recorded, losing the result. A reply
 * without a written summary is treated as unusable.
 */
const toReport = (parsed) => {
  const summary = typeof parsed?.summary === "string" ? parsed.summary.trim() : "";

  if (!summary) throw new Error("the reply had no written summary");

  return {
    overallScore: clampScore(parsed?.overallScore),
    summary,
    strengths: toStringArray(parsed?.strengths),
    weaknesses: toStringArray(parsed?.weaknesses),
    recommendations: toStringArray(parsed?.recommendations),
  };
};

const toStringArray = (value) =>
  Array.isArray(value) ? value.filter((item) => typeof item === "string" && item.trim()) : [];

const clampScore = (value) => {
  const score = Number(value);
  if (!Number.isFinite(score)) return 0;
  return Math.min(100, Math.max(0, Math.round(score)));
};
