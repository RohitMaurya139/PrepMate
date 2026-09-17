/**
 * The headless Chromium that prints resume PDFs, started on first use.
 *
 * Each render gets a fresh context with JavaScript off, no network and no
 * service workers, and every request it tries to make is aborted. The browser
 * runs with a minimal environment, so none of the service's secrets reach it.
 * It is relaunched if it dies, recycled after RECYCLE_AFTER renders, and closed
 * when the service shuts down.
 */

import { chromium } from "playwright-core";

import { AppError } from "../../../../shared/http/http.js";

/** What Chromium needs to start on Linux, macOS and Windows; nothing else is passed on. */
const ENVIRONMENT = [
  "PATH",
  "HOME",
  "TMPDIR",
  "TMP",
  "TEMP",
  "LANG",
  "LC_ALL",
  "SystemRoot",
  "SYSTEMROOT",
  "windir",
  "LOCALAPPDATA",
  "APPDATA",
  "USERPROFILE",
  "ProgramFiles",
  "ProgramFiles(x86)",
  "PLAYWRIGHT_BROWSERS_PATH",
  "FONTCONFIG_PATH",
  "XDG_CONFIG_HOME",
  "XDG_CACHE_HOME",
];

const RECYCLE_AFTER = 500;
const RENDER_TIMEOUT_MS = 20_000;

/**
 * PDF_CHROMIUM_PATH (an executable) wins, then PDF_CHROMIUM_CHANNEL. Outside
 * production the locally installed Chrome is used; in production, the headless
 * shell installed with playwright-core (see the Dockerfile).
 */
export const launchOptionsFrom = (env = process.env) => {
  const options = {
    headless: true,
    env: Object.fromEntries(ENVIRONMENT.filter((key) => typeof env[key] === "string").map((key) => [key, env[key]])),
    args: ["--disable-dev-shm-usage", "--disable-extensions", "--disable-background-networking", "--no-first-run"],

    // Defence in depth around the one component that parses attacker-influenced
    // markup. JavaScript is already off and the network is blocked, so this
    // guards against a bug in Chromium's own HTML/CSS parsing.
    //
    // A container usually needs unprivileged user namespaces for this to work;
    // if PDFs come back 503 with a launch failure there, give the task that
    // capability rather than leaving the renderer unsandboxed. The escape hatch
    // is PDF_CHROMIUM_SANDBOX=false, and a 503 falls back to the browser's own
    // print dialog, so a misconfigured deploy degrades rather than breaks.
    chromiumSandbox: String(env.PDF_CHROMIUM_SANDBOX ?? "").toLowerCase() !== "false",
  };

  if (env.PDF_CHROMIUM_PATH) return { ...options, executablePath: env.PDF_CHROMIUM_PATH };

  const channel = env.PDF_CHROMIUM_CHANNEL || (env.NODE_ENV === "production" ? undefined : "chrome");

  return channel ? { ...options, channel } : options;
};

const unavailable = () =>
  new AppError("PDF downloads aren't available right now. Use Print to save a PDF instead.", 503, "PDF_UNAVAILABLE");

let browserPromise = null;
let rendersSinceLaunch = 0;
let active = 0;

const launch = () => {
  browserPromise ??= chromium
    .launch(launchOptionsFrom())
    .then((browser) => {
      browser.on("disconnected", () => {
        browserPromise = null;
      });

      return browser;
    })
    .catch((error) => {
      browserPromise = null;
      throw error;
    });

  return browserPromise;
};

const withTimeout = (promise, ms) => {
  let timer;

  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new AppError("The PDF took too long to make. Please try again.", 503, "PDF_TIMEOUT")), ms);
  });

  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
};

/** Replace the browser once it has printed many PDFs and nothing is rendering on it. */
const recycleIfDue = () => {
  if (rendersSinceLaunch < RECYCLE_AFTER || active > 0 || !browserPromise) return;

  const old = browserPromise;

  browserPromise = null;
  rendersSinceLaunch = 0;
  old.then((browser) => browser.close()).catch(() => {});
};

/**
 * Print a full HTML document (from buildPrintDocument) to a PDF buffer.
 *
 * `openBrowser` is a test seam: the render-accounting below has to hold when
 * the browser misbehaves, and that is not reachable through a real Chromium.
 */
export const renderPdf = async (documentHtml, { openBrowser = launch } = {}) => {
  let browser;

  try {
    browser = await openBrowser();
  } catch (error) {
    console.error(`[pdf] Chromium could not start: ${error.message}`);
    throw unavailable();
  }

  // Counted before the context exists, and released in the outer `finally`.
  // This used to sit outside the try, so a `newContext` that threw left `active`
  // permanently above zero -- and recycleIfDue never replaces a browser while
  // anything is rendering, so the process kept one Chromium for ever.
  active += 1;

  try {
    const context = await browser.newContext({ javaScriptEnabled: false, offline: true, serviceWorkers: "block" });

    try {
      await context.route("**/*", (route) => route.abort());

      const page = await context.newPage();

      await page.setContent(documentHtml, { waitUntil: "load", timeout: RENDER_TIMEOUT_MS });

      return await withTimeout(page.pdf({ printBackground: true, preferCSSPageSize: true, tagged: true }), RENDER_TIMEOUT_MS);
    } finally {
      await context.close().catch(() => {});
    }
  } finally {
    active -= 1;
    rendersSinceLaunch += 1;
    recycleIfDue();
  }
};

/** Test seam: how many renders are in flight, so the leak above stays fixed. */
export const activeRenders = () => active;

/** For graceful shutdown. */
export const closeBrowser = async () => {
  const current = browserPromise;

  browserPromise = null;

  const browser = await current?.catch(() => null);

  await browser?.close().catch(() => {});
};
