import { test } from "node:test";
import assert from "node:assert/strict";

import { categoriseSkills, suggestSkills } from "./skillCatalog.js";

const pairs = (groups) => groups.map(({ label, skills }) => [label, skills]);

test("skills are grouped by category, keeping the order and spelling they were typed in", () => {
  const groups = categoriseSkills([
    "JavaScript",
    "C++",
    "React",
    "Next.js",
    "MongoDB",
    "Docker",
    "Git",
    "REST APIs",
    "gRPC",
    "jQuery",
    "npm",
    "Linux",
  ]);

  assert.deepEqual(pairs(groups), [
    ["Languages", ["JavaScript", "C++"]],
    ["Frameworks & Libraries", ["React", "Next.js", "jQuery"]],
    ["Databases", ["MongoDB"]],
    ["Cloud & DevOps", ["Docker", "Linux"]],
    ["Tools", ["Git", "npm"]],
    ["Concepts", ["REST APIs", "gRPC"]],
  ]);
});

test("spelling variants still match a category", () => {
  assert.deepEqual(pairs(categoriseSkills(["nodejs", "NEXT.JS", "Reactjs", "mongo db", "k8s", "Figma", "Communication"])), [
    ["Frameworks & Libraries", ["nodejs", "NEXT.JS", "Reactjs"]],
    ["Databases", ["mongo db"]],
    ["Cloud & DevOps", ["k8s"]],
    ["Tools", ["Figma"]],
    ["Other", ["Communication"]],
  ]);
});

test("duplicates are dropped, keeping the first spelling", () => {
  assert.deepEqual(pairs(categoriseSkills(["Git", "git", " GIT ", ""])), [["Tools", ["Git"]]]);
});

test("suggestions start with the typed text and skip skills already added", () => {
  const suggestions = suggestSkills("re", ["React"]);

  assert.ok(suggestions.includes("Redux"), suggestions.join(", "));
  assert.ok(suggestions.includes("Redis"), suggestions.join(", "));
  assert.ok(!suggestions.includes("React"));
  assert.ok(suggestions.every((skill) => skill.toLowerCase().startsWith("re")));

  assert.deepEqual(suggestSkills("", []), []);
  assert.equal(suggestSkills("j", [], 3).length, 3);
});
