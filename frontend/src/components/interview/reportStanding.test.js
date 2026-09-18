import { test } from "node:test";
import assert from "node:assert/strict";

import { hiddenScoresLine, standingLine } from "./reportStanding.js";

const done = (id, overallScore) => ({ _id: id, status: "completed", overallScore });

test("a new best names the previous one", () => {
  const list = [done("a", 58), done("b", 79), done("c", 84), { _id: "d", status: "in-progress", overallScore: 0 }];
  assert.equal(standingLine(84, "c", list), "Your best of three · previous best 79");
});

test("a report below the best says what the best is", () => {
  assert.equal(standingLine(71, "b", [done("a", 84), done("b", 71)]), "Your best of two is 84");
});

test("a tie, the first completed interview, and a missing list", () => {
  assert.equal(standingLine(70, "b", [done("a", 70), done("b", 70)]), "Level with your best of two");
  assert.equal(standingLine(70, "a", [done("a", 70)]), "Your first completed interview");
  assert.equal(standingLine(70, "a", null), "", "the line is left out when the list failed to load");
});

test("the collapsed tail names its questions and their scores", () => {
  const questions = [80, 75, 70, 82, 79, 90].map((score) => ({ feedback: { score } }));
  assert.equal(hiddenScoresLine(questions, 3), "Questions 4 to 6 scored 82, 79 and 90.");
  assert.equal(hiddenScoresLine(questions.slice(0, 4), 3), "Question 4 scored 82.");
  assert.equal(hiddenScoresLine(questions.slice(0, 3), 3), "");
});
