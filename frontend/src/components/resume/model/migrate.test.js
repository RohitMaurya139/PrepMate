import { test } from "node:test";
import assert from "node:assert/strict";

import { fresherV1 } from "../../../../tests/fixtures/resumes.js";
import { mapAnalysedResume, migrateV1, parseScore, splitBullets } from "./migrate.js";
import { isResumeEmpty } from "./schema.js";

test("v1 descriptions become bullets and durations become structured dates", () => {
  const resume = migrateV1(fresherV1);
  const [acme, brightlabs] = resume.experience;

  assert.equal(acme.role, "Software Development Intern");
  assert.equal(acme.company, "Acme Technologies Pvt. Ltd.");
  assert.deepEqual([acme.start, acme.end, acme.current, acme.dateText], ["2025-01", "2025-06", false, ""]);
  assert.equal(acme.bullets.length, 4);
  assert.deepEqual(acme.bullets[0], {
    id: "e1:b0",
    text: "Built 12 REST API endpoints in Node.js and Express for the order management module",
  });
  assert.deepEqual([brightlabs.start, brightlabs.end], ["2024-05", "2024-07"]);
});

test("v1 contact, projects and education map onto the new fields", () => {
  const resume = migrateV1(fresherV1);

  assert.equal(resume.contact.name, "Priya Sharma");
  assert.equal(resume.contact.linkedin, "linkedin.com/in/priya-sharma");
  assert.equal(resume.targetRole, "Backend Developer");

  assert.equal(resume.projects[0].repoUrl, "github.com/priyasharma/interviewiq");
  assert.equal(resume.projects[0].techStack, "React, Node.js, MongoDB, Gemini API");
  assert.equal(resume.projects[2].bullets.length, 2);

  const [btech, school] = resume.education;

  assert.deepEqual(
    [btech.institution, btech.degree, btech.field, btech.start, btech.end, btech.scoreType, btech.score],
    ["Pune Institute of Engineering", "B.Tech", "Computer Science and Engineering", "2021", "2025", "cgpa", "8.4"]
  );
  assert.deepEqual([school.degree, school.start, school.end], ["Class XII (CBSE)", "", "2021"], "a single year is the passing year");
});

test("v1 skills are grouped by category with the typed casing kept", () => {
  const resume = migrateV1(fresherV1);

  assert.deepEqual(
    resume.skillGroups.map(({ label, skills }) => [label, skills]),
    [
      ["Languages", ["JavaScript", "TypeScript", "Python", "C++"]],
      ["Frameworks & Libraries", ["React", "Next.js", "Node.js", "Express", "jQuery", "Tailwind CSS", "Jest"]],
      ["Databases", ["MongoDB", "PostgreSQL", "Redis"]],
      ["Cloud & DevOps", ["Docker", "AWS", "Linux"]],
      ["Tools", ["Git", "npm", "Postman"]],
      ["Concepts", ["REST APIs", "gRPC"]],
    ]
  );
});

test("unparseable durations are kept as date text, and migration is deterministic", () => {
  const draft = {
    ...fresherV1,
    experience: [{ id: "x1", company: "Acme", role: "Intern", duration: "Summer 2024", description: "- Built things\n\n• Fixed bugs" }],
  };

  const first = migrateV1(draft);

  assert.deepEqual(migrateV1(draft), first);
  assert.deepEqual([first.experience[0].start, first.experience[0].dateText], ["", "Summer 2024"]);
  assert.deepEqual(first.experience[0].bullets, [
    { id: "x1:b0", text: "Built things" },
    { id: "x1:b1", text: "Fixed bugs" },
  ]);
});

test("bullet glyphs, dashes and blank lines are stripped when splitting", () => {
  assert.deepEqual(splitBullets("• One\n- Two\n* Three\n\n   \n– Four\n▪ Five"), ["One", "Two", "Three", "Four", "Five"]);
  assert.deepEqual(splitBullets(""), []);
  assert.deepEqual(splitBullets(undefined), []);
});

test("scores: CGPA, CGPA out of 10, percentages and free text", () => {
  assert.deepEqual(parseScore("8.4"), { scoreType: "cgpa", score: "8.4" });
  assert.deepEqual(parseScore("8.4/10"), { scoreType: "cgpa", score: "8.4" });
  assert.deepEqual(parseScore("CGPA: 9.1"), { scoreType: "cgpa", score: "9.1" });
  assert.deepEqual(parseScore("91%"), { scoreType: "percentage", score: "91" });
  assert.deepEqual(parseScore("87.5 %"), { scoreType: "percentage", score: "87.5" });
  assert.deepEqual(parseScore("First class"), { scoreType: "", score: "First class" });
  assert.deepEqual(parseScore(""), { scoreType: "", score: "" });
});

test("a missing or empty v1 draft migrates to an empty resume", () => {
  assert.equal(isResumeEmpty(migrateV1(null)), true);
  assert.equal(isResumeEmpty(migrateV1({})), true);
});

test("an analysed resume becomes a v1 draft that migrates cleanly", () => {
  const draft = mapAnalysedResume({
    name: "Test Candidate",
    email: "candidate@test.invalid",
    phone: "+91 90000 00000",
    summary: "Backend engineer.",
    suggestedRole: "Senior Backend Engineer",
    skills: ["Elixir", "Phoenix", "", 42],
    experience: ["Backend Engineer, 3 years, Elixir and OTP in production"],
    projects: ["Bidding engine - realtime bidding with GenStage", "Telemetry dashboard in LiveView"],
    education: ["B.Tech Computer Science, 2021"],
  });

  assert.equal(draft.name, "Test Candidate");
  assert.equal(draft.targetRole, "Senior Backend Engineer");
  assert.equal(draft.skills, "Elixir, Phoenix");
  assert.equal(draft.experience[0].description, "Backend Engineer, 3 years, Elixir and OTP in production");
  assert.deepEqual([draft.projects[0].name, draft.projects[0].description], ["Bidding engine", "realtime bidding with GenStage"]);
  assert.deepEqual([draft.projects[1].name, draft.projects[1].description], ["", "Telemetry dashboard in LiveView"]);
  assert.equal(draft.education[0].college, "B.Tech Computer Science, 2021");

  const resume = migrateV1(draft);

  assert.equal(resume.contact.email, "candidate@test.invalid");
  assert.deepEqual(resume.experience[0].bullets.map((bullet) => bullet.text), [
    "Backend Engineer, 3 years, Elixir and OTP in production",
  ]);
  assert.equal(isResumeEmpty(migrateV1(mapAnalysedResume(null))), true);
});
