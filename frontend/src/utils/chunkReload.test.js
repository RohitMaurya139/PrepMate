import { test } from "node:test";
import assert from "node:assert/strict";

import { RELOAD_WINDOW_MS, isChunkLoadError, reloadOnce } from "./chunkReload.js";

const memoryStorage = () => {
  const data = new Map();

  return {
    getItem: (key) => (data.has(key) ? data.get(key) : null),
    setItem: (key, value) => data.set(key, String(value)),
  };
};

test("the chunk errors of every major browser and of Vite are recognised", () => {
  const messages = [
    "Failed to fetch dynamically imported module: https://app.example/assets/Roadmap-BIK2TFew.js",
    "error loading dynamically imported module: https://app.example/assets/Roadmap-BIK2TFew.js",
    "Importing a module script failed.",
    "Unable to preload CSS for /assets/Dashboard-Dq6Xom4z.css",
  ];

  for (const message of messages) {
    assert.equal(isChunkLoadError(new TypeError(message)), true, message);
  }

  assert.equal(isChunkLoadError(Object.assign(new Error("x"), { name: "ChunkLoadError" })), true);
});

test("ordinary errors are not mistaken for a missing chunk", () => {
  assert.equal(isChunkLoadError(new TypeError("Cannot read properties of null (reading 'skills')")), false);
  assert.equal(isChunkLoadError(new Error("Request failed with status code 500")), false);
  assert.equal(isChunkLoadError(null), false);
  assert.equal(isChunkLoadError(undefined), false);
});

test("the first missing chunk reloads the page", () => {
  let reloads = 0;
  const storage = memoryStorage();

  assert.equal(reloadOnce({ storage, reload: () => (reloads += 1), now: 1_000_000 }), true);
  assert.equal(reloads, 1);
});

test("a chunk still missing right after the reload shows an error instead of reloading again", () => {
  let reloads = 0;
  const storage = memoryStorage();

  reloadOnce({ storage, reload: () => (reloads += 1), now: 1_000_000 });

  assert.equal(reloadOnce({ storage, reload: () => (reloads += 1), now: 1_000_000 + 5_000 }), false);
  assert.equal(reloads, 1);
});

test("a later deploy can reload the same tab again", () => {
  let reloads = 0;
  const storage = memoryStorage();

  reloadOnce({ storage, reload: () => (reloads += 1), now: 1_000_000 });

  assert.equal(reloadOnce({ storage, reload: () => (reloads += 1), now: 1_000_000 + RELOAD_WINDOW_MS }), true);
  assert.equal(reloads, 2);
});

test("without usable storage a loop can't be ruled out, so it never reloads by itself", () => {
  let reloads = 0;
  const reload = () => (reloads += 1);

  const throwing = {
    getItem: () => {
      throw new Error("SecurityError");
    },
    setItem: () => {},
  };

  assert.equal(reloadOnce({ storage: throwing, reload, now: 1 }), false);
  assert.equal(reloadOnce({ storage: null, reload, now: 1 }), false);
  assert.equal(reloads, 0);
});
