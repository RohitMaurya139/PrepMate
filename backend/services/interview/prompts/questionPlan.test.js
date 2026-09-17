import { test } from "node:test";
import assert from "node:assert/strict";

import { DIFFICULTY_MODES, buildQuestionPlan, codingQuestionCount, describePlan } from "./questionPlan.js";

test("a mixed interview ramps from easy to hard", () => {
  assert.deepEqual(buildQuestionPlan({ questionCount: 3, difficulty: "mixed" }), ["easy", "medium", "hard"]);
  assert.deepEqual(buildQuestionPlan({ questionCount: 6, difficulty: "mixed" }), [
    "easy",
    "easy",
    "medium",
    "medium",
    "hard",
    "hard",
  ]);
});

test("ten mixed questions split 3 easy, 4 medium, 3 hard in order", () => {
  const plan = buildQuestionPlan({ questionCount: 10, difficulty: "mixed" });

  assert.deepEqual(plan, [
    "easy",
    "easy",
    "easy",
    "medium",
    "medium",
    "medium",
    "medium",
    "hard",
    "hard",
    "hard",
  ]);
});

test("a fixed difficulty applies to every question", () => {
  assert.deepEqual(buildQuestionPlan({ questionCount: 3, difficulty: "hard" }), ["hard", "hard", "hard"]);
});

test("defaults to six mixed questions", () => {
  assert.equal(buildQuestionPlan().length, 6);
  assert.equal(buildQuestionPlan()[0], "easy");
});

test("an unknown difficulty mode is refused", () => {
  assert.throws(() => buildQuestionPlan({ difficulty: "impossible" }), /difficulty/i);
  assert.deepEqual(DIFFICULTY_MODES, ["mixed", "easy", "medium", "hard"]);
});

test("about a third of a technical interview is coding, at least one question", () => {
  assert.equal(codingQuestionCount(3), 1);
  assert.equal(codingQuestionCount(6), 2);
  assert.equal(codingQuestionCount(10), 3);
});

test("describePlan renders one line per question for the prompt", () => {
  assert.equal(describePlan(["easy", "hard"]), "Q1 -> easy\nQ2 -> hard");
});
