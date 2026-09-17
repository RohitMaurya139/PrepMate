import { test } from "node:test";
import assert from "node:assert/strict";

import { LIMITS, clampText, hasResumeContent, sanitizeResume } from "./prompt-input.js";

test("clampText trims, truncates and ignores non-strings", () => {
  assert.equal(clampText("  hello world  ", 5), "hello");
  assert.equal(clampText(42, 10), "");
  assert.equal(clampText(undefined, 10), "");
});

test("sanitizeResume refuses anything that is not a resume object", () => {
  assert.equal(sanitizeResume(null), null);
  assert.equal(sanitizeResume("resume"), null);
  assert.equal(sanitizeResume(["skills"]), null);
});

test("only prompt fields survive; stored-document fields are dropped", () => {
  const sanitized = sanitizeResume({
    _id: "abc",
    userId: "u1",
    extractedText: "x".repeat(20_000),
    summary: "Backend engineer",
    skills: ["Node.js"],
  });

  assert.deepEqual(Object.keys(sanitized).sort(), [
    "education",
    "experience",
    "missingSkills",
    "projects",
    "recommendations",
    "score",
    "skills",
    "strengths",
    "suggestedRole",
    "summary",
    "weaknesses",
  ]);
  assert.equal(sanitized.summary, "Backend engineer");
  assert.deepEqual(sanitized.skills, ["Node.js"]);
});

test("text and lists are capped, and odd list items are coerced or dropped", () => {
  const sanitized = sanitizeResume({
    summary: "s".repeat(5_000),
    suggestedRole: "r".repeat(500),
    skills: Array.from({ length: 50 }, (_, index) => `skill-${index}`),
    projects: ["", "   ", "p".repeat(1_000), { name: "Chat app" }, null],
  });

  assert.equal(sanitized.summary.length, LIMITS.summary);
  assert.equal(sanitized.suggestedRole.length, LIMITS.suggestedRole);
  assert.equal(sanitized.skills.length, LIMITS.listItems);
  assert.deepEqual(sanitized.projects, ["p".repeat(LIMITS.listItem), '{"name":"Chat app"}']);
});

test("score is clamped to 0-100 and unknown scores become null", () => {
  assert.equal(sanitizeResume({ score: 140 }).score, 100);
  assert.equal(sanitizeResume({ score: "72.4" }).score, 72);
  assert.equal(sanitizeResume({ score: "abc" }).score, null);
});

test("hasResumeContent needs a summary or at least one skill", () => {
  assert.equal(hasResumeContent(sanitizeResume({ summary: "Engineer" })), true);
  assert.equal(hasResumeContent(sanitizeResume({ skills: ["Go"] })), true);
  assert.equal(hasResumeContent(sanitizeResume({ projects: ["x"] })), false);
  assert.equal(hasResumeContent(null), false);
});
