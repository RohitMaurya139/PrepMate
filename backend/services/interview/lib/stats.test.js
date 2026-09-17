import { test } from "node:test";
import assert from "node:assert/strict";

import { answeredCount, totalAnswered } from "./stats.js";

const interview = (asked, currentQuestion) => ({
  questions: Array.from({ length: asked }, () => ({ question: "q", feedback: { score: 0 } })),
  currentQuestion,
});

test("an abandoned interview counts only the questions that were answered", () => {
  // The bug this replaces: ten questions generated, one answered, ten counted.
  assert.equal(answeredCount(interview(10, 1)), 1);
  assert.equal(answeredCount(interview(10, 0)), 0);
  assert.equal(answeredCount(interview(6, 6)), 6, "a finished interview counts every question");
});

test("a default feedback subdocument is not evidence that a question was answered", () => {
  // Every question carries `feedback` by default, so counting on it would put
  // the count straight back where it was.
  const untouched = interview(3, 0);

  assert.ok(untouched.questions.every((question) => question.feedback));
  assert.equal(answeredCount(untouched), 0);
});

test("a cursor that outruns the questions, or is missing, cannot inflate the count", () => {
  assert.equal(answeredCount(interview(3, 99)), 3);
  assert.equal(answeredCount(interview(3, -1)), 0);
  assert.equal(answeredCount(interview(3, undefined)), 0);
  assert.equal(answeredCount(interview(3, 1.7)), 1);
  assert.equal(answeredCount({}), 0);
  assert.equal(answeredCount(null), 0);
});

test("the dashboard total adds up the answered questions of every interview", () => {
  assert.equal(totalAnswered([interview(10, 1), interview(6, 6), interview(3, 0)]), 7);
  assert.equal(totalAnswered([]), 0);
  assert.equal(totalAnswered(undefined), 0);
});
