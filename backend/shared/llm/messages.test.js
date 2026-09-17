import { test } from "node:test";
import assert from "node:assert/strict";

import { contentToText, toChatMessages, toLangChainTuples, withSchemaInstructions } from "./messages.js";

test("a plain string becomes one user message", () => {
  assert.deepEqual(toChatMessages("hello"), [{ role: "user", content: "hello" }]);
});

test("LangChain-style tuples are normalised", () => {
  assert.deepEqual(
    toChatMessages([
      ["system", "be brief"],
      ["human", "hi"],
      ["ai", "hello"],
    ]),
    [
      { role: "system", content: "be brief" },
      { role: "user", content: "hi" },
      { role: "assistant", content: "hello" },
    ]
  );
});

test("role objects and LangChain message instances are normalised", () => {
  const systemMessage = { getType: () => "system", content: "rules" };
  const humanMessage = { _getType: () => "human", content: [{ type: "text", text: "resume text" }] };

  assert.deepEqual(toChatMessages([systemMessage, humanMessage, { role: "assistant", content: "ok" }]), [
    { role: "system", content: "rules" },
    { role: "user", content: "resume text" },
    { role: "assistant", content: "ok" },
  ]);
});

test("an unknown role is rejected", () => {
  assert.throws(() => toChatMessages([["tool", "x"]]), /Unsupported message role/);
});

test("contentToText flattens content blocks and tolerates empty content", () => {
  assert.equal(contentToText([{ type: "text", text: "a" }, "b", { type: "image_url" }]), "ab");
  assert.equal(contentToText(undefined), "");
});

test("toLangChainTuples maps roles back to LangChain names", () => {
  assert.deepEqual(
    toLangChainTuples([
      { role: "system", content: "s" },
      { role: "user", content: "u" },
      { role: "assistant", content: "a" },
    ]),
    [
      ["system", "s"],
      ["human", "u"],
      ["ai", "a"],
    ]
  );
});

test("withSchemaInstructions adds the schema to the system prompt, or adds a system prompt", () => {
  const schema = { name: "thing", schema: { type: "object", properties: { ok: { type: "boolean" } } } };
  const written = JSON.stringify(schema.schema);
  const input = [
    { role: "system", content: "rules" },
    { role: "user", content: "q" },
  ];

  const merged = withSchemaInstructions(input, schema);
  assert.equal(merged.length, 2);
  assert.ok(merged[0].content.startsWith("rules\n\n"));
  assert.ok(merged[0].content.endsWith(written));
  assert.deepEqual(merged[1], { role: "user", content: "q" });
  assert.equal(input[0].content, "rules", "the caller's messages are not changed");

  const added = withSchemaInstructions([{ role: "user", content: "q" }], schema);
  assert.equal(added.length, 2);
  assert.equal(added[0].role, "system");
  assert.ok(added[0].content.endsWith(written));
  assert.deepEqual(added[1], { role: "user", content: "q" });
});
