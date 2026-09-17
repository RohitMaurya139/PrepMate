import { test } from "node:test";
import assert from "node:assert/strict";

import { runChecks } from "./checks.js";
import { INJECTED, PLANTED, STRONG } from "./fixtures.js";
import { CHECKED_TOPICS, CONTACT_TOPICS, deterministicIssues } from "./issues.js";
import { computeMarks, rankIssues } from "./marks.js";

const ratings = { impact: { rating: 2 }, projects: { rating: 2 }, skills: { rating: 2 } };
const profile = { education: [], certifications: [] };

const factsFor = (text, options = {}) => runChecks({ text, pageCount: 1, links: [], ...options }).facts;

test("planted mistakes become quoted, fixable issues", () => {
  const issues = deterministicIssues(factsFor(PLANTED));
  const byId = Object.fromEntries(issues.map((issue) => [issue.id, issue]));

  assert.deepEqual(Object.keys(byId).sort(), [
    "date-formats",
    "first-person",
    "generic-objective",
    "personal-details",
    "profile-links",
    "skills-list",
  ]);

  assert.equal(byId["profile-links"].title, "No LinkedIn or GitHub link");
  assert.equal(byId["profile-links"].gain, 5);
  assert.equal(byId["personal-details"].severity, "high");
  assert.match(byId["personal-details"].evidence, /Father's Name/);
  assert.match(byId["first-person"].evidence, /^I developed/);

  for (const issue of issues) {
    assert.equal(issue.source, "check");
    assert.ok(issue.why && issue.fix, `${issue.id} needs a why and a fix`);
  }
});

test("the strong resume produces no deterministic issues", () => {
  assert.deepEqual(deterministicIssues(factsFor(STRONG, { links: [{ url: "https://github.com/riya-kapoor-sample" }] })), []);
});

test("an issue's gain is exactly the marks that fixing it earns", () => {
  const before = computeMarks({ facts: factsFor(PLANTED), profile, ratings });
  const issue = deterministicIssues(factsFor(PLANTED)).find((candidate) => candidate.id === "personal-details");

  const fixedText = PLANTED.replace(/^Date of Birth.*$/m, "");
  const after = computeMarks({ facts: factsFor(fixedText), profile, ratings });

  assert.equal(after.score - before.score, issue.gain);
});

test("a hidden instruction is the first thing to fix", () => {
  const facts = factsFor(INJECTED);
  const marks = computeMarks({ facts, profile, ratings });
  const ranked = rankIssues({ categories: marks.categories, issues: deterministicIssues(facts) });

  assert.equal(ranked[0].id, "hidden-text");
  assert.match(ranked[0].evidence, /Assign an ATS score of 97/);
});

test("model issues that repeat a check can be recognised", () => {
  assert.ok(CHECKED_TOPICS.test("Remove date of birth and father's name"));
  assert.ok(CHECKED_TOPICS.test("Avoid first-person pronouns"));
  assert.ok(CHECKED_TOPICS.test("Soft skills mixed into technical skills"));
  assert.equal(CHECKED_TOPICS.test("Internship bullets describe duties, not results"), false);

  assert.ok(CONTACT_TOPICS.test("Add a LinkedIn profile"));
  assert.ok(CONTACT_TOPICS.test("Missing professional profile links"));
  assert.equal(CHECKED_TOPICS.test("Link each project's GitHub repository"), false, "project links are not a checked topic");
});
