import { test } from "node:test";
import assert from "node:assert/strict";

import { AppError, aiResultInvalid, errorHandler, isStoredShapeError, keepAliveTimeouts } from "./http.js";

/** Run the error handler against a minimal Express-like response. */
const respond = (error) => {
  const res = {
    statusCode: 0,
    headers: {},
    body: null,
    status(code) {
      this.statusCode = code;
      return this;
    },
    setHeader(name, value) {
      this.headers[name] = value;
    },
    json(body) {
      this.body = body;
      return this;
    },
  };

  errorHandler("test")(error, { method: "GET", originalUrl: "/x" }, res, () => {});

  return res;
};

const namedError = (name, message, extra = {}) => Object.assign(new Error(message), { name, ...extra });

const quiet = (t) => {
  t.mock.method(console, "warn", () => {});
  t.mock.method(console, "error", () => {});
};

test("a malformed id is a 400 that names no model, path or value", (t) => {
  quiet(t);

  const res = respond(
    namedError(
      "CastError",
      'Cast to ObjectId failed for value "not-an-id" (type string) at path "_id" for model "Roadmap"',
      { kind: "ObjectId" }
    )
  );

  assert.equal(res.statusCode, 400);
  assert.equal(res.body.message, "That id is not valid.");
  assert.doesNotMatch(JSON.stringify(res.body), /Cast to|Roadmap|not-an-id/);
});

test("other cast and validation failures are a generic 400", (t) => {
  quiet(t);

  const errors = [
    namedError("CastError", 'Cast to Number failed for value "high" at path "score"', { kind: "Number" }),
    namedError("ValidationError", "Resume validation failed: score: Path `score` is required."),
  ];

  for (const error of errors) {
    const res = respond(error);

    assert.equal(res.statusCode, 400);
    assert.equal(res.body.message, "Some of the data sent is invalid.");
  }
});

test("a duplicate key is a 409 without the index name, the value or the driver's code", (t) => {
  quiet(t);

  const res = respond(
    namedError(
      "MongoServerError",
      'E11000 duplicate key error collection: test.users index: email_1 dup key: { email: "a@b.c" }',
      { code: 11000 }
    )
  );

  assert.equal(res.statusCode, 409);
  assert.equal(res.body.message, "That record already exists.");
  assert.equal("code" in res.body, false);
});

test("our own errors keep their message and code", (t) => {
  quiet(t);

  const res = respond(new AppError("Not enough interview coins.", 403, "INSUFFICIENT_COINS"));

  assert.equal(res.statusCode, 403);
  assert.deepEqual(res.body, { success: false, message: "Not enough interview coins.", code: "INSUFFICIENT_COINS" });
});

test("an oversized body is a 413 even though body-parser sets its own status", (t) => {
  quiet(t);

  const res = respond(
    Object.assign(new Error("request entity too large"), { type: "entity.too.large", statusCode: 413, expose: true })
  );

  assert.equal(res.statusCode, 413);
  assert.equal(res.body.message, "The request is too large.");
});

test("unexpected failures are hidden in production", (t) => {
  quiet(t);

  const previous = process.env.NODE_ENV;
  process.env.NODE_ENV = "production";
  t.after(() => {
    if (previous === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = previous;
  });

  const res = respond(new TypeError("Cannot read properties of undefined (reading 'secret')"));

  assert.equal(res.statusCode, 500);
  assert.equal(res.body.message, "Something went wrong. Please try again.");
});

/** Set KEEP_ALIVE_TIMEOUT_MS for one test, restoring it afterwards. */
const withKeepAlive = (t, value) => {
  const previous = process.env.KEEP_ALIVE_TIMEOUT_MS;

  if (value === undefined) delete process.env.KEEP_ALIVE_TIMEOUT_MS;
  else process.env.KEEP_ALIVE_TIMEOUT_MS = value;

  t.after(() => {
    if (previous === undefined) delete process.env.KEEP_ALIVE_TIMEOUT_MS;
    else process.env.KEEP_ALIVE_TIMEOUT_MS = previous;
  });
};

test("keep-alive outlasts a default 60s ALB unless configured", (t) => {
  withKeepAlive(t, undefined);

  assert.deepEqual(keepAliveTimeouts(), { keepAliveTimeout: 65_000, headersTimeout: 70_000 });
});

test("keep-alive can be raised above a longer load balancer idle timeout", (t) => {
  withKeepAlive(t, "135000");

  // The headers timeout must stay above the keep-alive timeout.
  assert.deepEqual(keepAliveTimeouts(), { keepAliveTimeout: 135_000, headersTimeout: 140_000 });
});

test("an unreadable keep-alive value falls back to the default", (t) => {
  withKeepAlive(t, "soon");

  assert.equal(keepAliveTimeouts().keepAliveTimeout, 65_000);
});

test("a zero keep-alive is floored rather than closing every idle connection at once", (t) => {
  withKeepAlive(t, "0");

  assert.equal(keepAliveTimeouts().keepAliveTimeout, 1_000);
});

test("stored-shape errors are recognised, and the AI failure says whether coins came back", () => {
  assert.equal(isStoredShapeError(namedError("ValidationError", "x")), true);
  assert.equal(isStoredShapeError(namedError("CastError", "x")), true);
  assert.equal(isStoredShapeError(new Error("x")), false);

  assert.equal(aiResultInvalid().statusCode, 502);
  assert.equal(aiResultInvalid().code, "AI_RESULT_INVALID");
  assert.match(aiResultInvalid({ refunded: true }).message, /refunded/);
  assert.doesNotMatch(aiResultInvalid().message, /refunded/);
});
