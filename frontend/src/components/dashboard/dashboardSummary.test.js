import { test } from "node:test";
import assert from "node:assert/strict";

import {
  bestResultNote,
  greetingFor,
  numberWord,
  resultFigures,
  summarySentence,
  trendRange,
} from "./dashboardSummary.js";

const done = (score, type, day) => ({
  status: "completed",
  overallScore: score,
  type,
  createdAt: `2026-0${day < 10 ? 5 : 6}-${String(day).padStart(2, "0")}T10:00:00Z`,
  updatedAt: `2026-0${day < 10 ? 5 : 6}-${String(day).padStart(2, "0")}T10:30:00Z`,
});

const SKILLS = (scores) =>
  ["Correctness", "Clarity", "Relevance", "Detail", "Efficiency", "Communication", "Problem solving", "Creativity"].map(
    (skill, index) => ({ skill, score: scores[index] })
  );

test("the greeting follows the hour", () => {
  assert.equal(greetingFor(new Date(2026, 8, 17, 8)), "Good morning");
  assert.equal(greetingFor(new Date(2026, 8, 17, 14)), "Good afternoon");
  assert.equal(greetingFor(new Date(2026, 8, 17, 21)), "Good evening");
});

test("small counts are words, larger ones stay digits", () => {
  assert.equal(numberWord(9), "nine");
  assert.equal(numberWord(12), "twelve");
  assert.equal(numberWord(40), "40");
});

test("best and first come from the full list in the order the interviews finished", () => {
  // Listed newest first, as the API returns them, with an unfinished one mixed in.
  const figures = resultFigures([
    done(84, "technical", 15),
    { status: "in-progress", overallScore: 0, type: "hr", createdAt: "2026-06-20T00:00:00Z" },
    done(58, "technical", 2),
    done(71, "hr", 19),
  ]);

  assert.equal(figures.count, 3);
  assert.equal(figures.first, 58);
  assert.equal(figures.best, 84);
  assert.equal(figures.latest, 71, "the most recently finished, not the highest");
  assert.equal(figures.latestType, "hr");
});

test("the best-result note says how far the best has come", () => {
  assert.equal(bestResultNote({ count: 6, best: 84, first: 58 }), "Up 26 since your first");
  assert.equal(bestResultNote({ count: 2, best: 70, first: 70 }), "Level with your first");
  assert.equal(bestResultNote({ count: 1, best: 70, first: 70 }), "Your only completed interview");
  assert.equal(bestResultNote({ count: 0, best: null, first: null }), "Finish an interview to set one");
});

test("the summary names the last score and the two weakest skills of that interview's type", () => {
  const sentence = summarySentence({
    interviews: [done(84, "technical", 15)],
    technicalData: SKILLS([82, 76, 88, 71, 69, 80, 85, 64]),
    hrData: SKILLS([10, 10, 10, 10, 10, 10, 10, 10]),
  });

  assert.equal(
    sentence,
    "Your last interview scored 84. Two of the eight skills still sit below 70 — creativity and efficiency."
  );
});

test("the summary reads the HR radar after an HR interview", () => {
  const sentence = summarySentence({
    interviews: [done(71, "hr", 19)],
    technicalData: SKILLS([10, 10, 10, 10, 10, 10, 10, 10]),
    hrData: SKILLS([90, 90, 90, 90, 90, 90, 90, 65]),
  });

  assert.equal(sentence, "Your last interview scored 71. One skill still sits below 70 — creativity.");
});

test("three or more weak skills name only the weakest two", () => {
  const sentence = summarySentence({
    interviews: [done(50, "technical", 3)],
    technicalData: SKILLS([60, 50, 90, 40, 90, 90, 90, 90]),
  });

  assert.match(sentence, /Three of the eight skills still sit below 70 — the weakest are detail and clarity\.$/);
});

test("nothing to summarise before an interview is finished", () => {
  assert.equal(summarySentence({ interviews: [] }), "");
  assert.equal(
    summarySentence({ interviews: [done(90, "technical", 3)], technicalData: SKILLS([90, 90, 90, 90, 90, 90, 90, 90]) }),
    "Your last interview scored 90. Every skill sits at 70 or above."
  );
});

test("the trend range names the count and the months it spans", () => {
  assert.equal(
    trendRange([
      { date: "2026-05-02T00:00:00Z" },
      { date: "2026-09-15T00:00:00Z" },
      { date: "2026-06-19T00:00:00Z" },
    ]),
    "Three completed interviews · May to September"
  );
  assert.equal(trendRange([{ date: "2026-09-01T00:00:00Z" }, { date: "2026-09-15T00:00:00Z" }]), "Two completed interviews · September");
  assert.equal(trendRange([]), "");
});
