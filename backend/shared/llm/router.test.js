import { test } from "node:test";
import assert from "node:assert/strict";

import { createLlmRouter } from "./router.js";

const quiet = { log() {}, warn() {} };

/**
 * A fake model that plays back one behaviour per call (the last one repeats).
 * A behaviour is a string (returned as content) or a function that returns
 * content or throws.
 */
const fakeModel = (provider, model, ...behaviours) => {
  const calls = [];

  return {
    provider,
    model,
    calls,
    invoke: async (messages, options) => {
      calls.push({ messages, options });
      const behaviour = behaviours.length > 1 ? behaviours.shift() : behaviours[0];
      return { content: typeof behaviour === "function" ? behaviour() : behaviour };
    },
  };
};

const rateLimited = (seconds) => () => {
  throw Object.assign(new Error("rate limited"), { status: 429, headers: { "retry-after": String(seconds) } });
};

const unauthorised = () => {
  throw Object.assign(new Error("bad key"), { status: 401 });
};

/** A controllable clock plus a sleep that advances it instead of waiting. */
const fakeTime = () => {
  const time = { now: 0, sleeps: [] };
  time.clock = () => time.now;
  time.sleep = async (ms) => {
    time.sleeps.push(ms);
    time.now += ms;
  };
  return time;
};

const routerFor = (models, options = {}) => {
  const time = options.time ?? fakeTime();

  return createLlmRouter({
    service: "test",
    models,
    now: time.clock,
    sleep: time.sleep,
    log: quiet,
    ...options,
  });
};

test("uses the primary model when it succeeds", async () => {
  const primary = fakeModel("groq", "a", '{"a":1}');
  const secondary = fakeModel("gemini", "b", '{"b":2}');

  const value = await routerFor([primary, secondary]).invokeJson("question");

  assert.deepEqual(value, { a: 1 });
  assert.equal(secondary.calls.length, 0);
});

test("falls back on a rate limit and skips the open circuit on the next call", async () => {
  const primary = fakeModel("groq", "a", rateLimited(30));
  const secondary = fakeModel("gemini", "b", '{"ok":true}');
  const router = routerFor([primary, secondary]);

  assert.deepEqual(await router.invokeJson("first"), { ok: true });
  assert.deepEqual(await router.invokeJson("second"), { ok: true });

  assert.equal(primary.calls.length, 1, "the rate-limited primary is skipped while its circuit is open");
  assert.equal(secondary.calls.length, 2);
});

test("the circuit closes again once the cooldown has passed", async () => {
  const time = fakeTime();
  const primary = fakeModel("groq", "a", rateLimited(30), '{"from":"primary"}');
  const secondary = fakeModel("gemini", "b", '{"from":"secondary"}');
  const router = routerFor([primary, secondary], { time });

  await router.invokeJson("first");
  time.now += 31_000;

  assert.deepEqual(await router.invokeJson("second"), { from: "primary" });
});

test("unparseable JSON moves on to the next model", async () => {
  const primary = fakeModel("groq", "a", "Sorry, I cannot produce JSON today.");
  const secondary = fakeModel("gemini", "b", '{"x":2}');

  assert.deepEqual(await routerFor([primary, secondary]).invokeJson("q"), { x: 2 });
});

test("a parse() rejection moves on to the next model", async () => {
  const primary = fakeModel("groq", "a", '{"questions":[]}');
  const secondary = fakeModel("gemini", "b", '{"questions":["one"]}');

  const parse = (value) => {
    if (!value.questions.length) throw new Error("no questions");
    return value.questions;
  };

  assert.deepEqual(await routerFor([primary, secondary]).invokeJson("q", { parse }), ["one"]);
});

test("waits out a rate limit that hits every model, then retries within the deadline", async () => {
  const time = fakeTime();
  const primary = fakeModel("groq", "a", rateLimited(1), '{"ok":1}');
  const secondary = fakeModel("gemini", "b", rateLimited(1), '{"ok":2}');

  const value = await routerFor([primary, secondary], { time }).invokeJson("q");

  assert.deepEqual(value, { ok: 1 });
  assert.equal(time.sleeps.length, 1);
  assert.ok(time.sleeps[0] >= 1000 && time.sleeps[0] <= 2000, `unexpected wait ${time.sleeps[0]}ms`);
});

test("gives up with a 429 when waiting would exceed the deadline", async () => {
  const time = fakeTime();
  const primary = fakeModel("groq", "a", rateLimited(60));
  const secondary = fakeModel("gemini", "b", rateLimited(90));

  await assert.rejects(
    routerFor([primary, secondary], { time, deadlineMs: 10_000 }).invokeJson("q"),
    (error) => error.statusCode === 429 && error.retryAfter === 60 && error.code === "LLM_RATE_LIMITED"
  );

  assert.equal(time.sleeps.length, 0);
});

test("a rate limit is surfaced over a configuration error", async () => {
  const primary = fakeModel("groq", "a", unauthorised);
  const secondary = fakeModel("gemini", "b", rateLimited(100));

  await assert.rejects(
    routerFor([primary, secondary], { deadlineMs: 5_000 }).invokeJson("q"),
    (error) => error.statusCode === 429
  );
});

test("bad output everywhere is a 502 without extra rounds", async () => {
  const primary = fakeModel("groq", "a", "nope");
  const secondary = fakeModel("gemini", "b", "still nope");

  await assert.rejects(
    routerFor([primary, secondary]).invokeJson("q"),
    (error) => error.statusCode === 502 && error.code === "LLM_BAD_OUTPUT"
  );

  assert.equal(primary.calls.length, 1);
  assert.equal(secondary.calls.length, 1);
});

test("a model is still tried when every circuit is open", async () => {
  const only = fakeModel("groq", "a", unauthorised, '{"ok":true}');
  const router = routerFor([only]);

  await assert.rejects(router.invokeJson("first"), (error) => error.code === "LLM_AUTH_FAILED");
  assert.deepEqual(await router.invokeJson("second"), { ok: true });
});

test("invoke returns raw content with the serving model, and forwards options", async () => {
  const primary = fakeModel("groq", "a", "plain text");
  const router = routerFor([primary], { deadlineMs: 50_000 });

  const result = await router.invoke([["system", "rules"], ["human", "hi"]]);

  assert.deepEqual(result, { content: "plain text", provider: "groq", model: "a" });
  assert.deepEqual(primary.calls[0].messages, [
    { role: "system", content: "rules" },
    { role: "user", content: "hi" },
  ]);
  assert.equal(primary.calls[0].options.json, false);
  assert.ok(primary.calls[0].options.timeoutMs <= 50_000);

  await router.invokeJson("q").catch(() => {});
  assert.equal(primary.calls[1].options.json, true);
});

test("invokeJson forwards an opt-in schema and can report the serving model", async () => {
  const primary = fakeModel("groq", "a", '{"ok":true}');
  const router = routerFor([primary]);
  const schema = { name: "thing", schema: { type: "object" } };

  assert.deepEqual(await router.invokeJson("q", { schema, meta: true }), { value: { ok: true }, provider: "groq", model: "a" });
  assert.equal(primary.calls[0].options.schema, schema);

  assert.deepEqual(await router.invokeJson("q"), { ok: true });
  assert.equal(primary.calls[1].options.schema, undefined, "calls without a schema pass none");
});

test("invokeJson forwards an opt-in reasoning effort to the adapter", async () => {
  const primary = fakeModel("groq", "a", '{"ok":true}');
  const router = routerFor([primary]);

  await router.invokeJson("q", { reasoningEffort: "low" });
  await router.invokeJson("q");

  assert.equal(primary.calls[0].options.reasoningEffort, "low");
  assert.equal(primary.calls[1].options.reasoningEffort, undefined);
});

test("describe lists the chain in order", () => {
  const router = routerFor([fakeModel("groq", "a", "x"), fakeModel("gemini", "b", "y")]);
  assert.equal(router.describe(), "groq:a -> gemini:b");
});
