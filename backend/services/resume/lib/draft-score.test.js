import { test } from "node:test";
import assert from "node:assert/strict";

import { buildHandles } from "./draft-handles.js";
import { SCORE_CATEGORIES, combineScore, normaliseScoreReply, staticChecks } from "./draft-score.js";
import { sanitiseDraft } from "./draft-spec.js";

const SUMMARY =
  "Computer Science graduate with hands-on experience building full-stack web applications using React, " +
  "Node.js and MongoDB through two internships and several academic projects. Comfortable designing REST APIs, " +
  "writing tests and deploying on AWS. Looking for a backend or full-stack developer role.";

const LONG_BULLET =
  "Designed and built a scalable microservices architecture for the order management platform, " +
  "coordinating closely with the product, design, quality assurance and operations teams throughout every sprint " +
  "so that features shipped on time";

const messy = sanitiseDraft({
  contact: { name: "Priya", email: "", phone: "+91 98765 43210" },
  summary: "I am a backend developer.",
  experience: [
    {
      id: "e1",
      role: "Intern",
      company: "Acme",
      bullets: [
        { id: "b1", text: "Worked on backend APIs for the order module" },
        { id: "b2", text: LONG_BULLET },
        { id: "b3", text: "Reduced latency by [X]% with caching" },
        { id: "b4", text: "worked on backend APIs for the order module" },
      ],
    },
  ],
  projects: [{ id: "p1", name: "Chat", bullets: [{ id: "p1b1", text: "Built a realtime chat app with Socket.IO" }] }],
});

const clean = sanitiseDraft({
  contact: { name: "Priya", email: "priya@example.com", phone: "+91 98765 43210" },
  summary: SUMMARY,
  experience: [
    {
      id: "e1",
      role: "Software Development Intern",
      company: "Acme",
      bullets: [
        { text: "Built 12 REST API endpoints in Node.js for the order module" },
        { text: "Reduced average response time by 35% with Redis caching" },
      ],
    },
  ],
  projects: [
    {
      id: "p1",
      name: "Chat",
      bullets: [{ text: "Built a realtime chat app used by 150 students" }, { text: "Scaled Socket.IO across 2 instances with Redis" }],
    },
  ],
});

const find = (issues, code, ref) =>
  issues.find((issue) => issue.code === code && JSON.stringify(issue.ref) === JSON.stringify(ref));

test("a well-written draft passes every check", () => {
  assert.deepEqual(staticChecks(clean), { issues: [], score: 100 });
});

test("checks find missing contact details, summary problems and weak bullets, each pointing at the part to fix", () => {
  const { issues, score } = staticChecks(messy);

  assert.equal(find(issues, "missing-email", { section: "contact" })?.severity, "high");
  assert.ok(find(issues, "summary-length", { section: "summary" }));
  assert.ok(find(issues, "first-person", { section: "summary" }));
  assert.ok(find(issues, "bullet-too-long", { section: "experience", entryId: "e1", bulletId: "b2" }));
  assert.equal(find(issues, "placeholder-left", { section: "experience", entryId: "e1", bulletId: "b3" })?.severity, "high");
  assert.ok(find(issues, "duplicate-bullet", { section: "experience", entryId: "e1", bulletId: "b4" }));
  assert.ok(find(issues, "no-metrics", { section: "projects", entryId: "p1" }));
  assert.ok(find(issues, "too-few-bullets", { section: "projects", entryId: "p1" }));

  assert.equal(find(issues, "missing-phone", { section: "contact" }), undefined);
  assert.ok(issues.every((issue) => typeof issue.message === "string" && issue.message.length > 0));
  assert.ok(score >= 0 && score < 100, `score ${score}`);
});

test("first person is spotted without mistaking I/O or iOS for it", () => {
  const draft = (text) => sanitiseDraft({ experience: [{ id: "e1", role: "Intern", bullets: [{ id: "b1", text }] }] });
  const flagged = (text) => staticChecks(draft(text)).issues.some((issue) => issue.code === "first-person");

  assert.equal(flagged("I built the payments service"), true);
  assert.equal(flagged("Led my team of 4 developers"), true);
  assert.equal(flagged("Optimised disk I/O for 3 services"), false);
  assert.equal(flagged("Built 2 iOS apps for Acme"), false);
});

test("the final score is 40% checks and 60% rubric", () => {
  const fives = SCORE_CATEGORIES.map(({ key }) => ({ key, score: 5 }));
  const tens = SCORE_CATEGORIES.map(({ key }) => ({ key, score: 10 }));

  assert.equal(combineScore({ checksScore: 80, categories: fives }), 62);
  assert.equal(combineScore({ checksScore: 100, categories: tens }), 100);
});

test("the model's rubric is clamped, its issues must point at real parts of the draft, and its own total is ignored", () => {
  const reply = normaliseScoreReply(
    {
      total: 99,
      breakdown: [
        { category: "impact", score: 14, comment: "Few results" },
        { category: "clarity", score: -2, comment: "" },
        { category: "relevance", score: 6.6, comment: "Mostly relevant" },
        { category: "skills", score: 7, comment: "" },
        { category: "structure", score: 8, comment: "" },
        { category: "vibes", score: 10, comment: "?" },
      ],
      issues: [
        { handle: "E1.B1", severity: "medium", message: "Start with a stronger verb" },
        { handle: "E9.B1", severity: "high", message: "Ghost entry" },
        { handle: "SUMMARY", severity: "urgent", message: "Too short" },
      ],
      strengths: ["Clear project descriptions", ""],
    },
    { handles: buildHandles(messy) }
  );

  assert.deepEqual(
    reply.categories.map((category) => [category.key, category.score]),
    [["impact", 10], ["clarity", 0], ["relevance", 7], ["skills", 7], ["structure", 8]]
  );
  assert.ok(reply.categories.every((category) => category.label));
  assert.equal("total" in reply, false);
  assert.deepEqual(reply.issues, [
    { ref: { section: "experience", entryId: "e1", bulletId: "b1" }, severity: "medium", message: "Start with a stronger verb" },
    { ref: { section: "summary" }, severity: "low", message: "Too short" },
  ]);
  assert.deepEqual(reply.strengths, ["Clear project descriptions"]);
});

test("a rubric that leaves out categories is refused, so the next model gets a turn", () => {
  assert.throws(
    () => normaliseScoreReply({ breakdown: [{ category: "impact", score: 5 }] }, { handles: buildHandles(messy) }),
    /rubric/
  );
});
