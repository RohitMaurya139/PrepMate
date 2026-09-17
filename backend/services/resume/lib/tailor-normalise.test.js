import { test } from "node:test";
import assert from "node:assert/strict";

import { buildHandles } from "./draft-handles.js";
import { sanitiseDraft } from "./draft-spec.js";
import { normaliseTailor } from "./tailor-normalise.js";

const JOB_DESCRIPTION =
  "We are hiring a Backend Developer to build REST APIs in Node.js and Go. Experience with PostgreSQL, " +
  "Docker and Kubernetes is a plus. You will write tests and help improve API latency.";

const draft = sanitiseDraft({
  summary: "Backend developer who builds REST APIs in Node.js.",
  skillGroups: [
    { id: "g1", label: "Languages", skills: ["Python", "JavaScript", "Go"] },
    { id: "g2", label: "Tools", skills: ["Git", "Docker"] },
  ],
  experience: [
    {
      id: "e1",
      role: "Intern",
      company: "Acme",
      bullets: [
        { id: "b1", text: "Built 12 REST APIs in Node.js" },
        { id: "b2", text: "Wrote unit tests with Jest" },
      ],
    },
  ],
});

const tailor = (reply) => normaliseTailor(reply, { draft, handles: buildHandles(draft), jobDescription: JOB_DESCRIPTION });

test("a skill order can only reorder a group's own skills: unknown ones are ignored and left-out ones stay at the end", () => {
  const { skillOrder } = tailor({
    skillOrder: [
      { handle: "S1", skills: ["Go", "javascript", "Rust"] },
      { handle: "S2", skills: ["Git", "Docker"] },
      { handle: "E1", skills: ["Go"] },
    ],
  });

  assert.deepEqual(skillOrder, [{ ref: { section: "skillGroups", entryId: "g1" }, skills: ["Go", "JavaScript", "Python"] }]);
});

test("bullet rewrites must target a real bullet, change it, and add no numbers", () => {
  const { bullets } = tailor({
    bullets: [
      { handle: "E1.B1", text: "Built 12 REST APIs in Node.js for high-traffic services", reason: "Mirrors the REST API requirement" },
      { handle: "E1.B2", text: "Wrote 200 unit tests with Jest", reason: "Adds scale" },
      { handle: "E1.B9", text: "Deployed services to Kubernetes", reason: "Ghost bullet" },
      { handle: "E1", text: "The whole entry", reason: "Not a bullet" },
      { handle: "E1.B1", text: "• Built 12 REST APIs in Node.js", reason: "Unchanged" },
    ],
  });

  assert.deepEqual(bullets, [
    {
      ref: { section: "experience", entryId: "e1", bulletId: "b1" },
      text: "Built 12 REST APIs in Node.js for high-traffic services",
      reason: "Mirrors the REST API requirement",
    },
  ]);
});

test("a rewritten summary may not add numbers, and missing keywords must come from the job description", () => {
  const withNumber = tailor({
    summary: "Backend developer with 3 years of Go experience.",
    missingKeywords: [{ keyword: "PostgreSQL", where: "skills" }],
  });

  assert.equal(withNumber.summary, "");

  const result = tailor({
    summary: "Backend developer who builds REST APIs in Node.js and Go.",
    missingKeywords: [
      { keyword: "PostgreSQL", where: "skills" },
      { keyword: "Kubernetes", where: "somewhere" },
      { keyword: "Docker", where: "skills" },
      { keyword: "GraphQL", where: "skills" },
      { keyword: "postgresql", where: "summary" },
    ],
  });

  assert.equal(result.summary, "Backend developer who builds REST APIs in Node.js and Go.");
  assert.deepEqual(result.missingKeywords, [
    { keyword: "PostgreSQL", where: "skills", addOnlyIfTrue: true },
    { keyword: "Kubernetes", where: "skills", addOnlyIfTrue: true },
  ]);
});

test("a reply with nothing usable is refused, so the next model gets a turn", () => {
  assert.throws(() => tailor({}), /usable/);
  assert.throws(
    () => tailor({ summary: draft.summary, bullets: [{ handle: "E7.B1", text: "x" }], missingKeywords: [{ keyword: "Rust" }] }),
    /usable/
  );
});
