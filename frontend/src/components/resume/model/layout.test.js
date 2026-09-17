import { test } from "node:test";
import assert from "node:assert/strict";

import { CORE_SECTIONS, DEFAULT_ORDER, OPTIONAL_SECTIONS, sectionLabel, visibleSections } from "./layout.js";
import { normaliseResume } from "./schema.js";

test("the default order leads with summary and education, as freshers need", () => {
  assert.deepEqual(DEFAULT_ORDER, [
    "summary",
    "education",
    "skills",
    "experience",
    "projects",
    "certifications",
    "achievements",
    "positions",
    "coursework",
  ]);
});

test("every resume has the core sections, and the optional ones come after them", () => {
  assert.deepEqual(CORE_SECTIONS, ["summary", "education", "skills", "experience", "projects"]);
  assert.deepEqual([...CORE_SECTIONS, ...OPTIONAL_SECTIONS], DEFAULT_ORDER);
});

test("visible sections follow the saved order and skip empty or hidden ones", () => {
  const resume = normaliseResume({
    summary: "Backend developer.",
    skillGroups: [{ label: "Languages", skills: ["Go"] }],
    experience: [{ role: "Intern", company: "Acme" }],
    projects: [{ name: "" }],
    customSections: [{ id: "c1", title: "Volunteering", items: [{ text: "Taught coding to school students" }] }],
    settings: { sectionOrder: ["experience", "custom:c1", "summary"], hidden: ["skills"] },
  });

  assert.deepEqual(visibleSections(resume), ["experience", "custom:c1", "summary"]);
});

test("section labels use a custom heading when one is set", () => {
  const resume = normaliseResume({
    customSections: [{ id: "c1", title: "Volunteering" }],
    settings: { headings: { experience: "Internships" } },
  });

  assert.equal(sectionLabel(resume, "experience"), "Internships");
  assert.equal(sectionLabel(resume, "education"), "Education");
  assert.equal(sectionLabel(resume, "skills"), "Technical Skills");
  assert.equal(sectionLabel(resume, "custom:c1"), "Volunteering");
});
