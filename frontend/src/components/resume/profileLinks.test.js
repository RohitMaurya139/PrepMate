import { test } from "node:test";
import assert from "node:assert/strict";

import { githubLink, linkedinLink } from "./profileLinks.js";

test("a LinkedIn handle, path or full URL prints once, never with a doubled prefix", () => {
  const inputs = [
    "rahul",
    "@rahul",
    "in/rahul",
    "linkedin.com/in/rahul",
    "www.linkedin.com/in/rahul",
    "https://www.linkedin.com/in/rahul/",
    "HTTP://LinkedIn.com/in/rahul",
  ];

  for (const value of inputs) {
    assert.equal(linkedinLink(value), "linkedin.com/in/rahul", value);
  }
});

test("other LinkedIn pages keep their own path", () => {
  assert.equal(linkedinLink("https://linkedin.com/company/fresherai"), "linkedin.com/company/fresherai");
});

test("a GitHub handle or URL prints once", () => {
  for (const value of ["rahul", "@rahul", "github.com/rahul", "https://github.com/rahul/"]) {
    assert.equal(githubLink(value), "github.com/rahul", value);
  }
});

test("blank or missing values print nothing", () => {
  for (const value of ["", "   ", "https://", undefined, null, 42]) {
    assert.equal(linkedinLink(value), null, String(value));
    assert.equal(githubLink(value), null, String(value));
  }
});
