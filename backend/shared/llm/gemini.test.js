import { test } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";

import { createGeminiModel } from "./gemini.js";
import { classifyLlmError } from "./errors.js";

/** A throwaway HTTP server standing in for the Gemini API. */
const startServer = async (handler) => {
  const requests = [];

  const server = http.createServer(async (req, res) => {
    let raw = "";
    for await (const chunk of req) raw += chunk;

    const request = { url: req.url, headers: req.headers, body: raw ? JSON.parse(raw) : undefined };
    requests.push(request);

    await handler(request, res, requests.length);
  });

  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));

  return {
    baseUrl: `http://127.0.0.1:${server.address().port}`,
    requests,
    close: () =>
      new Promise((resolve) => {
        server.closeAllConnections();
        server.close(resolve);
      }),
  };
};

const reply = (res, status, body) => {
  res.writeHead(status, { "Content-Type": "application/json" });
  res.end(JSON.stringify(body));
};

const okBody = (parts) => ({
  candidates: [{ content: { role: "model", parts }, finishReason: "STOP" }],
  usageMetadata: { promptTokenCount: 10, candidatesTokenCount: 5, thoughtsTokenCount: 0 },
  modelVersion: "gemini-test",
});

const rejectionOf = async (promise) => {
  try {
    await promise;
  } catch (error) {
    return error;
  }
  assert.fail("expected the call to reject");
};

test("sends system instruction, roles, JSON mode, thinking level and the key header", async (t) => {
  const server = await startServer((_request, res) => reply(res, 200, okBody([{ text: '{"ok":true}' }])));
  t.after(server.close);

  const model = createGeminiModel({
    apiKey: "test-key",
    model: "gemini-test",
    baseUrl: server.baseUrl,
    temperature: 0.3,
    maxOutputTokens: 123,
    thinkingLevel: "minimal",
  });

  const result = await model.invoke(
    [
      { role: "system", content: "rules" },
      { role: "user", content: "q1" },
      { role: "assistant", content: "a1" },
      { role: "user", content: "q2" },
    ],
    { json: true }
  );

  const [request] = server.requests;

  assert.equal(request.url, "/v1beta/models/gemini-test:generateContent");
  assert.equal(request.headers["x-goog-api-key"], "test-key");
  assert.equal(request.body.systemInstruction.parts[0].text, "rules");
  assert.deepEqual(
    request.body.contents.map((content) => content.role),
    ["user", "model", "user"]
  );
  assert.deepEqual(request.body.generationConfig, {
    temperature: 0.3,
    maxOutputTokens: 123,
    responseMimeType: "application/json",
    thinkingConfig: { thinkingLevel: "minimal" },
  });

  assert.equal(result.content, '{"ok":true}');
  assert.equal(result.usage.outputTokens, 5);
  assert.equal(model.provider, "gemini");
  assert.equal(model.model, "gemini-test");
});

test("joins text parts and skips thought parts", async (t) => {
  const server = await startServer((_request, res) =>
    reply(res, 200, okBody([{ text: "let me think", thought: true }, { text: '{"a":' }, { text: "1}" }]))
  );
  t.after(server.close);

  const model = createGeminiModel({ apiKey: "k", model: "m", baseUrl: server.baseUrl });
  const result = await model.invoke([{ role: "user", content: "q" }]);

  assert.equal(result.content, '{"a":1}');
});

test("omits JSON mode without json and omits thinking when it is off", async (t) => {
  const server = await startServer((_request, res) => reply(res, 200, okBody([{ text: "hi" }])));
  t.after(server.close);

  const model = createGeminiModel({ apiKey: "k", model: "m", baseUrl: server.baseUrl, thinkingLevel: "off" });
  await model.invoke([{ role: "user", content: "q" }]);

  const config = server.requests[0].body.generationConfig;
  assert.equal(config.responseMimeType, undefined);
  assert.equal(config.thinkingConfig, undefined);
});

test("a system-only prompt is sent as user content", async (t) => {
  const server = await startServer((_request, res) => reply(res, 200, okBody([{ text: "hi" }])));
  t.after(server.close);

  const model = createGeminiModel({ apiKey: "k", model: "m", baseUrl: server.baseUrl });
  await model.invoke([{ role: "system", content: "only rules" }]);

  const body = server.requests[0].body;
  assert.equal(body.systemInstruction, undefined);
  assert.equal(body.contents[0].parts[0].text, "only rules");
});

const quietLog = { warn() {} };

const thinkingRejected = (res) =>
  reply(res, 400, {
    error: {
      code: 400,
      status: "INVALID_ARGUMENT",
      message: "Thinking level MINIMAL is not supported for this model.",
    },
  });

test("a rejected thinking level falls back to a zero thinking budget, and that is remembered", async (t) => {
  const server = await startServer((request, res) =>
    request.body.generationConfig.thinkingConfig?.thinkingLevel
      ? thinkingRejected(res)
      : reply(res, 200, okBody([{ text: "fine" }]))
  );
  t.after(server.close);

  const model = createGeminiModel({ apiKey: "k", model: "m", baseUrl: server.baseUrl, thinkingLevel: "minimal", log: quietLog });

  assert.equal((await model.invoke([{ role: "user", content: "one" }])).content, "fine");
  assert.equal((await model.invoke([{ role: "user", content: "two" }])).content, "fine");

  assert.equal(server.requests.length, 3, "one retry for the first call, none for the second");
  assert.deepEqual(server.requests[2].body.generationConfig.thinkingConfig, { thinkingBudget: 0 });
});

test("a model that rejects every thinking setting is called without one", async (t) => {
  const server = await startServer((request, res) =>
    request.body.generationConfig.thinkingConfig ? thinkingRejected(res) : reply(res, 200, okBody([{ text: "fine" }]))
  );
  t.after(server.close);

  const model = createGeminiModel({ apiKey: "k", model: "m", baseUrl: server.baseUrl, thinkingLevel: "minimal", log: quietLog });

  assert.equal((await model.invoke([{ role: "user", content: "one" }])).content, "fine");
  assert.equal((await model.invoke([{ role: "user", content: "two" }])).content, "fine");

  assert.equal(server.requests.length, 4, "two retries for the first call, none for the second");
  assert.equal(server.requests[3].body.generationConfig.thinkingConfig, undefined);
});

test("a quota error carries the RetryInfo delay", async (t) => {
  const server = await startServer((_request, res) =>
    reply(res, 429, {
      error: {
        code: 429,
        status: "RESOURCE_EXHAUSTED",
        message: "Quota exceeded",
        details: [{ "@type": "type.googleapis.com/google.rpc.RetryInfo", retryDelay: "37s" }],
      },
    })
  );
  t.after(server.close);

  const model = createGeminiModel({ apiKey: "k", model: "m", baseUrl: server.baseUrl });
  const error = await rejectionOf(model.invoke([{ role: "user", content: "q" }]));

  const failure = classifyLlmError(error);
  assert.equal(failure.kind, "rate_limit");
  assert.equal(failure.retryAfter, 37);
});

test("an invalid API key is an auth failure, and a retired model is a model failure", async (t) => {
  const server = await startServer((request, res) => {
    if (request.url.includes("retired")) {
      return reply(res, 404, { error: { code: 404, status: "NOT_FOUND", message: "no longer available" } });
    }

    return reply(res, 400, {
      error: {
        code: 400,
        status: "INVALID_ARGUMENT",
        message: "API key not valid. Please pass a valid API key.",
        details: [{ "@type": "type.googleapis.com/google.rpc.ErrorInfo", reason: "API_KEY_INVALID" }],
      },
    });
  });
  t.after(server.close);

  const badKey = createGeminiModel({ apiKey: "nope", model: "m", baseUrl: server.baseUrl });
  const retired = createGeminiModel({ apiKey: "k", model: "retired", baseUrl: server.baseUrl });

  assert.equal(classifyLlmError(await rejectionOf(badKey.invoke([{ role: "user", content: "q" }]))).kind, "auth");
  assert.equal(classifyLlmError(await rejectionOf(retired.invoke([{ role: "user", content: "q" }]))).kind, "model");
  assert.equal(server.requests.length, 2, "an auth error must not trigger the thinking retry");
});

test("a blocked prompt is bad output", async (t) => {
  const server = await startServer((_request, res) => reply(res, 200, { promptFeedback: { blockReason: "SAFETY" } }));
  t.after(server.close);

  const model = createGeminiModel({ apiKey: "k", model: "m", baseUrl: server.baseUrl });
  const error = await rejectionOf(model.invoke([{ role: "user", content: "q" }]));

  assert.equal(classifyLlmError(error).kind, "bad_output");
  assert.match(error.message, /SAFETY/);
});

test("a server that never answers times out", async (t) => {
  const server = await startServer(() => {
    /* never respond */
  });
  t.after(server.close);

  const model = createGeminiModel({ apiKey: "k", model: "m", baseUrl: server.baseUrl, timeoutMs: 150 });
  const error = await rejectionOf(model.invoke([{ role: "user", content: "q" }]));

  assert.equal(classifyLlmError(error).kind, "timeout");
});
