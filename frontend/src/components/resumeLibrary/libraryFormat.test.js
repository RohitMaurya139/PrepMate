import { test } from "node:test";
import assert from "node:assert/strict";

import { MAX_RESUMES, describeFit, resumeMeta, selectedResumeId } from "./libraryFormat.js";

const items = [
  { _id: "a", isDefault: false },
  { _id: "b", isDefault: true },
  { _id: "c", isDefault: false },
];

test("the picker keeps the user's choice while it exists, then falls back to the default", () => {
  assert.equal(selectedResumeId(items, "c"), "c");
  assert.equal(selectedResumeId(items, "deleted"), "b");
  assert.equal(selectedResumeId(items, null), "b");
  assert.equal(selectedResumeId([{ _id: "only" }], null), "only");
  assert.equal(selectedResumeId([], "a"), null);
});

test("an unscored resume says so instead of showing a score", () => {
  assert.match(resumeMeta({ analysed: false, score: null, updatedAt: "2026-09-13T05:37:00Z" }), /^Not scored yet · \S/);
  assert.match(resumeMeta({ analysed: true, score: 78 }), /^78\/100$/);
  assert.equal(resumeMeta({ analysed: true, score: null, updatedAt: "not a date" }), "Scored");
});

test("the keyword check warns only when nothing overlaps", () => {
  const warning = describeFit({ fit: "unrelated", matched: [], jdSkills: ["Node.js", "Redis", "AWS"] });

  assert.equal(warning.tone, "warning");
  assert.match(warning.detail, /None of the 3 skills/);
  assert.equal(describeFit({ fit: "low", matched: ["Docker"], jdSkills: ["Node.js", "Redis", "Docker"] }).tone, "caution");
  assert.match(describeFit({ fit: "good", matched: ["Node.js", "Redis"], jdSkills: ["Node.js", "Redis"] }).detail, /^2 of 2 skills/);
  assert.equal(describeFit({ fit: "unknown", matched: [], jdSkills: [] }), null);
  assert.equal(describeFit(null), null);
  assert.equal(MAX_RESUMES, 5);
});
