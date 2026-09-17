import { test } from "node:test";
import assert from "node:assert/strict";

import { BULLET_MODES, bulletOptions, sectionOptions, tipsFrom } from "./bullet-options.js";

test("the bullet modes are improve, shorten and impact", () => {
  assert.deepEqual(BULLET_MODES, ["improve", "shorten", "impact"]);
});

test("bullet options lose their bullet glyphs and duplicates, and there are at most three", () => {
  const options = bulletOptions(
    {
      options: [
        "• Built 12 REST APIs in Node.js",
        "built 12 REST APIs in Node.js",
        "- Designed 12 REST endpoints in Node.js",
        "Shipped 12 Node.js APIs",
        "Delivered 12 APIs in Node.js",
      ],
    },
    { original: "Made 12 APIs in Node.js", mode: "improve" }
  );

  assert.deepEqual(options, ["Built 12 REST APIs in Node.js", "Designed 12 REST endpoints in Node.js", "Shipped 12 Node.js APIs"]);
});

test("improve and shorten drop rewrites that add numbers, and shorten drops ones that aren't shorter", () => {
  const original = "Worked on the backend APIs for the order module using Node.js";

  assert.deepEqual(
    bulletOptions(
      { options: ["Cut API latency by 40% in the order module", "Built backend APIs for the order module in Node.js"] },
      { original, mode: "improve" }
    ),
    ["Built backend APIs for the order module in Node.js"]
  );

  assert.deepEqual(
    bulletOptions(
      {
        options: [
          "Built the order module's backend APIs in Node.js",
          "Worked extensively on all of the backend APIs for the order management module using Node.js and Express",
        ],
      },
      { original, mode: "shorten" }
    ),
    ["Built the order module's backend APIs in Node.js"]
  );
});

test("add impact keeps the original's numbers and turns invented ones into [X] for the user to fill in", () => {
  assert.deepEqual(
    bulletOptions(
      { options: ["Cut response time by 35% for 12 endpoints", "Served 1,200 daily users across 12 endpoints"] },
      { original: "Improved response time for 12 endpoints", mode: "impact" }
    ),
    ["Cut response time by [X]% for 12 endpoints", "Served [X] daily users across 12 endpoints"]
  );
});

test("a reply with no usable rewrite is refused, so the next model gets a turn", () => {
  const original = "Built APIs in Node.js";

  for (const parsed of [
    {},
    { options: [] },
    { options: ["", "   ", 42] },
    { options: ["Built APIs in Node.js"] },
    { options: ["Built 40 APIs in Node.js"] },
  ]) {
    assert.throws(() => bulletOptions(parsed, { original, mode: "improve" }), /usable/, JSON.stringify(parsed));
  }
});

test("section options keep their lines, drop invented numbers, and accept a single improved text", () => {
  const source = "Built 12 REST APIs\nWrote tests with Jest";

  assert.deepEqual(
    sectionOptions(
      {
        options: [
          "• Built 12 REST APIs in Node.js\n• Wrote Jest tests for the payments service",
          "• Built 12 APIs, cutting latency by 30%\n• Wrote tests",
        ],
      },
      { source }
    ),
    ["• Built 12 REST APIs in Node.js\n• Wrote Jest tests for the payments service"]
  );

  assert.deepEqual(sectionOptions({ improved: "Backend developer who builds REST APIs." }, { source }), [
    "Backend developer who builds REST APIs.",
  ]);

  assert.throws(() => sectionOptions({ options: ["Led 5 teams"] }, { source }), /usable/);
});

test("tips are short strings, at most three", () => {
  assert.deepEqual(tipsFrom({ tips: ["Add a metric", "", 42, "Name the tools", "Keep it short", "Extra"] }), [
    "Add a metric",
    "Name the tools",
    "Keep it short",
  ]);
  assert.deepEqual(tipsFrom({}), []);
});
