import { test } from "node:test";
import assert from "node:assert/strict";

import summaryPrompt, { toTranscript } from "./summaryPrompt.js";

const answered = (overrides = {}) => ({
  question: "Explain the event loop.",
  difficulty: "medium",
  userAnswer: "It processes the callback queue…",
  feedback: {
    score: 72,
    feedback: "Solid grasp of the queue, vague on microtasks.",
    improvements: ["Cover microtasks", "Give an example", "Mention starvation", "Be concise"],
    idealAnswer: "A strong answer would walk through phases…",
  },
  ...overrides,
});

test("the transcript keeps what the report is written from", () => {
  const [entry] = toTranscript([answered()]);

  assert.equal(entry.number, 1);
  assert.equal(entry.question, "Explain the event loop.");
  assert.equal(entry.difficulty, "medium");
  assert.equal(entry.score, 72);
  assert.equal(entry.feedback, "Solid grasp of the queue, vague on microtasks.");
  assert.equal(entry.answered, true);
  assert.deepEqual(entry.improvements, ["Cover microtasks", "Give an example", "Mention starvation"]);
});

test("the model answer never goes into the summary call", () => {
  // It is this system's own answer, not the candidate's, so it cannot inform
  // the report -- and it is up to 2,000 characters per question.
  const [entry] = toTranscript([answered()]);

  assert.equal(entry.idealAnswer, undefined);
  assert.ok(!JSON.stringify(entry).includes("A strong answer would"));
});

test("a long answer is excerpted instead of pasted in whole", () => {
  const huge = "x".repeat(12_000);
  const [entry] = toTranscript([answered({ userAnswer: huge })]);

  assert.ok(entry.answer.length < 700, `answer was ${entry.answer.length} characters`);
  assert.ok(entry.answer.endsWith("…"));
});

test("a ten-question interview of maximum-length answers stays a sane prompt", () => {
  // The whole point of the change: this used to be JSON.stringify(questions),
  // which put well over 100,000 characters into one request on the final answer.
  const questions = Array.from({ length: 10 }, () =>
    answered({
      userAnswer: "x".repeat(12_000),
      question: "y".repeat(2_000),
      feedback: { ...answered().feedback, feedback: "z".repeat(4_000) },
    })
  );

  const prompt = summaryPrompt({ role: "Backend developer", type: "technical", questions });

  assert.ok(prompt.length < 25_000, `prompt was ${prompt.length} characters`);
  assert.ok(!prompt.includes("x".repeat(700)), "no answer survives at full length");
});

test("an unanswered question is marked, not silently scored", () => {
  const [entry] = toTranscript([{ question: "Never reached.", feedback: { score: 0 } }]);

  assert.equal(entry.answered, false);
  assert.equal(entry.answer, "");
  assert.equal(entry.score, 0);
});

test("malformed feedback cannot throw on the final question", () => {
  // summaryNode has a fallback, but reaching it costs the candidate the real
  // report -- so the transcript tolerates whatever is stored.
  assert.deepEqual(toTranscript([]), []);
  assert.deepEqual(toTranscript(undefined), []);

  const [entry] = toTranscript([{ question: null, feedback: { score: "n/a", improvements: "nope" } }]);

  assert.equal(entry.question, "");
  assert.equal(entry.score, 0);
  assert.deepEqual(entry.improvements, []);
});
