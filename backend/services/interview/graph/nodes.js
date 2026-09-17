import { feedbackAgent } from "../agents/feedback.agent.js";
import { interviewAgent } from "../agents/interview.agent.js";
import { summaryAgent } from "../agents/summary.agent.js";

export async function interviewNode(state) {
  const questions = await interviewAgent({
    role: state.role,
    type: state.type,
    useResume: state.useResume,
    resume: state.resume,
    questionCount: state.questionCount,
    difficulty: state.difficultyMode,
    company: state.company,
  });

  return { questions };
}

export async function feedbackNode(state) {
  const feedback = await feedbackAgent({
    question: state.question,
    answer: state.answer,
    difficulty: state.difficulty,
    // The reviewer used to score answers with no idea which role they were for.
    role: state.role,
    type: state.type,
  });

  return { feedback };
}

export async function summaryNode(state) {
  // Fold this turn's feedback into the transcript so the report reflects the
  // complete interview, including the answer that just triggered it.
  const questions = (state.questions ?? []).map((question, index) =>
    index === state.currentIndex
      ? { ...question, userAnswer: state.answer, feedback: state.feedback }
      : question
  );

  try {
    const report = await summaryAgent({
      role: state.role,
      type: state.type,
      questions,
    });

    return { report };
  } catch (error) {
    // The candidate has already finished every question by this point. Losing
    // their whole interview because the summary model hiccuped would be the
    // worst possible outcome, so fall back to a report computed from the
    // per-question feedback we already have.
    console.error(`[interview] summary agent failed, using computed fallback: ${error.message}`);

    return { report: fallbackReport(questions) };
  }
}

const fallbackReport = (questions) => {
  const scores = questions
    .map((question) => Number(question?.feedback?.score))
    .filter((score) => Number.isFinite(score));

  const overallScore = scores.length
    ? Math.round(scores.reduce((sum, score) => sum + score, 0) / scores.length)
    : 0;

  const improvements = questions
    .flatMap((question) => question?.feedback?.improvements ?? [])
    .filter(Boolean);

  return {
    overallScore,
    summary:
      "Your answers were scored individually, but the overall written summary could not be " +
      "generated this time. The per-question feedback below is complete.",
    strengths: [],
    weaknesses: [],
    // De-duplicate so the same suggestion does not repeat across questions.
    recommendations: [...new Set(improvements)].slice(0, 5),
  };
};
