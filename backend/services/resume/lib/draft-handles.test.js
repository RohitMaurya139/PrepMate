import { test } from "node:test";
import assert from "node:assert/strict";

import { buildHandles, describeDraft } from "./draft-handles.js";
import { sanitiseDraft } from "./draft-spec.js";

const draft = sanitiseDraft({
  contact: { name: "Priya Sharma", email: "priya@example.com", phone: "+91 98765 43210" },
  targetRole: "Backend Developer",
  summary: "Backend developer who builds REST APIs.",
  skillGroups: [{ id: "g1", label: "Languages", skills: ["JavaScript", "Go"] }],
  experience: [
    {
      id: "e1",
      role: "Intern",
      company: "Acme",
      start: "2025-01",
      end: "2025-06",
      bullets: [
        { id: "e1:b0", text: "Built 12 REST APIs" },
        { id: "e1:b1", text: "Wrote Jest tests" },
      ],
    },
  ],
  projects: [{ id: "p1", name: "Chat", techStack: "Socket.IO", bullets: [{ id: "p1:b0", text: "Realtime chat app" }] }],
  customSections: [{ id: "x1", title: "Volunteering", items: [{ id: "x1:i0", text: "Taught coding" }] }],
});

test("handles map to entry and bullet ids, and back", () => {
  const handles = buildHandles(draft);

  assert.deepEqual(handles.resolve("E1"), { section: "experience", entryId: "e1" });
  assert.deepEqual(handles.resolve("E1.B2"), { section: "experience", entryId: "e1", bulletId: "e1:b1" });
  assert.deepEqual(handles.resolve("[p1.b1]"), { section: "projects", entryId: "p1", bulletId: "p1:b0" });
  assert.deepEqual(handles.resolve("S1"), { section: "skillGroups", entryId: "g1" });
  assert.deepEqual(handles.resolve("X1.I1"), { section: "customSections", entryId: "x1", bulletId: "x1:i0" });
  assert.deepEqual(handles.resolve("SUMMARY"), { section: "summary" });

  assert.equal(handles.handleOf({ section: "experience", entryId: "e1", bulletId: "e1:b1" }), "E1.B2");
  assert.equal(handles.handleOf({ section: "projects", entryId: "p1" }), "P1");
});

test("unknown or malformed handles resolve to null", () => {
  const handles = buildHandles(draft);

  for (const handle of ["E2", "E1.B3", "P1.B2", "Z1", "", "E1.", "E1.I1", "X1.B1", 42, null, undefined]) {
    assert.equal(handles.resolve(handle), null, String(handle));
  }

  assert.equal(handles.handleOf({ section: "experience", entryId: "gone" }), null);
});

test("the prompt text shows every part with its handle, and leaves out contact details", () => {
  const text = describeDraft(draft, buildHandles(draft));

  for (const line of [
    "Target role: Backend Developer",
    "[SUMMARY] Backend developer who builds REST APIs.",
    "[S1] Languages: JavaScript, Go",
    "[E1] Intern, Acme",
    "[E1.B1] Built 12 REST APIs",
    "[P1] Chat (Socket.IO)",
    "[P1.B1] Realtime chat app",
    "[X1] Volunteering",
    "[X1.I1] Taught coding",
  ]) {
    assert.ok(text.includes(line), `missing "${line}" in:\n${text}`);
  }

  for (const personal of ["Priya", "priya@example.com", "98765"]) {
    assert.ok(!text.includes(personal), `"${personal}" should not be sent to the model`);
  }
});
