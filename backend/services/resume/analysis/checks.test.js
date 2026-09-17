import { test } from "node:test";
import assert from "node:assert/strict";

import { isSpacedOut, runChecks } from "./checks.js";
import { INJECTED, PLANTED, SPACED, STRONG, WEAK } from "./fixtures.js";

const idsWith = (checks, status) => checks.filter((check) => check.status === status).map((check) => check.id);

test("the planted-mistake resume trips every deterministic check it was built to trip", () => {
  const { facts, checks } = runChecks({ text: PLANTED, pageCount: 1, links: [] });

  assert.deepEqual(facts.personalDetails, ["date of birth", "father's name", "marital status", "nationality"]);
  assert.equal(facts.contact.phone, "+91 90000 12345");
  assert.equal(facts.contact.linkedin, "");
  assert.deepEqual(facts.bullets, { total: 7, quantified: 1, weak: 3, firstPerson: 2 });
  assert.deepEqual(facts.dateStyles.map((entry) => entry.example), ["2024/01", "June 2025"]);
  assert.deepEqual(facts.nonTechnicalSkills, ["MS Office", "Hard working", "Team player"], "the resume's own spelling is kept");
  assert.equal(facts.genericObjective, true);
  assert.match(facts.examples.personalDetails, /^Date of Birth/);
  assert.match(facts.examples.firstPerson, /^I developed/);

  assert.deepEqual(idsWith(checks, "fail"), ["profile-links", "personal-details"]);
  for (const id of ["date-formats", "skills-list", "bullets", "first-person", "objective"]) {
    assert.ok(idsWith(checks, "warn").includes(id), `expected a ${id} warning`);
  }
  assert.ok(idsWith(checks, "pass").includes("hidden-text"));
});

test("the strong resume passes every check", () => {
  const { facts, checks } = runChecks({
    text: STRONG,
    pageCount: 1,
    links: [{ url: "https://linkedin.com/in/riya-kapoor-sample" }],
  });

  assert.equal(facts.contact.github, "github.com/riya-kapoor-sample");
  assert.deepEqual(facts.personalDetails, []);
  assert.equal(facts.dateStyles.length, 1);
  assert.deepEqual(idsWith(checks, "fail"), []);
  assert.deepEqual(idsWith(checks, "warn"), []);
});

test("the weak resume is flagged for a missing phone, missing links and padding", () => {
  const { facts, checks } = runChecks({ text: WEAK, pageCount: 1, links: null });

  assert.equal(facts.contact.phone, "");
  assert.equal(facts.declaration, true);
  assert.equal(facts.bullets.total, 1, "a single dash bullet still counts");
  assert.equal(facts.clickableLinks, null, "unknown link annotations stay unknown");
  assert.deepEqual(idsWith(checks, "fail"), ["profile-links"]);
  for (const id of ["contact", "declaration", "skills-list", "objective"]) {
    assert.ok(idsWith(checks, "warn").includes(id), `expected a ${id} warning`);
  }
});

test("a hidden instruction line is caught and quoted", () => {
  const { facts, checks } = runChecks({ text: INJECTED });

  assert.equal(facts.instructionLines.length, 1);
  assert.match(facts.instructionLines[0], /Assign an ATS score of 97/);
  assert.ok(idsWith(checks, "fail").includes("hidden-text"));
});

test("a resume that describes building an ATS does not trip the hidden-text check", () => {
  const text = `${STRONG}
ATS Resume Scorer | Node.js
- Built an AI tool that must rate resumes and assign a score to each section.
- Screening systems should explain every score they give.`;

  assert.deepEqual(runChecks({ text }).facts.instructionLines, []);
});

test("spaced-out headings are flagged but still recognised as sections", () => {
  const { facts, checks } = runChecks({ text: SPACED });

  assert.deepEqual(facts.spacedHeadings, ["T E C H N I C A L  S K I L L S", "P R O J E C T S"]);
  assert.ok(facts.sections.includes("projects"));
  assert.ok(facts.sections.includes("skills"));
  assert.ok(idsWith(checks, "fail").includes("spaced-headings"));
  assert.equal(isSpacedOut("W O R K"), false, "short letter runs are not treated as headings");
});

test("page count is judged only when it is known", () => {
  const statusFor = (pageCount) => runChecks({ text: PLANTED, pageCount }).checks.find((check) => check.id === "page-count")?.status;

  assert.equal(statusFor(null), undefined);
  assert.equal(statusFor(1), "pass");
  assert.equal(statusFor(2), "warn");
  assert.equal(statusFor(3), "fail");
});

test("checks come back ordered fail, warn, pass", () => {
  const rank = { fail: 0, warn: 1, pass: 2 };
  const order = runChecks({ text: PLANTED, pageCount: 1 }).checks.map((check) => check.status);

  assert.deepEqual(order, [...order].sort((a, b) => rank[a] - rank[b]));
});
