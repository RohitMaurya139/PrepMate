import hrInterviewPrompt from "../prompts/hrInterviewPrompt.js";
import technicalInterviewPrompt from "../prompts/technicalInterviewPrompt.js";
import { buildQuestionPlan } from "../prompts/questionPlan.js";
import { invokeJsonAgent } from "./jsonAgent.js";

const DIFFICULTIES = new Set(["easy", "medium", "hard"]);

/** Matches the interview model's timer bounds; keeps a stray value sane. */
const MIN_TIMER = 30;
const MAX_TIMER = 1800;

export const interviewAgent = async (data) => {
  const questionCount = data.questionCount ?? 6;
  const difficulty = data.difficulty ?? "mixed";
  const plan = buildQuestionPlan({ questionCount, difficulty });

  const promptData = { ...data, questionCount, plan };

  const prompt =
    data.type?.toLowerCase() === "hr"
      ? hrInterviewPrompt(promptData)
      : technicalInterviewPrompt(promptData);

  return invokeJsonAgent(prompt, {
    agent: "question generator",
    deadlineMs: 90_000,
    parse: (parsed) => toQuestions(parsed, { plan, difficulty }),
  });
};

/**
 * Normalise before the data reaches mongoose: the schema enums would otherwise
 * reject a stray difficulty and fail the whole request.
 *
 * A fixed difficulty is enforced whatever the model says; a mixed interview
 * keeps the model's valid choice and falls back to the plan. A reply short of
 * the requested length is unusable -- the interview is priced by length -- so
 * the next model in the chain gets a chance.
 */
const toQuestions = (parsed, { plan, difficulty }) => {
  // The model is asked for a bare array but sometimes wraps it in an object.
  const items = Array.isArray(parsed) ? parsed : parsed?.questions;

  const questions = (Array.isArray(items) ? items : [])
    .filter((item) => typeof item?.question === "string" && item.question.trim())
    .slice(0, plan.length)
    .map((item, index) => {
      const suggested = String(item.difficulty).toLowerCase();

      return {
        question: item.question.trim(),
        difficulty:
          difficulty !== "mixed" ? difficulty : DIFFICULTIES.has(suggested) ? suggested : plan[index],
        timer: clampTimer(item.timer),
      };
    });

  if (questions.length < plan.length) {
    throw new Error(`only ${questions.length} usable questions in the reply (need ${plan.length})`);
  }

  return questions;
};

const clampTimer = (value) => {
  const timer = Number(value);
  if (!Number.isFinite(timer)) return 60;
  return Math.min(MAX_TIMER, Math.max(MIN_TIMER, Math.round(timer)));
};
