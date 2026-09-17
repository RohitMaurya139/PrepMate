import crypto from "node:crypto";

import redis, { cacheDel, cacheGet, cacheSet } from "../../../shared/redis/redis.js";
import graph from "../graph/graph.js";
import Interview from "../models/interview.model.js";
import {
  AppError,
  aiResultInvalid,
  asyncHandler,
  badRequest,
  conflict,
  isStoredShapeError,
  notFound,
  requireUserId,
} from "../../../shared/http/http.js";
import { withCoins } from "../../../shared/coins.js";
import { DEFAULT_QUESTION_COUNT, INTERVIEW_QUESTION_COUNTS } from "../../../shared/pricing.js";
import { clampText, hasResumeContent, sanitizeResume } from "../../../shared/prompt-input.js";
import { totalAnswered } from "../lib/stats.js";
import { DIFFICULTY_MODES } from "../prompts/questionPlan.js";

const INTERVIEW_TYPES = new Set(["hr", "technical"]);
const LIST_CACHE_TTL_SECONDS = 600;
const MAX_ROLE_CHARS = 120;
const MAX_COMPANY_CHARS = 60;

/** Room for a pasted code solution, but not for a megabyte of prompt. */
const MAX_ANSWER_CHARS = 12_000;

/** Long enough to cover a feedback call plus the final summary. */
const TURN_LOCK_SECONDS = 150;

const TREND_POINTS = 20;

/**
 * v2: the cached list carries `trend` and no longer includes answer text.
 * v3: `stats.totalQuestions` counts answered questions, not generated ones --
 * a new key so a deploy doesn't serve the old meaning for another ten minutes.
 */
const listCacheKey = (userId) => `interviews:v3:${userId}`;

/** Text the dashboard never shows. The full interview is still served by GET /:id. */
const LIST_PROJECTION = [
  "-questions.userAnswer",
  "-questions.feedback.feedback",
  "-questions.feedback.improvements",
  "-questions.feedback.idealAnswer",
].join(" ");

/** Validate and normalise everything a start request may carry, before any charge. */
const readStartOptions = (body = {}) => {
  const type = String(body.type ?? "").trim().toLowerCase();
  const role = clampText(body.role, MAX_ROLE_CHARS);

  // Was `!type && !role`, which only rejected a request missing *both*, so a
  // request with no role at all reached the model.
  if (!type || !role) {
    throw badRequest("Interview type and role are required");
  }

  if (!INTERVIEW_TYPES.has(type)) {
    throw badRequest(`Interview type must be one of: ${[...INTERVIEW_TYPES].join(", ")}`);
  }

  const difficulty = body.difficulty === undefined ? "mixed" : String(body.difficulty).toLowerCase();

  if (!DIFFICULTY_MODES.includes(difficulty)) {
    throw badRequest(`Difficulty must be one of: ${DIFFICULTY_MODES.join(", ")}`);
  }

  const questionCount =
    body.questionCount === undefined ? DEFAULT_QUESTION_COUNT : Number(body.questionCount);

  if (!INTERVIEW_QUESTION_COUNTS.includes(questionCount)) {
    throw badRequest(`Question count must be one of: ${INTERVIEW_QUESTION_COUNTS.join(", ")}`);
  }

  const useResume = Boolean(body.useResume);

  // Only the fields the prompts use, each capped: the browser sends the whole
  // stored resume and must not be able to inflate every model call.
  const resume = useResume ? sanitizeResume(body.resume) : null;

  if (useResume && !hasResumeContent(resume)) {
    throw badRequest("Resume personalisation was requested but no resume data was provided");
  }

  return {
    type,
    role,
    difficulty,
    questionCount,
    company: clampText(body.company, MAX_COMPANY_CHARS),
    useResume,
    resume,
  };
};

export const startInterview = asyncHandler(async (req, res) => {
  const userId = requireUserId(req);
  const options = readStartOptions(req.body);

  // A malformed request never reaches this point, so it never costs coins; a
  // failed generation refunds them.
  const { result: interview, interviewCoin } = await withCoins(
    { req, action: "interview-start", questionCount: options.questionCount },
    async () => {
      const result = await graph.invoke({
        action: "start",
        role: options.role,
        type: options.type,
        useResume: options.useResume,
        resume: options.resume,
        questionCount: options.questionCount,
        difficultyMode: options.difficulty,
        company: options.company,
      });

      if (!result.questions?.length) {
        throw new AppError("Failed to generate interview questions. Please try again.", 502, "INTERVIEW_EMPTY");
      }

      return Interview.create({
        userId,
        type: options.type,
        role: options.role,
        company: options.company,
        difficulty: options.difficulty,
        questionCount: options.questionCount,
        useResume: options.useResume,
        questions: result.questions,
        currentQuestion: 0,
        status: "in-progress",
      });
    }
  );

  await cacheDel(listCacheKey(userId));

  res.status(201).json({
    success: true,
    interviewId: interview._id,
    currentQuestion: 0,
    totalQuestions: interview.questions.length,
    question: interview.questions[0],
    interviewCoin,
  });
});

/**
 * Best-effort lock on one question's turn.
 *
 * A double click, or the countdown expiring while the submit button is
 * pressed, used to run the model twice for the same answer. If Redis is down we
 * carry on: the conditional update in submitAnswer still refuses a second write.
 */
const claimTurn = async (interviewId, index) => {
  const key = `interview-turn:${interviewId}:${index}`;
  const token = crypto.randomUUID();

  try {
    const claimed = (await redis.set(key, token, "EX", TURN_LOCK_SECONDS, "NX")) === "OK";

    return {
      claimed,
      release: async () => {
        if (!claimed) return;

        // Only remove our own lock: once it has expired, the key may belong to
        // a newer submission.
        try {
          if ((await redis.get(key)) === token) await redis.del(key);
        } catch {
          // It expires on its own.
        }
      },
    };
  } catch (error) {
    console.warn(`[interview] turn lock unavailable, continuing without it: ${error.message}`);
    return { claimed: true, release: async () => {} };
  }
};

export const submitAnswer = asyncHandler(async (req, res) => {
  const userId = requireUserId(req);
  const { interviewId, answer, questionIndex } = req.body ?? {};

  // Was `!interviewId && !answer`: a request with an id but no answer slipped
  // through and was scored as an empty response. A string only, so an object
  // cannot reach the query below as an operator.
  if (typeof interviewId !== "string" || !interviewId || typeof answer !== "string" || !answer.trim()) {
    throw badRequest("Interview id and a non-empty answer are required");
  }

  // The client names the question it is answering. The server's cursor alone
  // cannot tell a retry from the next answer, so a retry sent after a lost
  // response used to be saved as the answer to the following question.
  if (!Number.isInteger(questionIndex) || questionIndex < 0) {
    throw badRequest("questionIndex, the position of the question being answered, is required");
  }

  if (answer.length > MAX_ANSWER_CHARS) {
    throw badRequest(`Answers are limited to ${MAX_ANSWER_CHARS.toLocaleString("en-US")} characters.`);
  }

  const interview = await Interview.findOne({ _id: interviewId, userId }).lean();

  if (!interview) throw notFound("Interview not found");

  if (interview.status === "completed") {
    throw conflict("This interview is already completed");
  }

  if (questionIndex !== interview.currentQuestion) {
    throw conflict(
      questionIndex < interview.currentQuestion
        ? "That question has already been answered."
        : "That question is not open yet.",
      "QUESTION_MISMATCH"
    );
  }

  const index = interview.currentQuestion;
  const currentQuestion = interview.questions[index];

  if (!currentQuestion) {
    throw badRequest("This interview has no question at the current position");
  }

  const turn = await claimTurn(interview._id, index);

  if (!turn.claimed) {
    throw conflict("This answer is already being scored. Please wait a moment.", "ANSWER_IN_PROGRESS");
  }

  try {
    const isFinalQuestion = index + 1 >= interview.questions.length;

    const result = await graph.invoke({
      action: "feedback",
      question: currentQuestion.question,
      answer,
      difficulty: currentQuestion.difficulty,
      completed: isFinalQuestion,
      currentIndex: index,
      role: interview.role,
      type: interview.type,
      questions: interview.questions,
    });

    const update = {
      [`questions.${index}.userAnswer`]: answer,
      [`questions.${index}.feedback`]: result.feedback,
      currentQuestion: index + 1,
    };

    if (isFinalQuestion) {
      // summaryNode guarantees a well-formed report (falling back to a computed
      // one), so a hiccup in the summary cannot strand a finished interview.
      const report = result.report ?? {};

      Object.assign(update, {
        status: "completed",
        overallScore: report.overallScore ?? 0,
        summary: report.summary ?? "",
        strengths: report.strengths ?? [],
        weaknesses: report.weaknesses ?? [],
        recommendations: report.recommendations ?? [],
      });
    }

    // Conditional on the question cursor: even without the Redis lock, a
    // second submission for the same turn cannot overwrite the first.
    let saved;

    try {
      saved = await Interview.findOneAndUpdate(
        { _id: interview._id, userId, status: "in-progress", currentQuestion: index },
        { $set: update },
        { new: true, runValidators: true }
      );
    } catch (error) {
      // The answer was validated above, so feedback that will not save is the
      // model's malformed output, not a 400 for the candidate.
      if (isStoredShapeError(error)) {
        console.error(`[interview] feedback for ${interview._id} question ${index} could not be saved: ${error.message}`);
        throw aiResultInvalid();
      }

      throw error;
    }

    if (!saved) {
      throw conflict("This question has already been answered.", "QUESTION_MISMATCH");
    }

    await cacheDel(listCacheKey(userId));

    if (isFinalQuestion) {
      return res.status(200).json({
        success: true,
        completed: true,
        interview: saved,
        feedback: result.feedback,
      });
    }

    res.status(200).json({
      success: true,
      completed: false,
      currentQuestion: saved.currentQuestion,
      question: saved.questions[saved.currentQuestion],
      feedback: result.feedback,
    });
  } finally {
    await turn.release();
  }
});

export const getInterview = asyncHandler(async (req, res) => {
  const userId = requireUserId(req);

  const interview = await Interview.findOne({ _id: req.params.id, userId });

  if (!interview) throw notFound("Interview not found");

  res.status(200).json({ success: true, interview });
});

export const getAllInterviews = asyncHandler(async (req, res) => {
  const userId = requireUserId(req);

  const cached = await cacheGet(listCacheKey(userId));
  if (cached) return res.status(200).json(cached);

  const interviews = await Interview.find({ userId })
    .select(LIST_PROJECTION)
    .sort({ createdAt: -1 })
    .lean();

  const completed = interviews.filter((item) => item.status === "completed");

  // Answered, not generated: the dashboard labels this "Questions Solved".
  const totalQuestions = totalAnswered(interviews);

  const averageScore = completed.length
    ? Number(
        (completed.reduce((sum, item) => sum + (item.overallScore ?? 0), 0) / completed.length).toFixed(1)
      )
    : 0;

  const technicalInterviews = completed.filter((item) => item.type === "technical");
  const hrInterviews = completed.filter((item) => item.type === "hr");

  // Oldest first, for the score-over-time chart.
  const trend = completed
    .slice(0, TREND_POINTS)
    .reverse()
    .map((item) => ({
      id: item._id,
      date: item.updatedAt ?? item.createdAt,
      score: item.overallScore ?? 0,
      type: item.type,
      role: item.role,
    }));

  const payload = {
    success: true,
    interviews,
    stats: {
      totalInterviews: interviews.length,
      totalQuestions,
      completed: completed.length,
      averageScore,
    },
    technicalData: averageSkillScores(technicalInterviews),
    hrData: averageSkillScores(hrInterviews),
    technicalCount: technicalInterviews.length,
    hrCount: hrInterviews.length,
    trend,
  };

  await cacheSet(listCacheKey(userId), payload, LIST_CACHE_TTL_SECONDS);

  res.status(200).json(payload);
});

/** The eight axes the radar chart plots, in display order. */
const SKILLS = [
  ["Correctness", "correctness"],
  ["Clarity", "clarity"],
  ["Relevance", "relevance"],
  ["Detail", "detail"],
  ["Efficiency", "efficiency"],
  ["Communication", "communication"],
  ["Problem solving", "problemSolving"],
  ["Creativity", "creativity"],
];

/**
 * Average each skill across every answered question. Returns a zeroed shape for
 * an empty list so the chart always has all eight axes to draw.
 */
const averageSkillScores = (interviews) => {
  const answered = interviews.flatMap((interview) =>
    interview.questions.filter((question) => question?.feedback)
  );

  if (!answered.length) {
    return SKILLS.map(([skill]) => ({ skill, score: 0 }));
  }

  return SKILLS.map(([skill, field]) => {
    const total = answered.reduce((sum, question) => sum + (question.feedback?.[field] ?? 0), 0);

    return { skill, score: Math.round(total / answered.length) };
  });
};
