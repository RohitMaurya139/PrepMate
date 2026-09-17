import { test } from "node:test";
import assert from "node:assert/strict";

import { PLANTED } from "./fixtures.js";
import {
  categoryOf,
  inventsNumbers,
  parseEvaluation,
  parseProfile,
  quoteAppears,
  unwrap,
  verifyEvidence,
} from "./validate.js";

const evaluation = (overrides = {}) => ({
  verdict: "Solid basics, thin evidence.",
  ratings: {
    impact: { rating: 1, evidence: "Responsible for making web pages for the company website.", reason: "duties" },
    projects: { rating: 2, evidence: "", reason: "" },
    skills: { rating: 3, evidence: "", reason: "" },
  },
  strengths: [{ point: "One measured project", evidence: "used by 120+ students" }],
  issues: [
    { title: "Internship bullets list duties", category: "impact", severity: "high", evidence: "Worked on fixing bugs in the admin panel.", why: "No outcomes", fix: "Add results" },
  ],
  rewrites: [{ before: "Worked on fixing bugs in the admin panel.", after: "Fixed [number] admin-panel bugs." }],
  skillsFound: ["React"],
  skillsMissing: ["TypeScript"],
  ...overrides,
});

test("unwrap opens a single wrapper object only when the expected keys are inside", () => {
  assert.deepEqual(unwrap({ analysis: { ratings: {} } }, ["ratings"]), { ratings: {} });
  assert.deepEqual(unwrap({ ratings: {} }, ["ratings"]), { ratings: {} });

  const unrelated = { a: { b: 1 } };
  assert.equal(unwrap(unrelated, ["ratings"]), unrelated);
});

test("parseProfile keeps structure, maps plain strings and never stringifies objects", () => {
  const profile = parseProfile({
    resume: {
      name: "Riya",
      education: ["B.Tech CSE, 2026"],
      experience: [{ role: "Intern", company: "BrightLeaf", bullets: ["Fixed bugs", { nested: true }] }],
      projects: [{ name: "Canteen", stack: ["React", 42], bullets: [] }],
      skills: ["React", "Node.js"],
      certifications: [{ title: "not a string" }, "NPTEL Java"],
    },
  });

  assert.equal(profile.name, "Riya");
  assert.deepEqual(profile.education[0].degree, "B.Tech CSE, 2026");
  assert.deepEqual(profile.experience[0].bullets, ["Fixed bugs"]);
  assert.deepEqual(profile.projects[0].stack, ["React", "42"]);
  assert.deepEqual(profile.skills.technical, ["React", "Node.js"]);
  assert.deepEqual(profile.certifications, ["NPTEL Java"]);
  assert.ok(!JSON.stringify(profile).includes("nested"), "objects inside string lists must be dropped");
});

test("parseProfile rejects a reply with no substance so the next model is tried", () => {
  assert.throws(() => parseProfile({}), /no education/);
  assert.throws(() => parseProfile({ analysis: { name: "x" } }), /no education/);
  assert.throws(() => parseProfile([]), /JSON object/);
});

test("parseEvaluation accepts numeric strings and clamps ratings to 0-4", () => {
  const parsed = parseEvaluation(evaluation({ ratings: { impact: "3", projects: { rating: "9" }, skills: { rating: -2 } } }));

  assert.equal(parsed.ratings.impact.rating, 3);
  assert.equal(parsed.ratings.projects.rating, 4);
  assert.equal(parsed.ratings.skills.rating, 0);
});

test("parseEvaluation rejects hollow replies instead of saving a 0 score", () => {
  assert.throws(() => parseEvaluation({}), /ratings/);
  assert.throws(() => parseEvaluation({ analysis: {} }), /ratings/);
  assert.throws(() => parseEvaluation(evaluation({ ratings: { impact: { rating: "78/100x" }, projects: 1, skills: 1 } })), /impact/);
  assert.throws(() => parseEvaluation(evaluation({ ratings: { impact: 1, skills: 1 } })), /projects/);
  assert.throws(() => parseEvaluation(evaluation({ issues: [] })), /no issues/);
});

test("a flawless rating set may come back without issues", () => {
  const parsed = parseEvaluation(evaluation({ ratings: { impact: 4, projects: 4, skills: 4 }, issues: [] }));
  assert.equal(parsed.issues.length, 0);
});

test("parseEvaluation caps list sizes and normalises categories and severities", () => {
  const many = Array.from({ length: 20 }, (_, index) => ({ title: `Issue ${index}`, category: "Projects and internships", severity: "URGENT", fix: "Do it" }));
  const parsed = parseEvaluation(evaluation({ issues: many }));

  assert.equal(parsed.issues.length, 8);
  assert.equal(parsed.issues[0].category, "projects");
  assert.equal(parsed.issues[0].severity, "medium");
  assert.equal(categoryOf("ATS formatting"), "ats");
  assert.equal(categoryOf("nonsense"), "impact");
});

test("quoteAppears ignores case, punctuation and line breaks but rejects invented quotes", () => {
  assert.ok(quoteAppears("responsible for making web pages", PLANTED));
  assert.ok(quoteAppears("Helped in the managment of the team's Git repository", PLANTED));
  assert.ok(quoteAppears("…used by 120+ students in the college library…", PLANTED));
  assert.equal(quoteAppears("Led a team of 12 engineers at Google", PLANTED), false);
  assert.equal(quoteAppears("React", PLANTED), false, "very short quotes prove nothing");
});

test("inventsNumbers flags metrics that are not in the resume unless they are placeholders", () => {
  assert.equal(inventsNumbers("Fixed [number] bugs over [weeks].", PLANTED), false);
  assert.equal(inventsNumbers("Used by 120 students.", PLANTED), false);
  assert.equal(inventsNumbers("Cut load time by 63%.", PLANTED), true);
});

test("verifyEvidence blanks unverifiable quotes and drops rewrites that invent numbers or before-text", () => {
  const parsed = parseEvaluation(
    evaluation({
      issues: [
        { title: "Real", category: "impact", severity: "high", evidence: "Worked on fixing bugs in the admin panel.", fix: "x" },
        { title: "Invented", category: "impact", severity: "low", evidence: "Managed a $2M budget", fix: "x" },
      ],
      rewrites: [
        { before: "Worked on fixing bugs in the admin panel.", after: "Fixed [number] admin-panel bugs." },
        { before: "Worked on fixing bugs in the admin panel.", after: "Fixed 57 admin-panel bugs." },
        { before: "Shipped a mobile app to 1M users", after: "Shipped [app]" },
      ],
    })
  );

  const verified = verifyEvidence(parsed, PLANTED);

  assert.equal(verified.issues[0].evidence, "Worked on fixing bugs in the admin panel.");
  assert.equal(verified.issues[1].evidence, "");
  assert.deepEqual(verified.rewrites.map((rewrite) => rewrite.after), ["Fixed [number] admin-panel bugs."]);
  assert.equal(verified.ratings.impact.evidence, "Responsible for making web pages for the company website.");
});
