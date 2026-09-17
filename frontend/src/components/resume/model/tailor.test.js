import { test } from "node:test";
import assert from "node:assert/strict";

import { normaliseResume } from "./schema.js";
import { applyTailoring } from "./tailor.js";

/** Predictable ids, so tests can tell generated ones apart. */
const idSequence = () => {
  let next = 0;
  return () => `gen-${(next += 1)}`;
};

const resume = normaliseResume({
  summary: "Backend developer.",
  skillGroups: [
    { id: "g1", label: "Languages", skills: ["Python", "JavaScript", "Go"] },
    { id: "g2", label: "Tools", skills: ["Git"] },
  ],
  experience: [
    {
      id: "e1",
      role: "Intern",
      bullets: [
        { id: "b1", text: "Built 12 REST APIs" },
        { id: "b2", text: "Wrote tests" },
      ],
    },
  ],
});

/** What POST /api/resume/tailor returns. */
const suggestions = {
  summary: "Backend developer who builds REST APIs in Go.",
  skillOrder: [{ ref: { section: "skillGroups", entryId: "g1" }, skills: ["Go", "JavaScript", "Python"] }],
  bullets: [
    { ref: { section: "experience", entryId: "e1", bulletId: "b1" }, text: "Built 12 REST APIs in Go", reason: "The job uses Go" },
    { ref: { section: "experience", entryId: "e1", bulletId: "b2" }, text: "Wrote unit tests for the APIs", reason: "" },
  ],
  missingKeywords: [
    { keyword: "PostgreSQL", where: "skills", addOnlyIfTrue: true },
    { keyword: "Docker", where: "experience", addOnlyIfTrue: true },
    { keyword: "git", where: "skills", addOnlyIfTrue: true },
  ],
};

const NOTHING = { summary: false, skillOrder: [], bullets: [], keywords: [] };

test("only the suggestions the user ticked are applied", () => {
  const tailored = applyTailoring(
    resume,
    suggestions,
    { summary: true, skillOrder: ["g1"], bullets: ["experience:e1:b1"], keywords: ["PostgreSQL", "Docker"] },
    { makeId: idSequence() }
  );

  assert.equal(tailored.summary, suggestions.summary);
  assert.deepEqual(
    tailored.experience[0].bullets.map((bullet) => bullet.text),
    ["Built 12 REST APIs in Go", "Wrote tests"]
  );
  assert.deepEqual(
    tailored.skillGroups.map((group) => [group.label, group.skills]),
    [
      ["Languages", ["Go", "JavaScript", "Python"]],
      ["Tools", ["Git"]],
      ["Databases", ["PostgreSQL"]],
      ["Cloud & DevOps", ["Docker"]],
    ]
  );
});

test("a keyword joins its catalogue group when the resume has one, and a skill already listed is never added twice", () => {
  const withDatabases = normaliseResume({
    skillGroups: [
      { id: "g1", label: "databases", skills: ["MongoDB"] },
      { id: "g2", label: "Tools", skills: ["Git"] },
    ],
  });

  const tailored = applyTailoring(withDatabases, suggestions, { ...NOTHING, keywords: ["PostgreSQL", "git"] });

  assert.deepEqual(
    tailored.skillGroups.map((group) => [group.label, group.skills]),
    [
      ["databases", ["MongoDB", "PostgreSQL"]],
      ["Tools", ["Git"]],
    ]
  );
});

test("suggestions that no longer match the resume are skipped", () => {
  const edited = normaliseResume({
    ...resume,
    skillGroups: [{ id: "g1", label: "Languages", skills: ["Python", "JavaScript", "Go", "Rust"] }],
    experience: [],
  });

  const tailored = applyTailoring(edited, suggestions, { summary: false, skillOrder: ["g1"], bullets: ["experience:e1:b1"], keywords: [] });

  assert.equal(tailored, edited);
});

test("choosing nothing leaves the resume exactly as it was", () => {
  assert.equal(applyTailoring(resume, suggestions, NOTHING), resume);
});
