import { test } from "node:test";
import assert from "node:assert/strict";

import { LlmError, classifyLlmError, finalAppError, parseRetryDelay } from "./errors.js";

test("Groq 429 with a retry-after header object", () => {
  const result = classifyLlmError({ status: 429, headers: { "retry-after": "12" }, message: "Rate limit" });
  assert.equal(result.kind, "rate_limit");
  assert.equal(result.retryAfter, 12);
});

test("Groq 429 with a Headers instance", () => {
  const result = classifyLlmError({ status: 429, headers: new Headers({ "retry-after": "3" }) });
  assert.equal(result.retryAfter, 3);
});

test("Groq 429 with the wait only in the message", () => {
  const error = { status: 429, error: { error: { message: "Limit reached. Please try again in 7.5s." } } };
  const result = classifyLlmError(error);
  assert.equal(result.kind, "rate_limit");
  assert.equal(result.retryAfter, 8);
});

test("Gemini errors carry their own status, retry delay and reason", () => {
  assert.deepEqual(
    pick(classifyLlmError(new LlmError("quota", { status: 429, retryAfter: 37 }))),
    { kind: "rate_limit", retryAfter: 37 }
  );
  assert.equal(classifyLlmError(new LlmError("bad key", { status: 400, reason: "API_KEY_INVALID" })).kind, "auth");
  assert.equal(classifyLlmError(new LlmError("empty reply", { kind: "bad_output" })).kind, "bad_output");
});

test("HTTP statuses map to failure kinds", () => {
  const kindOf = (status) => classifyLlmError({ status }).kind;

  assert.equal(kindOf(401), "auth");
  assert.equal(kindOf(403), "auth");
  assert.equal(kindOf(404), "model");
  assert.equal(kindOf(400), "bad_request");
  assert.equal(kindOf(413), "bad_request");
  assert.equal(kindOf(408), "timeout");
  assert.equal(kindOf(500), "unavailable");
  assert.equal(kindOf(503), "unavailable");
});

test("aborts are timeouts and status-less network failures are unavailable", () => {
  assert.equal(classifyLlmError({ name: "AbortError" }).kind, "timeout");
  assert.equal(classifyLlmError({ name: "TimeoutError" }).kind, "timeout");
  assert.equal(classifyLlmError(new TypeError("fetch failed")).kind, "unavailable");
});

test("parseRetryDelay reads Google's duration strings", () => {
  assert.equal(parseRetryDelay("37s"), 37);
  assert.equal(parseRetryDelay("1.5s"), 2);
  assert.equal(parseRetryDelay(undefined), undefined);
});

test("finalAppError prefers a retryable rate limit with the shortest wait", () => {
  const error = finalAppError([
    { kind: "rate_limit", retryAfter: 30 },
    { kind: "auth" },
    { kind: "rate_limit", retryAfter: 12 },
  ]);

  assert.equal(error.statusCode, 429);
  assert.equal(error.code, "LLM_RATE_LIMITED");
  assert.equal(error.retryAfter, 12);
  assert.match(error.message, /12 seconds/);
});

test("finalAppError ranks unavailable over bad output over configuration problems", () => {
  assert.equal(finalAppError([{ kind: "model" }, { kind: "unavailable" }]).code, "LLM_UNAVAILABLE");
  assert.equal(finalAppError([{ kind: "auth" }, { kind: "bad_output" }]).statusCode, 502);
  assert.equal(finalAppError([{ kind: "model" }]).code, "LLM_MODEL_UNAVAILABLE");
  assert.equal(finalAppError([{ kind: "auth" }]).code, "LLM_AUTH_FAILED");
});

test("finalAppError errors are safe to show in production", () => {
  const error = finalAppError([{ kind: "unavailable" }]);
  assert.equal(error.expected, true);
  assert.equal(error.statusCode, 503);
});

const pick = ({ kind, retryAfter }) => ({ kind, retryAfter });
