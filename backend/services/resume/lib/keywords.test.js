import { test } from "node:test";
import assert from "node:assert/strict";

import { IMPLIES, SKILL_NAMES, findSkills, keywordOverlap } from "./keywords.js";

const BACKEND_JOB = "Backend developer: Node.js, Express, MongoDB, Redis, Docker and AWS.";

test("aliases collapse to one canonical skill, in dictionary order", () => {
  assert.deepEqual(findSkills("Built APIs in NodeJS and node.js with MongoDB (mongo)."), ["Node.js", "MongoDB"]);
});

test("whole-word matching keeps look-alike skills apart", () => {
  assert.deepEqual(findSkills("JavaScript, MySQL and GitHub"), ["JavaScript", "MySQL", "GitHub"]);
  assert.deepEqual(findSkills("Java, SQL and Git"), ["Java", "SQL", "Git"]);
  assert.deepEqual(findSkills("C++ and C# developer"), ["C++", "C#"]);
});

test("capitalised aliases only match the proper noun", () => {
  assert.deepEqual(findSkills("Proficient in Excel and Express"), ["Express.js", "Excel"]);
  assert.deepEqual(findSkills("You will excel at helping teams express ideas"), []);
});

test("line breaks and unicode dashes in PDF text do not hide phrases", () => {
  assert.deepEqual(findSkills("Spring\nBoot services with event\u2013driven design"), [
    "Spring Boot",
    "Event-Driven Architecture",
  ]);
});

test("an unrelated resume is flagged when the job names enough skills", () => {
  const result = keywordOverlap(BACKEND_JOB, "Esports content strategist: scripting, hosting, community management.");

  assert.equal(result.fit, "unrelated");
  assert.deepEqual(result.matched, []);
  assert.deepEqual(result.missing, ["Node.js", "Express.js", "MongoDB", "Redis", "AWS", "Docker"]);
  assert.equal(result.coverage, 0);
});

test("overlap is measured against the job's skills", () => {
  const result = keywordOverlap(BACKEND_JOB, "Built REST services in Node.js with MongoDB and Docker.");

  assert.deepEqual(result.matched, ["Node.js", "MongoDB", "Docker"]);
  assert.deepEqual(result.missing, ["Express.js", "Redis", "AWS"]);
  assert.equal(result.coverage, 0.5);
  assert.equal(result.fit, "good");
});

test("a low overlap is not mistaken for an unrelated resume", () => {
  const result = keywordOverlap(BACKEND_JOB, "Wrote Docker files for a college project.");

  assert.equal(result.fit, "low");
  assert.equal(result.coverage, 0.17);
});

test("a job that names too few known skills gives no verdict", () => {
  const result = keywordOverlap("Graphic designer who loves Figma and bold typography.", "Anything at all.");

  assert.equal(result.fit, "unknown");
  assert.deepEqual(result.jdSkills, ["Figma"]);
});

test("empty or non-string input is safe", () => {
  assert.deepEqual(findSkills(null), []);
  assert.equal(keywordOverlap("", "").fit, "unknown");
  assert.equal(keywordOverlap("", "").coverage, null);
});

test("a skill inside a longer skill's name is not counted on its own", () => {
  assert.deepEqual(findSkills("MongoDB or other No-SQL stores"), ["MongoDB", "NoSQL"]);
  assert.deepEqual(findSkills("React and Tailwind CSS"), ["React", "Tailwind CSS"]);
  assert.deepEqual(findSkills("Spark SQL pipelines"), ["Spark SQL"]);
  assert.deepEqual(findSkills("React JS and Node JS"), ["React", "Node.js"]);
});

test("the phrase no SQL is SQL, not NoSQL", () => {
  assert.deepEqual(findSkills("No SQL experience required; we will train you."), ["SQL"]);
});

test("a job's JavaScript, CSS and Git are met by the skills that need them", () => {
  const result = keywordOverlap(
    "Frontend role: JavaScript, CSS, Git and Docker required.",
    "Built apps in React.js with Tailwind CSS, hosted on GitHub."
  );

  assert.deepEqual(result.matched, ["JavaScript", "CSS", "Git"]);
  assert.deepEqual(result.missing, ["Docker"]);
});

test("implied skills only help the resume, never the job", () => {
  const result = keywordOverlap("Backend role: React, Node.js and MongoDB.", "JavaScript developer who uses MongoDB.");

  assert.deepEqual(result.missing, ["React", "Node.js"]);
});

test("a skill found only through an everyday word or a case-sensitive name implies nothing", () => {
  const dsa = keywordOverlap(
    "Node.js backend developer: JavaScript, Express, MongoDB, REST APIs.",
    "C++ and Java. Solved 300+ DSA problems; implemented linked list node insertion and BST node deletion."
  );

  assert.deepEqual(dsa.matched, ["Node.js"]);
  assert.equal(dsa.fit, "low");

  const amex = keywordOverlap(
    "Backend developer: JavaScript, Node.js, MongoDB and Docker.",
    "Data analyst intern at American Express. Python and SQL reporting."
  );

  assert.deepEqual(amex.matched, []);
  assert.equal(amex.fit, "unrelated");
});

test("React JS in a job is met by React.js in a resume", () => {
  const result = keywordOverlap("Skills: React JS, Node JS, MongoDB", "React.js, Node.js and MongoDB");

  assert.deepEqual(result.missing, []);
  assert.equal(result.coverage, 1);
});

test("Spark SQL on a resume counts as Apache Spark and SQL", () => {
  const result = keywordOverlap("Data engineer: SQL, Python and Apache Spark.", "Python developer: PySpark and Spark SQL pipelines.");

  assert.deepEqual(result.missing, []);
});

test("version numbers, plus signs and hyphens between words do not hide a skill", () => {
  assert.deepEqual(findSkills("Python3, Java8, C++17 and Vue3"), ["Python", "Java", "C++", "Vue.js"]);
  assert.deepEqual(findSkills("React+Redux and HTML+CSS"), ["HTML", "CSS", "React", "Redux"]);
  assert.deepEqual(findSkills("machine-learning and unit-testing"), ["Unit Testing", "Machine Learning"]);
  assert.deepEqual(findSkills("Embedded C++ firmware"), ["C++"]);
});

test("soft hyphens are ignored, VB.NET is .NET, and capitalised acronyms are not product names", () => {
  assert.deepEqual(findSkills(`Java${String.fromCodePoint(0xad)}Script and VB.NET`), ["JavaScript", ".NET"]);
  assert.deepEqual(findSkills("Knowledge of SWIFT MT103 messages at AMERICAN EXPRESS"), []);
});

test("work authorization is not a skill", () => {
  assert.deepEqual(findSkills("Valid work authorization is required."), []);
});

test("every implied skill is a skill the dictionary knows, and the implications cannot be changed", () => {
  for (const [skill, implied] of Object.entries(IMPLIES)) {
    assert.ok(SKILL_NAMES.includes(skill), `${skill} is not in the dictionary`);
    assert.ok(Object.isFrozen(implied), `${skill}'s implications can be changed`);

    for (const name of implied) {
      assert.ok(SKILL_NAMES.includes(name), `${skill} implies ${name}, which is not in the dictionary`);
    }
  }
});
