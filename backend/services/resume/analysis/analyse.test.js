import { test } from "node:test";
import assert from "node:assert/strict";

import { analyseResume, fingerprint, legacyFields, roleKey } from "./analyse.js";
import { PLANTED } from "./fixtures.js";

const PROFILE = {
  name: "Riya Kapoor (SAMPLE)",
  email: "riya.kapoor.sample@example.com",
  phone: "+91 90000 12345",
  location: "Pune",
  links: [],
  summary: "",
  education: [{ institution: "SPPU", degree: "B.Tech", field: "CSE", start: "2022", end: "2026", score: "8.1/10" }],
  experience: [
    {
      role: "Web Development Intern",
      company: "BrightLeaf Solutions Pvt. Ltd.",
      start: "June 2025",
      end: "Aug 2025",
      bullets: ["Responsible for making web pages for the company website."],
    },
  ],
  projects: [
    {
      name: "Campus Canteen Ordering App",
      stack: ["React", "Node.js"],
      link: "",
      bullets: ["I developed a web app where students can order food from the canteen."],
    },
  ],
  skills: { technical: ["JavaScript", "React"], tools: ["Git"], soft: [] },
  certifications: ["NPTEL Programming in Java (Elite), 2024"],
  achievements: [],
  suggestedRole: "Full Stack Developer",
};

const EVALUATION = {
  verdict: "Solid basics, little evidence of impact.",
  ratings: {
    impact: { rating: 1, evidence: "Responsible for making web pages for the company website.", reason: "" },
    projects: { rating: 2, evidence: "", reason: "" },
    skills: { rating: 3, evidence: "", reason: "" },
  },
  strengths: [{ point: "A measured library project", evidence: "used by 120+ students in the college library" }],
  issues: [
    { source: "model", title: "Internship bullets list duties, not results", category: "impact", severity: "high", evidence: "Worked on fixing bugs in the admin panel.", why: "No outcomes.", fix: "Add results." },
    { source: "model", title: "Add a LinkedIn profile", category: "contact", severity: "medium", evidence: "", why: "", fix: "Add it." },
    { source: "model", title: "Project links missing on GitHub", category: "projects", severity: "low", evidence: "An invented quote that is not in the resume", why: "", fix: "Link the repositories." },
  ],
  rewrites: [{ before: "Worked on fixing bugs in the admin panel.", after: "Fixed [number] admin-panel bugs." }],
  skillsFound: ["React"],
  skillsMissing: ["TypeScript"],
};

const fakeAgents = (overrides = {}) => {
  const calls = { profile: [], evaluation: [] };

  return {
    calls,
    extractProfile: async (text) => {
      calls.profile.push(text);
      return { value: PROFILE, provider: "groq", model: "profile-model" };
    },
    evaluateResume: async (input) => {
      calls.evaluation.push(input);
      return { value: EVALUATION, provider: "groq", model: "evaluation-model" };
    },
    ...overrides,
  };
};

test("the score is computed in code, and the model is given the target role and the check results", async () => {
  const agents = fakeAgents();
  const report = await analyseResume({ text: PLANTED, pageCount: 1, links: [], targetRole: "  Full Stack   Developer " }, agents);

  assert.equal(report.targetRole, "Full Stack Developer");
  assert.equal(report.requestedRole, "Full Stack Developer", "the role the user typed, normalised");
  assert.equal(report.score, report.categories.reduce((total, category) => total + category.marks, 0));
  assert.ok(report.projectedScore >= report.score);
  assert.ok(report.checks.length > 0);
  assert.deepEqual(report.models, { profile: "groq:profile-model", evaluation: "groq:evaluation-model" });

  assert.equal(agents.calls.evaluation[0].targetRole, "Full Stack Developer");
  assert.ok(agents.calls.evaluation[0].facts.personalDetails.length, "the evaluator sees the deterministic facts");
});

test("model issues that repeat a check are dropped, and unverifiable quotes are blanked", async () => {
  const report = await analyseResume({ text: PLANTED, pageCount: 1, links: [] }, fakeAgents());
  const byTitle = Object.fromEntries(report.issues.map((issue) => [issue.title, issue]));

  assert.equal(byTitle["Add a LinkedIn profile"], undefined, "duplicates the profile-links check");
  assert.ok(byTitle["No LinkedIn or GitHub link"], "the check's own issue is kept");
  assert.ok(byTitle["Project links missing on GitHub"], "a projects issue mentioning GitHub is not a duplicate");
  assert.equal(byTitle["Project links missing on GitHub"].evidence, "");
  assert.equal(byTitle["Internship bullets list duties, not results"].evidence, "Worked on fixing bugs in the admin panel.");

  for (const issue of report.issues) {
    assert.equal(typeof issue.id, "string");
    assert.ok(Number.isFinite(issue.gain), `${issue.id} has a gain`);
  }
});

test("a failed model call fails the whole analysis, so withCoins refunds it", async () => {
  const agents = fakeAgents({
    evaluateResume: async () => {
      throw new Error("chain exhausted");
    },
  });

  await assert.rejects(analyseResume({ text: PLANTED }, agents), /chain exhausted/);
});

test("the flat legacy fields are plain strings built from the structured profile", async () => {
  const report = await analyseResume({ text: PLANTED, pageCount: 1, links: [] }, fakeAgents());
  const legacy = legacyFields(report);

  assert.equal(
    legacy.experience[0],
    "Web Development Intern, BrightLeaf Solutions Pvt. Ltd. (June 2025 - Aug 2025): Responsible for making web pages for the company website."
  );
  assert.equal(legacy.projects[0], "Campus Canteen Ordering App (React, Node.js) - I developed a web app where students can order food from the canteen.");
  assert.equal(legacy.education[0], "B.Tech, CSE, SPPU, 2022 - 2026, 8.1/10");
  assert.deepEqual(legacy.skills, ["JavaScript", "React", "Git"]);
  assert.equal(legacy.score, report.score);
  assert.ok(legacy.weaknesses.length >= 3, "weaknesses are never empty for a flawed resume");
  assert.equal(legacy.weaknesses.length, legacy.recommendations.length);

  for (const item of [...legacy.projects, ...legacy.education, ...legacy.experience]) {
    assert.ok(!item.trim().startsWith("{"), `JSON text leaked into a legacy field: ${item}`);
  }
});

test("fingerprints ignore whitespace and role keys ignore case", () => {
  assert.equal(fingerprint("a  b\nc"), fingerprint("a b c"));
  assert.notEqual(fingerprint("a b c"), fingerprint("a b d"));
  assert.equal(roleKey("  Backend   Developer"), "backend developer");
});

test("repeats seen in live runs are dropped, even with typographic hyphens or in another category", async () => {
  const agents = fakeAgents({
    evaluateResume: async () => ({
      value: {
        ...EVALUATION,
        issues: [
          ...EVALUATION.issues,
          { source: "model", title: "First‑person language in project descriptions", category: "writing", severity: "medium", evidence: "", why: "", fix: "Drop the pronoun." },
          { source: "model", title: "Missing professional profile links", category: "contact", severity: "medium", evidence: "", why: "", fix: "Add links." },
          { source: "model", title: "Soft skills mixed into technical skills", category: "skills", severity: "low", evidence: "", why: "", fix: "Move them." },
        ],
      },
      provider: "groq",
      model: "evaluation-model",
    }),
  });

  const titles = (await analyseResume({ text: PLANTED, pageCount: 1, links: [] }, agents)).issues.map((issue) => issue.title);

  assert.ok(!titles.some((title) => /person language|professional profile links|Soft skills mixed/.test(title)), titles.join(" | "));
  assert.ok(titles.includes("Bullets use “I” or “my”"), "the check's own version stays");
});
