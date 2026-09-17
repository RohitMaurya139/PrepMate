import { test } from "node:test";
import assert from "node:assert/strict";

import { activeRenders, launchOptionsFrom, renderPdf } from "./browser.js";

test("an explicit Chromium path wins, then a channel; production otherwise uses the bundled headless shell", () => {
  assert.equal(launchOptionsFrom({ PDF_CHROMIUM_PATH: "/usr/bin/chromium", NODE_ENV: "production" }).executablePath, "/usr/bin/chromium");
  assert.equal(launchOptionsFrom({ PDF_CHROMIUM_PATH: "/usr/bin/chromium" }).channel, undefined);

  assert.equal(launchOptionsFrom({ NODE_ENV: "development" }).channel, "chrome", "local development uses the installed Chrome");
  assert.equal(launchOptionsFrom({ PDF_CHROMIUM_CHANNEL: "msedge", NODE_ENV: "production" }).channel, "msedge");

  const production = launchOptionsFrom({ NODE_ENV: "production" });
  assert.equal(production.channel, undefined);
  assert.equal(production.executablePath, undefined);
  assert.equal(production.headless, true);
});

test("the browser runs with a minimal environment, never the service's secrets", () => {
  const { env } = launchOptionsFrom({
    NODE_ENV: "production",
    MONGODB_URL: "mongodb://user:secret@db",
    GROQ_API_KEY: "gsk_secret",
    INTERNAL_API_SECRET: "internal",
    PATH: "/usr/bin",
    HOME: "/home/node",
    TMPDIR: "/tmp",
  });

  assert.deepEqual(env, { PATH: "/usr/bin", HOME: "/home/node", TMPDIR: "/tmp" });
});

test("the renderer is sandboxed unless it is explicitly switched off", () => {
  // JavaScript is already off and the network blocked, but this is the one
  // component that parses markup shaped by user input.
  assert.equal(launchOptionsFrom({ NODE_ENV: "production" }).chromiumSandbox, true);
  assert.equal(launchOptionsFrom({}).chromiumSandbox, true);

  assert.equal(launchOptionsFrom({ PDF_CHROMIUM_SANDBOX: "false" }).chromiumSandbox, false);
  assert.equal(launchOptionsFrom({ PDF_CHROMIUM_SANDBOX: "FALSE" }).chromiumSandbox, false);

  // Anything else is not an opt-out: a stray value must not disarm it.
  assert.equal(launchOptionsFrom({ PDF_CHROMIUM_SANDBOX: "0" }).chromiumSandbox, true);
  assert.equal(launchOptionsFrom({ PDF_CHROMIUM_SANDBOX: "" }).chromiumSandbox, true);
});

/** A browser whose newContext fails, which is what stranded the render counter. */
const brokenBrowser = { newContext: async () => { throw new Error("target closed"); } };

test("a context that cannot be opened still releases the render slot", async () => {
  // `active += 1` used to sit outside the try, so this path never decremented
  // it -- and recycleIfDue refuses to replace a browser while active > 0, so
  // one failure pinned that Chromium for the life of the process.
  const before = activeRenders();

  await assert.rejects(renderPdf("<html></html>", { openBrowser: async () => brokenBrowser }), /target closed/);

  assert.equal(activeRenders(), before, "the render slot was not released");
});

test("a browser that cannot start is a 503, and takes no render slot", async () => {
  const before = activeRenders();

  await assert.rejects(
    renderPdf("<html></html>", { openBrowser: async () => { throw new Error("no executable"); } }),
    (error) => error.statusCode === 503 && error.code === "PDF_UNAVAILABLE"
  );

  assert.equal(activeRenders(), before);
});
