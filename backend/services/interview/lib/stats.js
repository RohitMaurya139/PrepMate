/**
 * Dashboard arithmetic, kept out of the controller so it can be unit tested.
 */

/**
 * How many questions of one interview the candidate actually answered.
 *
 * `currentQuestion` is the cursor submitAnswer advances, so it is the answered
 * count by definition, and it survives the list projection (which drops the
 * answer text). The dashboard used to sum `questions.length` and label it
 * "Questions Solved / Answered", so abandoning a ten-question interview after
 * one answer still counted ten.
 *
 * Every question carries a `feedback` subdocument by default, so its presence
 * says nothing about whether the question was answered -- do not count on it.
 */
export const answeredCount = (interview) => {
  const asked = Array.isArray(interview?.questions) ? interview.questions.length : 0;
  const cursor = Number(interview?.currentQuestion);

  if (!Number.isFinite(cursor) || cursor < 0) return 0;

  return Math.min(Math.floor(cursor), asked);
};

/** Answered questions across every interview, finished or not. */
export const totalAnswered = (interviews) =>
  (interviews ?? []).reduce((sum, interview) => sum + answeredCount(interview), 0);
