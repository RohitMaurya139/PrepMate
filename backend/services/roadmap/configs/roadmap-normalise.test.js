import { test } from "node:test";
import assert from "node:assert/strict";

import {
  MAX_MODULES,
  deriveLevel,
  formatTotalDuration,
  formatWeeks,
  normaliseRoadmap,
  parseWeeks,
} from "./roadmap-normalise.js";

const state = { role: "Backend Developer", targetPackage: "20 LPA", useResume: false };

test("the overall duration is the sum of the module weeks, not the model's own figure", () => {
  const roadmap = normaliseRoadmap(
    {
      duration: "12 months",
      modules: [
        { title: "APIs", weeks: 4 },
        { title: "SQL", weeks: "3 weeks" },
        { title: "Caching", duration: "2-3 weeks" },
      ],
    },
    state
  );

  assert.deepEqual(
    roadmap.modules.map((module) => [module.weeks, module.duration]),
    [
      [4, "4 weeks"],
      [3, "3 weeks"],
      [2.5, "2.5 weeks"],
    ]
  );
  assert.equal(roadmap.totalWeeks, 9.5);
  assert.equal(roadmap.duration, "9.5 weeks (~2 months)");
});

test("module lengths in days, months or nonsense become half-week values in range", () => {
  const roadmap = normaliseRoadmap(
    {
      modules: [
        { title: "A", weeks: "10 days" },
        { title: "B", weeks: "1 month" },
        { title: "C", weeks: "soon" },
        { title: "D", weeks: 40 },
        { title: "E", weeks: 0.1 },
      ],
    },
    state
  );

  assert.deepEqual(roadmap.modules.map((module) => module.weeks), [1.5, 4.5, 1, 12, 0.5]);
});

test("parseWeeks reads numbers and the common phrasings, and rejects the rest", () => {
  assert.equal(parseWeeks(2), 2);
  assert.equal(parseWeeks("2 weeks"), 2);
  assert.equal(parseWeeks("2 to 4 weeks"), 3);
  assert.equal(parseWeeks("14 days"), 2);
  assert.equal(parseWeeks(0), null);
  assert.equal(parseWeeks(Number.NaN), null);
  assert.equal(parseWeeks("a while"), null);
  assert.equal(parseWeeks(undefined), null);
});

test("a roadmap built without a resume starts at Beginner, whatever the model claims", () => {
  const roadmap = normaliseRoadmap(
    { level: "Advanced", modules: [{ title: "Distributed Systems", difficulty: "hard" }] },
    state
  );

  assert.equal(roadmap.level, "Beginner");
});

test("a personalised roadmap's level follows its opening modules", () => {
  const personalised = { useResume: true };
  const withDifficulties = (...difficulties) => difficulties.map((difficulty) => ({ difficulty }));

  assert.equal(deriveLevel(withDifficulties("Easy", "Easy", "Hard"), personalised), "Beginner");
  assert.equal(deriveLevel(withDifficulties("Easy", "Medium"), personalised), "Beginner");
  assert.equal(deriveLevel(withDifficulties("Medium", "Medium", "Easy"), personalised), "Intermediate");
  assert.equal(deriveLevel(withDifficulties("Hard", "Medium"), personalised), "Advanced");
  assert.equal(deriveLevel([], personalised), "Beginner");
});

test("difficulty is coerced to the schema's enum and a missing description is filled in", () => {
  const roadmap = normaliseRoadmap(
    {
      modules: [
        { title: "Caching", difficulty: "hard", description: "   " },
        { title: "Queues", difficulty: "insane" },
      ],
    },
    state
  );

  assert.equal(roadmap.modules[0].difficulty, "Hard");
  assert.equal(roadmap.modules[1].difficulty, "Medium");
  assert.match(roadmap.modules[0].description, /Caching/);
});

test("modules without a title are dropped and at most MAX_MODULES are kept", () => {
  const many = Array.from({ length: MAX_MODULES + 5 }, (_, index) => ({ title: `Module ${index + 1}` }));
  const roadmap = normaliseRoadmap({ modules: [{ description: "no title" }, null, ...many] }, state);

  assert.equal(MAX_MODULES, 15);
  assert.equal(roadmap.modules.length, MAX_MODULES);
  assert.equal(roadmap.modules[0].title, "Module 1");
});

test("long text is clamped, and the video search phrase falls back to the title", () => {
  const roadmap = normaliseRoadmap(
    {
      modules: [
        { title: "T".repeat(200), description: "D".repeat(1000) },
        { title: "SQL", videoQuery: "  sql joins  " },
      ],
    },
    state
  );

  assert.equal(roadmap.modules[0].title.length, 90);
  assert.equal(roadmap.modules[0].description.length, 500);
  assert.equal(roadmap.modules[0].videoQuery, roadmap.modules[0].title);
  assert.equal(roadmap.modules[1].videoQuery, "sql joins");
});

test("an unusable reply yields no modules and a title built from the role", () => {
  const roadmap = normaliseRoadmap(null, state);

  assert.deepEqual(roadmap.modules, []);
  assert.equal(roadmap.title, "Backend Developer Roadmap");
});

test("durations read naturally", () => {
  assert.equal(formatWeeks(1), "1 week");
  assert.equal(formatWeeks(0.5), "0.5 weeks");
  assert.equal(formatTotalDuration(6), "6 weeks");
  assert.equal(formatTotalDuration(36), "36 weeks (~8 months)");
});
