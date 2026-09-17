import { test } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";

import { createGeminiModel } from "./gemini.js";

/** A throwaway HTTP server standing in for the Gemini API (same shape as gemini.test.js). */
const startServer = async (handler) => {
  const requests = [];

  const server = http.createServer(async (req, res) => {
    let raw = "";
    for await (const chunk of req) raw += chunk;

    requests.push({ url: req.url, body: raw ? JSON.parse(raw) : undefined });
    await handler(res, requests.length);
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

const ok = { candidates: [{ content: { role: "model", parts: [{ text: '{"ok":true}' }] }, finishReason: "STOP" }] };

const quiet = { log() {}, warn() {} };

const SCHEMA = {
  name: "thing",
  schema: { type: "object", properties: { ok: { type: "boolean" } }, required: ["ok"] },
};

const modelFor = (server) =>
  createGeminiModel({ apiKey: "test-key", model: "gemini-test", baseUrl: server.baseUrl, thinkingLevel: "off", log: quiet });

test("a JSON call with a schema sends it as responseJsonSchema", async (t) => {
  const server = await startServer((res) => reply(res, 200, ok));
  t.after(server.close);

  await modelFor(server).invoke([{ role: "user", content: "q" }], { json: true, schema: SCHEMA });

  const config = server.requests[0].body.generationConfig;
  assert.equal(config.responseMimeType, "application/json");
  assert.deepEqual(config.responseJsonSchema, SCHEMA.schema);
});

test("a schema is ignored when the call is not in JSON mode", async (t) => {
  const server = await startServer((res) => reply(res, 200, ok));
  t.after(server.close);

  await modelFor(server).invoke([{ role: "user", content: "q" }], { schema: SCHEMA });

  assert.equal(server.requests[0].body.generationConfig.responseJsonSchema, undefined);
});

test("a rejected schema is retried once in plain JSON mode and not sent again", async (t) => {
  const server = await startServer((res, count) =>
    count === 1
      ? reply(res, 400, {
          error: {
            code: 400,
            status: "INVALID_ARGUMENT",
            message: 'Invalid JSON payload received. Unknown name "responseJsonSchema" at \'generation_config\': Cannot find field.',
          },
        })
      : reply(res, 200, ok)
  );
  t.after(server.close);

  const model = modelFor(server);

  assert.equal((await model.invoke([{ role: "user", content: "one" }], { json: true, schema: SCHEMA })).content, '{"ok":true}');
  assert.equal((await model.invoke([{ role: "user", content: "two" }], { json: true, schema: SCHEMA })).content, '{"ok":true}');

  assert.equal(server.requests.length, 3, "one retry for the first call, none for the second");
  assert.ok(server.requests[0].body.generationConfig.responseJsonSchema);
  assert.equal(server.requests[1].body.generationConfig.responseJsonSchema, undefined);
  assert.equal(server.requests[2].body.generationConfig.responseJsonSchema, undefined);
  assert.equal(server.requests[2].body.generationConfig.responseMimeType, "application/json");
  assert.ok(
    server.requests[2].body.systemInstruction.parts[0].text.includes(JSON.stringify(SCHEMA.schema)),
    "a call in plain JSON mode carries the schema in its instructions"
  );
});

test("a 400 unrelated to the schema is not retried", async (t) => {
  const server = await startServer((res) =>
    reply(res, 400, {
      error: {
        code: 400,
        status: "INVALID_ARGUMENT",
        message: "API key not valid. Please pass a valid API key.",
        details: [{ "@type": "type.googleapis.com/google.rpc.ErrorInfo", reason: "API_KEY_INVALID" }],
      },
    })
  );
  t.after(server.close);

  await assert.rejects(modelFor(server).invoke([{ role: "user", content: "q" }], { json: true, schema: SCHEMA }));
  assert.equal(server.requests.length, 1);
});

const bareInvalidArgument = { error: { code: 400, status: "INVALID_ARGUMENT", message: "Request contains an invalid argument." } };

test("a bare INVALID_ARGUMENT on a schema call is retried with the schema in the instructions instead", async (t) => {
  // Live gemini-3.6-flash and gemini-flash-latest answered the resume profile schema this way.
  const server = await startServer((res, count) => (count === 1 ? reply(res, 400, bareInvalidArgument) : reply(res, 200, ok)));
  t.after(server.close);

  const messages = [
    { role: "system", content: "Read the resume." },
    { role: "user", content: "q" },
  ];

  assert.equal((await modelFor(server).invoke(messages, { json: true, schema: SCHEMA })).content, '{"ok":true}');
  assert.equal(server.requests.length, 2);

  const [first, retry] = server.requests.map((request) => request.body);
  assert.equal(first.systemInstruction.parts[0].text, "Read the resume.", "a call sending the schema as a setting is not padded");
  assert.equal(retry.generationConfig.responseJsonSchema, undefined);
  assert.equal(retry.generationConfig.responseMimeType, "application/json");
  assert.ok(retry.systemInstruction.parts[0].text.startsWith("Read the resume.\n\n"), "the caller's prompt comes first");
  assert.ok(retry.systemInstruction.parts[0].text.includes(JSON.stringify(SCHEMA.schema)));
});

test("a schema blamed for a 400 is sent again when the call fails without it too", async (t) => {
  const server = await startServer((res) => reply(res, 400, bareInvalidArgument));
  t.after(server.close);

  const model = modelFor(server);

  await assert.rejects(model.invoke([{ role: "user", content: "one" }], { json: true, schema: SCHEMA }));
  await assert.rejects(model.invoke([{ role: "user", content: "two" }], { json: true, schema: SCHEMA }));

  assert.equal(server.requests.length, 4, "each call tries the schema once, then once without it");
  assert.deepEqual(server.requests[2].body.generationConfig.responseJsonSchema, SCHEMA.schema);
});
