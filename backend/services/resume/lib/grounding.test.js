import { test } from "node:test";
import assert from "node:assert/strict";

import { containsTerm, hasNewNumbers, isGrounded, maskNewNumbers, numbersIn, tokenOverlap } from "./grounding.js";

test("numbers are read with thousands separators and symbols stripped", () => {
  assert.deepEqual([...numbersIn("Built 12 APIs, cut latency by 35% for 1,500 users on v2.1")].sort(), ["12", "1500", "2.1", "35"]);
  assert.deepEqual([...numbersIn("")], []);
  assert.deepEqual([...numbersIn(undefined)], []);
});

test("a number the source never mentions counts as new", () => {
  assert.equal(hasNewNumbers("Served 2000 users", "Served 200+ users"), true);
  assert.equal(hasNewNumbers("Served 200 users", "Used by 200+ internal users"), false);
  assert.equal(hasNewNumbers("Improved the checkout flow", "Built checkout"), false);
});

test("new numbers are masked so the user has to fill them in", () => {
  assert.equal(
    maskNewNumbers("Cut response time by 40% across 12 APIs", "Built 12 REST APIs"),
    "Cut response time by [X]% across 12 APIs"
  );
});

test("overlap measures how much of a candidate line comes from the source", () => {
  const source = "Built 12 REST API endpoints in Node.js and Express for the order management module.";

  assert.equal(tokenOverlap("Built 12 REST API endpoints in Node.js and Express for the order management module", source), 1);
  assert.ok(tokenOverlap("Led a team of engineers at Google on search ranking", source) < 0.3);
});

test("a grounded line mostly reuses the source's words and adds no numbers", () => {
  const source = "Reduced average API response time by 35% by adding Redis caching for product lookups";

  assert.equal(isGrounded("Reduced API response time by 35% with Redis caching for product lookups", source), true);
  assert.equal(isGrounded("Reduced API response time by 60% with Redis caching", source), false, "invented number");
  assert.equal(isGrounded("Managed a budget for the marketing team", source), false, "invented content");
});

test("a term counts as mentioned only as a whole word, keeping symbols like C++", () => {
  const text = "Built services in Go and C++ with Node.js, deployed on Google Cloud.";

  assert.equal(containsTerm(text, "Go"), true);
  assert.equal(containsTerm(text, "go"), true);
  assert.equal(containsTerm(text, "C++"), true);
  assert.equal(containsTerm(text, "node.js"), true);
  assert.equal(containsTerm(text, "C"), false, "C is only part of C++ and Cloud");
  assert.equal(containsTerm("Deployed on Google Cloud", "Go"), false, "Go is only part of Google");
  assert.equal(containsTerm(text, ""), false);
  assert.equal(containsTerm(text, undefined), false);
});
