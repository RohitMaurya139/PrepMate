import { test } from "node:test";
import assert from "node:assert/strict";

import { fresherV2 } from "../../../../tests/fixtures/resumes.js";
import { getAt, moveAmong, moveById, moveValue, refKey, removeById, updateAt } from "./paths.js";
import { normaliseResume } from "./schema.js";

const resume = normaliseResume({
  ...fresherV2,
  customSections: [{ id: "c1", title: "Volunteering", items: [{ id: "i1", text: "Taught coding" }] }],
});

test("refKey names a section, an entry or a bullet", () => {
  assert.equal(refKey({ section: "summary" }), "summary");
  assert.equal(refKey({ section: "experience", entryId: "e1" }), "experience:e1");
  assert.equal(refKey({ section: "experience", entryId: "e1", bulletId: "e1:b2" }), "experience:e1:e1:b2");
});

test("getAt reads text fields, entries, bullets and custom items by id", () => {
  assert.equal(getAt(resume, { section: "summary" }), resume.summary);
  assert.equal(getAt(resume, { section: "projects", entryId: "p2" }).name, "Campus Bazaar");
  assert.equal(getAt(resume, { section: "experience", entryId: "e1", bulletId: "e1:b1" }).text, resume.experience[0].bullets[1].text);
  assert.equal(getAt(resume, { section: "customSections", entryId: "c1", bulletId: "i1" }).text, "Taught coding");
  assert.equal(getAt(resume, { section: "experience", entryId: "missing" }), undefined);
});

test("updateAt replaces only the addressed value, without mutating the original", () => {
  const before = resume.experience[0].bullets[1].text;
  const next = updateAt(resume, { section: "experience", entryId: "e1", bulletId: "e1:b1" }, (bullet) => ({
    ...bullet,
    text: "Rewritten bullet",
  }));

  assert.equal(next.experience[0].bullets[1].text, "Rewritten bullet");
  assert.equal(resume.experience[0].bullets[1].text, before, "the original is untouched");
  assert.equal(next.experience[1], resume.experience[1], "unrelated entries keep their identity");
  assert.equal(next.projects, resume.projects, "unrelated sections keep their identity");
});

test("updateAt on a text field or a whole entry", () => {
  assert.equal(updateAt(resume, { section: "summary" }, () => "New summary").summary, "New summary");

  const renamed = updateAt(resume, { section: "projects", entryId: "p1" }, (project) => ({ ...project, name: "Renamed" }));
  assert.equal(renamed.projects[0].name, "Renamed");
});

test("a missing section, entry or bullet changes nothing", () => {
  const touch = () => {
    throw new Error("the updater should not run");
  };

  assert.equal(updateAt(resume, { section: "experience", entryId: "gone" }, touch), resume);
  assert.equal(updateAt(resume, { section: "experience", entryId: "e1", bulletId: "gone" }, touch), resume);
  assert.equal(updateAt(resume, { section: "nonsense" }, touch), resume);
  assert.equal(updateAt(resume, { section: "education", entryId: "d1", bulletId: "x" }, touch), resume, "education has no bullets");
});

test("moving by id swaps neighbours and stops at either end", () => {
  const list = [{ id: "a" }, { id: "b" }, { id: "c" }];

  assert.deepEqual(moveById(list, "b", -1).map((item) => item.id), ["b", "a", "c"]);
  assert.deepEqual(moveById(list, "b", 1).map((item) => item.id), ["a", "c", "b"]);
  assert.equal(moveById(list, "a", -1), list);
  assert.equal(moveById(list, "c", 1), list);
  assert.equal(moveById(list, "missing", 1), list);
});

test("removing by id, and moving plain values such as section keys", () => {
  const list = [{ id: "a" }, { id: "b" }];

  assert.deepEqual(removeById(list, "a").map((item) => item.id), ["b"]);
  assert.equal(removeById(list, "missing"), list);

  assert.deepEqual(moveValue(["summary", "education", "skills"], "skills", -1), ["summary", "skills", "education"]);
  assert.deepEqual(moveValue(["summary", "education"], "summary", -1), ["summary", "education"]);
});

test("moving among visible keys skips keys the user cannot see", () => {
  const order = ["summary", "certifications", "education", "skills"];
  const visible = ["summary", "education", "skills"];

  assert.deepEqual(moveAmong(order, "education", visible, -1), ["education", "certifications", "summary", "skills"]);
  assert.deepEqual(moveAmong(order, "education", visible, 1), ["summary", "certifications", "skills", "education"]);
  assert.equal(moveAmong(order, "summary", visible, -1), order, "already first");
  assert.equal(moveAmong(order, "certifications", visible, 1), order, "not visible, so not movable");
});
