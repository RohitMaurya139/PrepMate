import { test } from "node:test";
import assert from "node:assert/strict";

import { fresherV2 } from "../../../../tests/fixtures/resumes.js";
import { ESSENTIAL_SECTIONS, essentialsProgress, sectionStatus } from "./completion.js";
import { normaliseResume } from "./schema.js";

const CORE = ["contact", "summary", "education", "skills", "experience", "projects"];

test("a complete fresher resume has every core section complete", () => {
  const resume = normaliseResume(fresherV2);

  for (const key of CORE) {
    assert.equal(sectionStatus(resume, key), "complete", key);
  }

  assert.deepEqual(essentialsProgress(resume), { done: ESSENTIAL_SECTIONS.length, total: ESSENTIAL_SECTIONS.length });
});

test("an empty resume has nothing started", () => {
  const resume = normaliseResume({});

  for (const key of CORE) {
    assert.equal(sectionStatus(resume, key), "empty", key);
  }

  assert.deepEqual(essentialsProgress(resume), { done: 0, total: ESSENTIAL_SECTIONS.length });
});

test("sections that are started but thin are partial", () => {
  const resume = normaliseResume({
    contact: { name: "Priya" },
    summary: "Backend developer.",
    education: [{ institution: "Pune Institute of Engineering" }],
    skillGroups: [{ label: "Languages", skills: ["Go", "Rust"] }],
    experience: [{ role: "Intern", company: "Acme", bullets: [] }],
    projects: [{ name: "Chat app", bullets: [{ text: "   " }] }],
  });

  for (const key of CORE) {
    assert.equal(sectionStatus(resume, key), "partial", key);
  }
});

test("experience is optional for freshers, so it is not an essential", () => {
  assert.deepEqual(ESSENTIAL_SECTIONS, ["contact", "summary", "education", "skills", "projects"]);
});

test("later sections and custom sections report their status too", () => {
  const resume = normaliseResume({
    certifications: [{ name: "AWS Certified Cloud Practitioner" }],
    achievements: [{ text: "" }],
    positions: [{ role: "Technical Lead", organisation: "Coding Club" }],
    customSections: [{ id: "c1", title: "Volunteering", items: [{ text: "Taught coding" }] }],
  });

  assert.equal(sectionStatus(resume, "certifications"), "complete");
  assert.equal(sectionStatus(resume, "achievements"), "partial");
  assert.equal(sectionStatus(resume, "positions"), "complete");
  assert.equal(sectionStatus(resume, "coursework"), "empty");
  assert.equal(sectionStatus(resume, "custom:c1"), "complete");
  assert.equal(sectionStatus(resume, "custom:missing"), "empty");
  assert.equal(sectionStatus(resume, "nonsense"), "empty");
});
