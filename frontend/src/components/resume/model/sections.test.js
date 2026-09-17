import { test } from "node:test";
import assert from "node:assert/strict";

import { CORE_SECTIONS } from "./layout.js";
import { CAPS, normaliseResume } from "./schema.js";
import {
  addSection,
  addableSections,
  blankEntry,
  editorSections,
  elementIdOf,
  removeSection,
  renameSection,
  sectionKeyOf,
} from "./sections.js";

test("a ref from the AI opens the section that holds it, and names the field to focus", () => {
  assert.equal(sectionKeyOf({ section: "skillGroups", entryId: "g1" }), "skills");
  assert.equal(sectionKeyOf({ section: "customSections", entryId: "x1", bulletId: "i1" }), "custom:x1");
  assert.equal(sectionKeyOf({ section: "experience", entryId: "e1", bulletId: "b1" }), "experience");
  assert.equal(sectionKeyOf({ section: "contact" }), "contact");
  assert.equal(sectionKeyOf({ section: "summary" }), "summary");
  assert.equal(sectionKeyOf({ section: "bogus" }), null);
  assert.equal(sectionKeyOf(null), null);

  assert.equal(elementIdOf({ section: "experience", entryId: "e1", bulletId: "b1" }), "bullet-b1");
  assert.equal(elementIdOf({ section: "achievements", entryId: "a1" }), "bullet-a1");
  assert.equal(elementIdOf({ section: "education", entryId: "d1" }), "entry-d1");
  assert.equal(elementIdOf({ section: "summary" }), null);
  assert.equal(elementIdOf(undefined), null);
});

/** Predictable ids, so tests can tell generated ones apart. */
const idSequence = () => {
  let next = 0;
  return () => `gen-${(next += 1)}`;
};

const fullOfCustomSections = () =>
  normaliseResume({
    customSections: Array.from({ length: CAPS.customSections }, (_, index) => ({ id: `c${index}`, title: `Extra ${index}` })),
  });

test("the editor lists contact details first, then the resume's sections in order", () => {
  const resume = normaliseResume({
    customSections: [{ id: "c1", title: "Languages" }],
    settings: { sectionOrder: ["skills", "custom:c1", "achievements"] },
  });

  assert.deepEqual(editorSections(resume), [
    "contact",
    "skills",
    "custom:c1",
    "achievements",
    "summary",
    "education",
    "experience",
    "projects",
  ]);
});

test("the add menu offers optional sections not on the resume yet, and a custom section while there is room", () => {
  assert.deepEqual(addableSections(normaliseResume({})), ["certifications", "achievements", "positions", "coursework", "custom"]);

  const withSome = normaliseResume({ achievements: [{ text: "Won a hackathon" }], settings: { sectionOrder: ["coursework"] } });
  assert.deepEqual(addableSections(withSome), ["certifications", "positions", "custom"]);

  const full = normaliseResume({
    ...fullOfCustomSections(),
    settings: { sectionOrder: ["certifications", "achievements", "positions", "coursework"] },
  });
  assert.deepEqual(addableSections(full), []);
});

test("adding a list section puts it last, with one blank entry ready to fill in", () => {
  const { resume, key } = addSection(normaliseResume({}), "certifications", { makeId: idSequence() });

  assert.equal(key, "certifications");
  assert.deepEqual(resume.settings.sectionOrder, [...CORE_SECTIONS, "certifications"]);
  assert.deepEqual(resume.certifications, [{ id: "gen-1", name: "", issuer: "", date: "", link: "" }]);
  assert.deepEqual(normaliseResume(resume), resume, "the result is already a valid resume");

  const positions = addSection(normaliseResume({}), "positions", { makeId: idSequence() }).resume.positions;
  assert.deepEqual(positions, [{ id: "gen-1", ...blankEntry("positions") }]);
  assert.deepEqual(positions[0].bullets, []);
});

test("adding coursework needs no entry, adding a section twice changes nothing, and unknown kinds are refused", () => {
  const once = addSection(normaliseResume({}), "coursework");

  assert.equal(once.key, "coursework");
  assert.equal(once.resume.coursework, "");
  assert.equal(once.resume.settings.sectionOrder.at(-1), "coursework");

  const twice = addSection(once.resume, "coursework");
  assert.equal(twice.resume, once.resume);
  assert.equal(twice.key, "coursework");

  const bogus = addSection(once.resume, "hobbies");
  assert.equal(bogus.resume, once.resume);
  assert.equal(bogus.key, null);
});

test("a custom section starts with an empty title and one blank item, up to the cap", () => {
  const { resume, key } = addSection(normaliseResume({}), "custom", { makeId: idSequence() });

  assert.equal(key, "custom:gen-1");
  assert.deepEqual(resume.customSections, [{ id: "gen-1", title: "", items: [{ id: "gen-2", text: "" }] }]);
  assert.equal(resume.settings.sectionOrder.at(-1), "custom:gen-1");
  assert.deepEqual(normaliseResume(resume), resume);

  const full = fullOfCustomSections();
  const refused = addSection(full, "custom");

  assert.equal(refused.resume, full);
  assert.equal(refused.key, null);
});

test("removing an optional section empties it and forgets its heading and hidden state", () => {
  const resume = normaliseResume({
    achievements: [{ id: "a1", text: "Won a hackathon" }],
    settings: { hidden: ["achievements"], headings: { achievements: "Awards", skills: "Skills" } },
  });

  const removed = removeSection(resume, "achievements");

  assert.deepEqual(removed.achievements, []);
  assert.equal(removed.settings.sectionOrder.includes("achievements"), false);
  assert.deepEqual(removed.settings.hidden, []);
  assert.deepEqual(removed.settings.headings, { skills: "Skills" });
  assert.deepEqual(normaliseResume(removed), removed, "the section doesn't come back on the next load");
});

test("removing a custom section deletes it, while core sections and sections not on the resume are left alone", () => {
  const resume = normaliseResume({
    customSections: [{ id: "c1", title: "Languages", items: [{ text: "Hindi" }] }],
    coursework: "DBMS",
  });

  const removed = removeSection(resume, "custom:c1");
  assert.deepEqual(removed.customSections, []);
  assert.equal(removed.settings.sectionOrder.includes("custom:c1"), false);

  assert.equal(removeSection(resume, "coursework").coursework, "");
  assert.equal(removeSection(resume, "education"), resume, "core sections can only be hidden");
  assert.equal(removeSection(resume, "certifications"), resume, "not on the resume");
  assert.equal(removeSection(resume, "contact"), resume);
});

test("a renamed heading is kept, and a blank one or the standard name goes back to the default", () => {
  const resume = normaliseResume({ customSections: [{ id: "c1", title: "Extra" }] });

  const renamed = renameSection(resume, "experience", "  Internships  ");
  assert.deepEqual(renamed.settings.headings, { experience: "Internships" });

  assert.deepEqual(renameSection(renamed, "experience", "").settings.headings, {});
  assert.deepEqual(renameSection(renamed, "experience", "Experience").settings.headings, {});
  assert.equal(renameSection(renamed, "experience", "x".repeat(100)).settings.headings.experience.length, CAPS.headingChars);

  assert.equal(renameSection(resume, "custom:c1", "Languages").customSections[0].title, "Languages");
  assert.equal(renameSection(resume, "custom:gone", "Languages"), resume);
  assert.equal(renameSection(resume, "contact", "Reach me"), resume);
});
