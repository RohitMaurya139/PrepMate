import { test } from "node:test";
import assert from "node:assert/strict";

import { mergeEnv } from "./load-env.mjs";

test("a blank value in an earlier file does not hide a real value in a later one", () => {
  const env = {};

  mergeEnv(env, { INTERNAL_API_SECRET: "", MONGODB_URL: "   " });
  mergeEnv(env, { INTERNAL_API_SECRET: "from-a-later-file", MONGODB_URL: "mongodb://later" });

  assert.equal(env.INTERNAL_API_SECRET, "from-a-later-file");
  assert.equal(env.MONGODB_URL, "mongodb://later");
});

test("a real value is never overwritten, so the shell and earlier files still win", () => {
  const env = { REDIS_URL: "redis://from-the-shell" };

  mergeEnv(env, { REDIS_URL: "redis://from-a-file", GROQ_MODEL: "first" });
  mergeEnv(env, { GROQ_MODEL: "second" });

  assert.equal(env.REDIS_URL, "redis://from-the-shell");
  assert.equal(env.GROQ_MODEL, "first");
});

test("blank values are never written at all", () => {
  const env = {};

  mergeEnv(env, { EMPTY: "", SPACES: "  " });

  assert.equal("EMPTY" in env, false);
  assert.equal("SPACES" in env, false);
});
