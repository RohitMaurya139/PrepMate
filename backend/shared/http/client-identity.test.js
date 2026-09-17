import { test } from "node:test";
import assert from "node:assert/strict";

import { rateLimitIdentity } from "./client-identity.js";

test("a signed-in user is limited per account", () => {
  assert.equal(rateLimitIdentity({ user: { userId: "user-1" }, ip: "10.0.0.1" }), "user-1");
});

test("an anonymous request uses req.ip, never a client-supplied X-Forwarded-For", () => {
  const req = {
    ip: "10.0.0.1",
    headers: { "x-forwarded-for": "6.6.6.6, 10.0.0.1" },
    app: { get: () => 1 },
  };

  assert.equal(rateLimitIdentity(req), "10.0.0.1");
});

test("falls back to the socket address, then to a shared bucket", () => {
  assert.equal(rateLimitIdentity({ socket: { remoteAddress: "127.0.0.1" } }), "127.0.0.1");
  assert.equal(rateLimitIdentity({}), "unknown");
});
