import { test } from "node:test";
import assert from "node:assert/strict";

import { extractJson } from "./json.js";

test("parses a bare JSON object", () => {
  assert.deepEqual(extractJson('{"ok":true}'), { ok: true });
});

test("strips markdown code fences", () => {
  assert.deepEqual(extractJson('```json\n{"score": 82}\n```'), { score: 82 });
});

test("finds an object surrounded by prose", () => {
  assert.deepEqual(extractJson('Sure! Here it is: {"a":1} (hope that helps [x])'), { a: 1 });
});

test("finds a top-level array surrounded by prose", () => {
  assert.deepEqual(extractJson('Questions:\n[{"q":"one"},{"q":"two"}]\nGood luck.'), [
    { q: "one" },
    { q: "two" },
  ]);
});

test("throws on text with no JSON in it", () => {
  assert.throws(() => extractJson("I cannot help with that."), SyntaxError);
});

test("throws on empty or non-string input", () => {
  assert.throws(() => extractJson(""), SyntaxError);
  assert.throws(() => extractJson(undefined), SyntaxError);
});
