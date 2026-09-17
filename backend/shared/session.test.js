import { test } from "node:test";
import assert from "node:assert/strict";

import { patchUserSessions, sessionKey, userSessionsKey } from "./session.js";

/** Just enough of ioredis for patchUserSessions, with SET's XX / KEEPTTL / EX semantics. */
const fakeRedis = ({ afterGet } = {}) => {
  const strings = new Map();
  const sets = new Map();

  const redis = {
    strings,
    sets,
    async smembers(key) {
      return [...(sets.get(key) ?? [])];
    },
    async srem(key, member) {
      sets.get(key)?.delete(member);
      return 1;
    },
    async get(key) {
      const value = strings.get(key)?.value ?? null;
      await afterGet?.(key, redis);
      return value;
    },
    async ttl(key) {
      return strings.has(key) ? strings.get(key).ttl : -2;
    },
    async set(key, value, ...options) {
      const flags = options.map((option) => String(option).toUpperCase());
      const existing = strings.get(key);

      if (flags.includes("XX") && !existing) return null;

      const exAt = flags.indexOf("EX");
      const ttl = exAt >= 0 ? Number(options[exAt + 1]) : flags.includes("KEEPTTL") && existing ? existing.ttl : -1;

      strings.set(key, { value, ttl });
      return "OK";
    },
  };

  return redis;
};

const seed = (redis, userId, sessionId, payload, ttl = 3600) => {
  redis.strings.set(sessionKey(sessionId), { value: JSON.stringify(payload), ttl });
  redis.sets.set(userSessionsKey(userId), new Set([sessionId]));
};

test("merges the patch into a live session and keeps that session's own expiry", async () => {
  const redis = fakeRedis();
  seed(redis, "u1", "s1", { userId: "u1", interviewCoin: 100 }, 1234);

  await patchUserSessions(redis, "u1", { interviewCoin: 70 });

  const stored = redis.strings.get(sessionKey("s1"));
  assert.deepEqual(JSON.parse(stored.value), { userId: "u1", interviewCoin: 70 });
  assert.equal(stored.ttl, 1234);
});

test("a session deleted by a logout in the middle of a patch is not brought back", async () => {
  // The logout lands after the patch has read the session but before it writes.
  const redis = fakeRedis({ afterGet: async (key, store) => store.strings.delete(key) });
  seed(redis, "u1", "s1", { userId: "u1", interviewCoin: 100 });

  await patchUserSessions(redis, "u1", { interviewCoin: 70 });

  assert.equal(redis.strings.has(sessionKey("s1")), false, "the logged-out session was recreated");
  assert.equal(redis.sets.get(userSessionsKey("u1")).has("s1"), false, "the dead session is still indexed");
});

test("an expired session is dropped from the user's index", async () => {
  const redis = fakeRedis();
  redis.sets.set(userSessionsKey("u1"), new Set(["gone"]));

  await patchUserSessions(redis, "u1", { interviewCoin: 1 });

  assert.equal(redis.sets.get(userSessionsKey("u1")).has("gone"), false);
});
