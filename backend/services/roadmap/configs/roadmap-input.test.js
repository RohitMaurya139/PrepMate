import { test } from "node:test";
import assert from "node:assert/strict";

import { sanitizeResume } from "../../../shared/prompt-input.js";
import roadmapPrompt from "./roadmap.prompt.js";
import { RESUME_FIELDS, buildRoadmapMessage, resumeContext } from "./roadmap-input.js";

const resume = sanitizeResume({
  name: "Priya Sharma",
  email: "priya@example.com",
  summary: "Final-year B.Tech student looking for a full stack role.",
  skills: ["HTML", "CSS", "React"],
  education: ["B.Tech Computer Science, 2026, CGPA 7.4"],
  strengths: ["Frontend fundamentals"],
  weaknesses: ["No testing", "Limited DSA practice"],
  missingSkills: ["Node.js", "Testing"],
  score: 58,
});

test("a personalised request carries the weaknesses and education along with the skills", () => {
  const message = buildRoadmapMessage({
    role: "Full Stack Developer",
    targetPackage: "8 LPA",
    useResume: true,
    resume,
  });

  for (const expected of [
    "Full Stack Developer",
    "8 LPA",
    "No testing",
    "Limited DSA practice",
    "B.Tech Computer Science",
    "Frontend fundamentals",
    "Node.js",
  ]) {
    assert.ok(message.includes(expected), `the prompt is missing "${expected}"`);
  }
});

test("only the prompt's own fields are forwarded", () => {
  const context = resumeContext({
    useResume: true,
    resume: { ...resume, email: "priya@example.com", extractedText: "raw pdf text" },
  });

  assert.deepEqual(Object.keys(context).sort(), [...RESUME_FIELDS].sort());
});

test("a roadmap without personalisation sends no resume", () => {
  const message = buildRoadmapMessage({ role: "Backend Developer", targetPackage: "20 LPA", useResume: false, resume });

  assert.match(message, /Resume:\nnull$/);
  assert.ok(!message.includes("No testing"));
});

test("the prompt's JSON example asks for exactly the fields the normaliser reads", () => {
  const example = roadmapPrompt.slice(roadmapPrompt.indexOf("{"), roadmapPrompt.lastIndexOf("}") + 1);
  const parsed = JSON.parse(example);

  assert.deepEqual(Object.keys(parsed), ["title", "modules"]);
  assert.deepEqual(Object.keys(parsed.modules[0]), ["title", "weeks", "difficulty", "description", "videoQuery"]);
});
