import { test } from "node:test";
import assert from "node:assert/strict";

import { createLlm } from "./index.js";

/** Only the variables createLlm reads for a Groq-only chain; restored after each test. */
const GROQ_ONLY = {
  LLM_PROVIDERS: "groq",
  GROQ_API_KEY: "test-key",
  GROQ_MODEL: "test-model",
  GEMINI_API_KEY: undefined,
  GOOGLE_API_KEY: undefined,
};

const setEnv = (values) => {
  for (const [key, value] of Object.entries(values)) {
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
};

const groqOnly = (t) => {
  const saved = Object.fromEntries(Object.keys(GROQ_ONLY).map((key) => [key, process.env[key]]));
  setEnv(GROQ_ONLY);
  t.after(() => setEnv(saved));
};

/** A stand-in for LangChain's ChatGroq: records call options and plays back one behaviour per call. */
const fakeChatGroq = (...behaviours) => {
  const calls = [];

  class FakeChatGroq {
    constructor(config) {
      this.config = config;
    }

    async invoke(messages, options) {
      calls.push({ messages, options });
      const behaviour = behaviours.length > 1 ? behaviours.shift() : behaviours[0];
      return typeof behaviour === "function" ? behaviour() : { content: behaviour };
    }
  }

  return { FakeChatGroq, calls };
};

const badRequest = (message) => () => {
  throw Object.assign(new Error(message), { status: 400 });
};

const SCHEMA = {
  name: "thing",
  schema: { type: "object", properties: { ok: { type: "boolean" } }, required: ["ok"], additionalProperties: false },
};

test("a schema call asks Groq for strict structured output", async (t) => {
  groqOnly(t);
  const { FakeChatGroq, calls } = fakeChatGroq('{"ok":true}');
  const llm = createLlm({ service: "test", ChatGroq: FakeChatGroq });

  assert.deepEqual(await llm.invokeJson("q", { schema: SCHEMA }), { ok: true });
  assert.deepEqual(calls[0].options.response_format, {
    type: "json_schema",
    json_schema: { name: "thing", strict: true, schema: SCHEMA.schema },
  });
});

test("a model that rejects the schema falls back to JSON mode, and the rejection is remembered", async (t) => {
  groqOnly(t);
  const { FakeChatGroq, calls } = fakeChatGroq(
    badRequest("response_format json_schema is not supported for this model"),
    '{"ok":true}',
    '{"ok":false}'
  );
  const llm = createLlm({ service: "test", ChatGroq: FakeChatGroq });

  assert.deepEqual(await llm.invokeJson("q", { schema: SCHEMA }), { ok: true });
  assert.deepEqual(calls.map((call) => call.options.response_format?.type), ["json_schema", "json_object"]);

  assert.deepEqual(await llm.invokeJson("q", { schema: SCHEMA }), { ok: false });
  assert.equal(calls[2].options.response_format.type, "json_object", "a rejected schema is not sent again");

  // JSON mode enforces no shape, so both JSON-mode calls carry the schema in a system message.
  assert.deepEqual(calls[0].messages, [["human", "q"]]);

  for (const call of calls.slice(1)) {
    assert.equal(call.messages.length, 2);
    assert.equal(call.messages[0][0], "system");
    assert.ok(call.messages[0][1].includes(JSON.stringify(SCHEMA.schema)));
    assert.deepEqual(call.messages[1], ["human", "q"]);
  }
});

test("a 400 unrelated to the schema is left to the router instead of retried in JSON mode", async (t) => {
  groqOnly(t);
  const { FakeChatGroq, calls } = fakeChatGroq(badRequest("Please reduce the length of the messages"));
  const llm = createLlm({ service: "test", ChatGroq: FakeChatGroq });

  await assert.rejects(llm.invokeJson("q", { schema: SCHEMA }), (error) => error.code === "LLM_REQUEST_REJECTED");
  assert.equal(calls.length, 1);
});

test("JSON calls without a schema keep today's behaviour and send no response_format", async (t) => {
  groqOnly(t);
  const { FakeChatGroq, calls } = fakeChatGroq('{"ok":true}');
  const llm = createLlm({ service: "test", ChatGroq: FakeChatGroq });

  assert.deepEqual(await llm.invokeJson("q"), { ok: true });
  assert.equal(calls[0].options.response_format, undefined);
  assert.ok(calls[0].options.signal, "the timeout signal is still passed");
});

test("reasoning effort is sent only when a call asks for it, to a gpt-oss model", async (t) => {
  groqOnly(t);
  process.env.GROQ_MODEL = "openai/gpt-oss-120b";

  const { FakeChatGroq, calls } = fakeChatGroq('{"ok":true}');
  const llm = createLlm({ service: "test", ChatGroq: FakeChatGroq });

  await llm.invokeJson("q", { reasoningEffort: "low" });
  await llm.invokeJson("q");

  assert.equal(calls[0].options.reasoning_effort, "low");
  assert.equal(calls[1].options.reasoning_effort, undefined);
});

test("models that don't take a reasoning effort never receive one", async (t) => {
  groqOnly(t);
  const { FakeChatGroq, calls } = fakeChatGroq('{"ok":true}');
  const llm = createLlm({ service: "test", ChatGroq: FakeChatGroq });

  await llm.invokeJson("q", { reasoningEffort: "low" });

  assert.equal(calls[0].options.reasoning_effort, undefined);
});

test("maxTokensFromEnv: false pins the output budget, ignoring GROQ_MAX_TOKENS", (t) => {
  groqOnly(t);

  const saved = process.env.GROQ_MAX_TOKENS;
  process.env.GROQ_MAX_TOKENS = "1000";
  t.after(() => setEnv({ GROQ_MAX_TOKENS: saved }));

  const configs = [];

  class RecordingChatGroq {
    constructor(config) {
      configs.push(config);
    }
  }

  createLlm({ service: "test", ChatGroq: RecordingChatGroq, maxTokens: 8000, maxTokensFromEnv: false });
  createLlm({ service: "test", ChatGroq: RecordingChatGroq, maxTokens: 8000 });

  assert.deepEqual(configs.map((config) => config.maxTokens), [8000, 1000]);
});
