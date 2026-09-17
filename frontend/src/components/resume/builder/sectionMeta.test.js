import { test } from "node:test";
import assert from "node:assert/strict";

import { DEFAULT_ORDER, OPTIONAL_SECTIONS } from "../model/layout.js";
import { normaliseResume } from "../model/schema.js";
import { NEW_CUSTOM_SECTION } from "../model/sections.js";
import { ADD_SECTION_TEXT, refLabel, sectionHelp } from "./sectionMeta.js";

test("every section has help text, and custom sections share one", () => {
  for (const key of ["contact", ...DEFAULT_ORDER]) {
    assert.ok(sectionHelp(key), key);
  }

  assert.ok(sectionHelp("custom:abc"));
  assert.equal(sectionHelp("custom:abc"), sectionHelp("custom:def"));
  assert.equal(sectionHelp("bogus"), "");
});

test("everything the add menu offers has a name and a description", () => {
  for (const key of [...OPTIONAL_SECTIONS, NEW_CUSTOM_SECTION]) {
    assert.ok(ADD_SECTION_TEXT[key]?.label, key);
    assert.ok(ADD_SECTION_TEXT[key]?.description, key);
  }
});

test("a ref is described in words, for the review and tailoring screens", () => {
  const resume = normaliseResume({
    skillGroups: [{ id: "g1", label: "Languages", skills: ["Go"] }],
    experience: [
      {
        id: "e1",
        role: "Intern",
        company: "Acme",
        bullets: [
          { id: "b1", text: "Built APIs" },
          { id: "b2", text: "Wrote tests" },
        ],
      },
    ],
    achievements: [{ id: "a1", text: "Won a hackathon" }],
    customSections: [{ id: "x1", title: "Volunteering", items: [{ id: "i1", text: "Taught coding" }] }],
    settings: { headings: { experience: "Internships" } },
  });

  assert.equal(refLabel(resume, { section: "experience", entryId: "e1", bulletId: "b2" }), "Internships · Intern · bullet 2");
  assert.equal(refLabel(resume, { section: "experience", entryId: "e1" }), "Internships · Intern");
  assert.equal(refLabel(resume, { section: "skillGroups", entryId: "g1" }), "Technical Skills · Languages");
  assert.equal(refLabel(resume, { section: "achievements", entryId: "a1" }), "Achievements · item 1");
  assert.equal(refLabel(resume, { section: "customSections", entryId: "x1", bulletId: "i1" }), "Volunteering · item 1");
  assert.equal(refLabel(resume, { section: "customSections", entryId: "x1" }), "Volunteering");
  assert.equal(refLabel(resume, { section: "summary" }), "Summary");
  assert.equal(refLabel(resume, { section: "contact" }), "Contact details");
  assert.equal(refLabel(resume, { section: "experience", entryId: "gone" }), "Internships");
  assert.equal(refLabel(resume, { section: "bogus" }), "");
});
