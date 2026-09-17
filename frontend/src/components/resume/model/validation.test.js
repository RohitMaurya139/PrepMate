import { test } from "node:test";
import assert from "node:assert/strict";

import { contactIssues } from "./validation.js";

test("valid contact details raise no issues", () => {
  assert.deepEqual(
    contactIssues({
      name: "Priya Sharma",
      email: "priya.sharma@example.com",
      phone: "+91 98765 43210",
      linkedin: "https://www.linkedin.com/in/priya-sharma/",
      github: "priyasharma",
      links: [{ id: "l1", label: "Portfolio", url: "priya.dev" }],
    }),
    {}
  );
});

test("fields left empty are not errors", () => {
  assert.deepEqual(
    contactIssues({ name: "", email: "", phone: "  ", linkedin: "", github: "", links: [{ id: "l1", label: "", url: "" }] }),
    {}
  );
});

test("mistakes are pointed out with a hint on how to fix them", () => {
  const issues = contactIssues({
    email: "priya@example",
    phone: "98765",
    linkedin: "javascript:alert(1)",
    github: "https://gitlab.com/priya",
    links: [
      { id: "l1", label: "Portfolio", url: "not a url" },
      { id: "l2", label: "Blog", url: "priya.dev" },
    ],
  });

  assert.match(issues.email, /email address/i);
  assert.match(issues.phone, /digits/i);
  assert.match(issues.linkedin, /linkedin\.com\/in\//i);
  assert.match(issues.github, /github\.com\//i);
  assert.deepEqual(Object.keys(issues.links), ["l1"]);
  assert.match(issues.links.l1, /web address/i);
});
