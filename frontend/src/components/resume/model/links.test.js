import { test } from "node:test";
import assert from "node:assert/strict";

import { contactItems, projectLinks, safeHref } from "./links.js";

const triples = (items) => items.map(({ kind, text, href }) => [kind, text, href]);

test("safeHref only allows web links and adds https when the scheme is missing", () => {
  assert.equal(safeHref("linkedin.com/in/priya"), "https://linkedin.com/in/priya");
  assert.equal(safeHref("https://priya.dev"), "https://priya.dev/");
  assert.equal(safeHref("http://example.com/a?b=1"), "http://example.com/a?b=1");

  for (const bad of [
    "javascript:alert(1)",
    "JavaScript:alert(1)",
    "data:text/html,hi",
    "mailto:priya@example.com",
    "file:///etc/passwd",
    "localhost",
    "not a url",
    "",
    null,
  ]) {
    assert.equal(safeHref(bad), null, String(bad));
  }
});

test("contact items link the email, phone and profiles, and skip unsafe extra links", () => {
  const items = contactItems({
    name: "Priya Sharma",
    email: "priya.sharma@example.com",
    phone: "+91 98765 43210",
    location: "Pune, Maharashtra",
    linkedin: "https://www.linkedin.com/in/priya-sharma/",
    github: "priyasharma",
    links: [
      { id: "l1", label: "Portfolio", url: "priya.dev" },
      { id: "l2", label: "Bad", url: "javascript:alert(1)" },
    ],
  });

  assert.deepEqual(triples(items), [
    ["email", "priya.sharma@example.com", "mailto:priya.sharma@example.com"],
    ["phone", "+91 98765 43210", "tel:+919876543210"],
    ["location", "Pune, Maharashtra", null],
    ["linkedin", "linkedin.com/in/priya-sharma", "https://linkedin.com/in/priya-sharma"],
    ["github", "github.com/priyasharma", "https://github.com/priyasharma"],
    ["link", "priya.dev", "https://priya.dev/"],
  ]);
});

test("an invalid email or a too-short phone still prints, but is not a link", () => {
  const items = contactItems({ email: "priya at example", phone: "12345" });

  assert.deepEqual(
    items.map(({ text, href }) => [text, href]),
    [
      ["priya at example", null],
      ["12345", null],
    ]
  );
});

test("project links accept a GitHub path, a repo on another host and a live site", () => {
  assert.deepEqual(triples(projectLinks({ repoUrl: "priyasharma/interviewiq", liveUrl: "interviewiq.app" })), [
    ["repo", "github.com/priyasharma/interviewiq", "https://github.com/priyasharma/interviewiq"],
    ["live", "interviewiq.app", "https://interviewiq.app/"],
  ]);

  assert.deepEqual(triples(projectLinks({ repoUrl: "https://gitlab.com/priya/chat" })), [
    ["repo", "gitlab.com/priya/chat", "https://gitlab.com/priya/chat"],
  ]);

  assert.deepEqual(triples(projectLinks({ repoUrl: "github.com/priyasharma/interviewiq" })), [
    ["repo", "github.com/priyasharma/interviewiq", "https://github.com/priyasharma/interviewiq"],
  ]);

  assert.deepEqual(projectLinks({ repoUrl: "", liveUrl: "javascript:alert(1)" }), []);
});
