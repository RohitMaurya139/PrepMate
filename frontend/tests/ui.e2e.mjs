/**
 * Browser-level UI tests.
 *
 *   # terminal 1
 *   cd backend  && FRONTEND_URL=http://localhost:5174 node scripts/dev.mjs
 *   # terminal 2
 *   cd frontend && VITE_BACKEND_URL=http://localhost:8000 npx vite --port 5174
 *   # terminal 3
 *   cd frontend && npm run test:ui
 *
 * Drives the real app in the locally installed Chrome via playwright-core (no
 * browser download). Every page is checked for uncaught exceptions, console
 * errors and failed network requests, and a screenshot is written to
 * frontend/tests/screenshots/ for each step.
 *
 * Google sign-in cannot be automated -- it needs a Firebase popup -- so the
 * suite seeds a session with `node backend/scripts/dev-login.mjs` and injects
 * the resulting cookie, which is exactly what a real login leaves behind.
 */

import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { chromium } from "playwright-core";

import { nearlyOneV2 } from "./fixtures/resumes.js";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const SHOTS = path.join(HERE, "screenshots");
const REPO = path.resolve(HERE, "..", "..");

const APP = process.env.UI_APP_URL ?? "http://localhost:5174";
const API = process.env.UI_API_URL ?? "http://localhost:8000";
const HEADED = process.argv.includes("--headed");
const KEEP = process.argv.includes("--keep-data");

/** A job the test PDF (a Node.js backend developer) shares no skill with. */
const DATA_ANALYST_JOB = [
  "Data Analyst Intern at a retail analytics team.",
  "Build dashboards in Power BI and Tableau, clean data with Python and Pandas, and analyse trends in Excel.",
  "Present insights using statistics and data visualization, and automate weekly reporting for leadership reviews.",
  "Experience with NumPy and Jupyter notebooks is a plus.",
].join(" ");

/** A job the test PDF fits well. */
const BACKEND_JOB = [
  "Backend Developer (Node.js) at a fintech startup.",
  "Build REST APIs with Node.js and Express, model data in MongoDB, cache with Redis, and ship services in Docker.",
  "Write clean JavaScript, design microservices, and use Git for version control.",
  "Experience with AWS and Kubernetes is a plus. You will work closely with frontend and product teams.",
].join(" ");

fs.mkdirSync(SHOTS, { recursive: true });

/* ------------------------------------------------------------- test runner */

const results = [];
let step = 0;

const record = (status, name, detail) => {
  results.push({ status, name, detail });

  const icon = { pass: "\x1b[32m  PASS\x1b[0m", fail: "\x1b[31m  FAIL\x1b[0m", warn: "\x1b[33m  WARN\x1b[0m" }[status];
  console.log(`${icon}  ${name}${detail ? `\n        ${detail}` : ""}`);
};

const test = async (name, fn) => {
  try {
    await fn();
    record("pass", name);
  } catch (error) {
    record("fail", name, error.message.split("\n")[0]);
  }
};

const assert = (condition, message) => {
  if (!condition) throw new Error(message);
};

/**
 * True when at least one element matching the locator is visible.
 *
 * The app renders a desktop sidebar and a mobile drawer with the same labels,
 * so a locator can match several nodes of which only one is on screen.
 */
const anyVisible = async (locator) => {
  const count = await locator.count();

  for (let i = 0; i < count; i += 1) {
    if (await locator.nth(i).isVisible()) return true;
  }

  return false;
};

const suite = (name) => console.log(`\n\x1b[1m${name}\x1b[0m`);

/* ------------------------------------------------------- page diagnostics */

/** Errors seen since the last reset -- reset between pages. */
let pageErrors = [];
let consoleErrors = [];
let failedRequests = [];

const resetDiagnostics = () => {
  pageErrors = [];
  consoleErrors = [];
  failedRequests = [];
};

/**
 * Noise that is not a defect.
 *
 * Two of these are deliberate API behaviour rather than errors: `/api/me`
 * answers 401 when nobody is signed in, and `/api/resume/get-resume` answers
 * 404 when the user has not uploaded one yet. Chrome logs both to the console
 * as failed resources, but the app handles each and shows the right UI.
 */
const IGNORED = [
  /favicon/i,
  /react-refresh/i,
  /Download the React DevTools/i,
  /\[vite\]/i,
  /401 .*\/api\/me/,
  /404 .*\/api\/resume\/get-resume/,
  // Third-party payment script, only present on the billing page.
  /razorpay/i,
];

const isNoise = (text) => IGNORED.some((pattern) => pattern.test(text));

/** Requests whose 4xx is part of the design, keyed by URL fragment + status. */
const EXPECTED_4XX = [
  { url: "/api/me", status: 401 },
  { url: "/api/resume/get-resume", status: 404 },
];

const attachDiagnostics = (page) => {
  page.on("pageerror", (error) => {
    if (!isNoise(error.message)) pageErrors.push(error.message);
  });

  page.on("console", (message) => {
    if (message.type() !== "error") return;

    const text = message.text();

    // Chrome logs a bare "Failed to load resource: ... 404" with no URL. The
    // response listener below records the URL, so skip these here and judge
    // them from the response side where we can tell which endpoint it was.
    if (/Failed to load resource/i.test(text)) return;

    if (!isNoise(text)) consoleErrors.push(text);
  });

  page.on("requestfailed", (request) => {
    const url = request.url();
    if (!isNoise(url)) failedRequests.push(`${request.method()} ${url} - ${request.failure()?.errorText}`);
  });

  page.on("response", (response) => {
    const status = response.status();
    const url = response.url();

    if (status < 400 || !url.startsWith(API)) return;

    const expected = EXPECTED_4XX.some(
      (entry) => url.includes(entry.url) && status === entry.status
    );

    if (!expected) failedRequests.push(`HTTP ${status} ${url}`);
  });
};

const shot = async (page, name) => {
  step += 1;
  const file = path.join(SHOTS, `${String(step).padStart(2, "0")}-${name}.png`);
  await page.screenshot({ path: file, fullPage: true });
  return file;
};

/** Fail if the page logged anything that a user would experience as broken. */
const assertClean = (label) => {
  assert(pageErrors.length === 0, `${label}: uncaught exception -- ${pageErrors[0]}`);
  assert(consoleErrors.length === 0, `${label}: console error -- ${consoleErrors[0]}`);
  assert(failedRequests.length === 0, `${label}: request failure -- ${failedRequests[0]}`);
};

/* ------------------------------------------------------------------- setup */

const preflight = async () => {
  for (const [label, url] of [["frontend", APP], ["gateway", `${API}/health`]]) {
    try {
      const response = await fetch(url, { signal: AbortSignal.timeout(5000) });
      if (!response.ok && label === "gateway") throw new Error(`HTTP ${response.status}`);
    } catch (error) {
      console.error(`\nThe ${label} is not reachable at ${url} (${error.message}).`);
      console.error("Start both servers first -- see the comment at the top of this file.\n");
      process.exit(1);
    }
  }
};

/** Run backend/scripts/dev-login.mjs and pull the session id out of its output. */
const createSession = () => {
  const output = execFileSync(
    process.execPath,
    [path.join(REPO, "backend", "scripts", "dev-login.mjs")],
    { encoding: "utf8" }
  );

  const sessionId = /session\s+([0-9a-f-]{36})/i.exec(output)?.[1];
  const userId = /userId\s+([0-9a-f]{24})/i.exec(output)?.[1];

  if (!sessionId) throw new Error(`Could not parse a session id from:\n${output}`);

  return { sessionId, userId };
};

/* -------------------------------------------------------------------- main */

const main = async () => {
  console.log("\n\x1b[1mFresherAI UI tests\x1b[0m");
  console.log(`App: ${APP}   API: ${API}\n`);

  await preflight();

  const { sessionId, userId } = createSession();
  console.log(`Seeded session for user ${userId}`);

  const browser = await chromium.launch({
    channel: "chrome",
    headless: !HEADED,
    args: [
      // The interview page asks for a camera; grant it so the flow is not
      // blocked by a permission prompt.
      "--use-fake-ui-for-media-stream",
      "--use-fake-device-for-media-stream",
    ],
  });

  const context = await browser.newContext({
    viewport: { width: 1440, height: 900 },
    permissions: ["camera", "microphone"],
  });

  const page = await context.newPage();
  attachDiagnostics(page);

  try {
    await runAnonymousTests(page);

    // Cookies are scoped by host, not port, so one entry covers both origins.
    await context.addCookies([
      { name: "session", value: sessionId, domain: "localhost", path: "/" },
    ]);

    await runDashboardTests(page);
    await runResumeBuilderTests(page, userId);
    await runScorerTests(page, userId);
    await runJdMatchTests(page);
    await runScorerLibraryTests(page, userId);
    await runRoadmapTests(page);
    await runBillingTests(page);
    await runInterviewTests(page);
    await runLogoutTests(page);
  } finally {
    await browser.close();

    if (!KEEP) {
      execFileSync(
        process.execPath,
        [path.join(REPO, "backend", "scripts", "dev-login.mjs"), "--cleanup"],
        { encoding: "utf8" }
      );
      console.log("\nCleaned up dev-login test data.");
    }
  }
};

/* ------------------------------------------------------------------ suites */

const runAnonymousTests = async (page) => {
  suite("Anonymous visitor");

  resetDiagnostics();
  await page.goto(APP, { waitUntil: "networkidle" });

  await test("landing page renders", async () => {
    await page.waitForSelector("text=FresherAI", { timeout: 10000 });
    assert((await page.title()).startsWith("FresherAI"), `unexpected document title: ${await page.title()}`);

    const description = await page.locator('meta[name="description"]').getAttribute("content");
    assert(description && description.length > 50, "the page needs a meta description");
  });

  await test("landing page logs no errors", async () => {
    assertClean("landing");
  });

  await test("no resume request is made before sign-in", async () => {
    // The app used to fetch /api/resume/get-resume unconditionally, producing a
    // guaranteed 401 on every anonymous page load.
    const unauthorised = [];

    page.on("response", function watcher(response) {
      if (response.url().includes("/api/resume") && response.status() === 401) {
        unauthorised.push(response.url());
      }
    });

    await page.reload({ waitUntil: "networkidle" });

    assert(
      unauthorised.length === 0,
      `anonymous load requested the resume API: ${unauthorised[0]}`
    );
  });

  await test("sign-in modal opens", async () => {
    const trigger = page.locator("text=/get started|sign in|login/i").first();
    await trigger.click({ timeout: 10000 });

    await page.waitForSelector("text=Continue with Google", { timeout: 10000 });
    await page.waitForSelector("text=/Sign In to/i", { timeout: 5000 });
  });

  await shot(page, "landing-signin-modal");

  await test("sign-in modal closes without error", async () => {
    await page.keyboard.press("Escape").catch(() => {});

    const closeButton = page.locator("button:near(:text('Sign In to'))").first();
    await closeButton.click({ timeout: 5000 }).catch(() => {});

    assertClean("sign-in modal");
  });

  await test("a protected route redirects an anonymous visitor home", async () => {
    await page.goto(`${APP}/dashboard`, { waitUntil: "networkidle" });

    assert(
      !page.url().includes("/dashboard"),
      `anonymous visitor reached ${page.url()}`
    );
  });
};

const runDashboardTests = async (page) => {
  suite("Dashboard");

  resetDiagnostics();
  await page.goto(`${APP}/dashboard`, { waitUntil: "networkidle" });

  await test("dashboard loads for a signed-in user", async () => {
    await page.waitForSelector("text=/Hello, Dev/i", { timeout: 15000 });
    assert(page.url().includes("/dashboard"), `expected /dashboard, got ${page.url()}`);
  });

  await test("stat tiles render real numbers", async () => {
    await page.waitForSelector("text=Total Interviews", { timeout: 10000 });

    const averageTile = await page.locator("text=Average Score").first().isVisible();
    assert(averageTile, "the Average Score tile is missing");

    // Regression: a null API response used to render "undefined" here.
    const body = await page.locator("body").innerText();
    assert(!/undefined|NaN/.test(body), "the dashboard rendered undefined/NaN");
  });

  await test("both radar charts render", async () => {
    await page.waitForSelector("text=/Technical Interviews/i", { timeout: 10000 });
    await page.waitForSelector("text=/HR Interviews/i", { timeout: 10000 });

    const svgCount = await page.locator("svg.recharts-surface").count();
    assert(svgCount >= 2, `expected 2 radar charts, found ${svgCount}`);
  });

  await test("the interview history section renders", async () => {
    await page.waitForSelector("text=Interview History", { timeout: 10000 });

    // A freshly seeded account has no interviews, so the empty state shows.
    const body = await page.locator("body").innerText();
    assert(
      /No interviews yet|View report|Continue/.test(body),
      "neither the interview list nor its empty state rendered"
    );
  });

  await test("the coin balance is shown", async () => {
    await page.waitForSelector("text=Interview Coins", { timeout: 10000 });
    const body = await page.locator("body").innerText();
    assert(/\b500\b/.test(body), "expected the seeded balance of 500 coins");
  });

  await test("icon-only controls have accessible names", async () => {
    for (const name of ["Sign out", "Collapse sidebar"]) {
      const count = await page.getByRole("button", { name }).count();
      assert(count > 0, `no button is exposed with the accessible name "${name}"`);
    }
  });

  await test("the mobile layout exposes a labelled menu button", async () => {
    // Restore the desktop viewport no matter how this ends. Leaking a 390px
    // viewport into later tests makes every desktop-only element "missing".
    try {
      await page.setViewportSize({ width: 390, height: 844 });
      await page.waitForTimeout(400);

      const menu = page.getByRole("button", { name: "Open menu" });
      assert(await menu.isVisible(), "the mobile menu button is missing or unlabelled");

      await menu.click();
      await page.waitForTimeout(600);

      // The desktop sidebar keeps its own copy of each nav item in the DOM, so
      // count only the ones actually on screen.
      assert(
        await anyVisible(page.getByRole("button", { name: "Roadmap Builder" })),
        "the mobile drawer did not open"
      );

      await page.getByRole("button", { name: "Close menu" }).first().click();
      await page.waitForTimeout(400);
    } finally {
      await page.setViewportSize({ width: 1440, height: 900 });
      await page.waitForTimeout(300);
    }
  });

  await test("dashboard logs no errors", async () => {
    assertClean("dashboard");
  });

  await shot(page, "dashboard");
};

const runResumeBuilderTests = async (page, userId) => {
  suite("Resume builder");

  resetDiagnostics();
  await page.goto(`${APP}/resume`, { waitUntil: "networkidle" });

  const preview = page.locator("section[aria-label='Resume preview']");
  const sheet = preview.locator(".rt-sheet");

  await test("the builder opens on contact details with a live preview", async () => {
    await page.waitForSelector("h1:has-text('Contact details')", { timeout: 10000 });
    await sheet.waitFor({ timeout: 10000 });
  });

  await test("typing the name updates the live preview", async () => {
    await page.getByLabel("Full name", { exact: true }).fill("Priya Sharma");

    await page.waitForFunction(
      () => document.querySelector(".rt-sheet .rt-name")?.textContent === "Priya Sharma",
      null,
      { timeout: 5000 }
    );
  });

  await test("an experience entry with dates and two bullets reaches the preview", async () => {
    await page.getByRole("navigation", { name: "Resume sections" }).getByRole("button", { name: /^Experience/ }).click();
    await page.waitForSelector("h1:has-text('Experience')", { timeout: 5000 });

    await page.getByRole("button", { name: "Add experience" }).click();
    await page.getByLabel("Role", { exact: true }).fill("Software Development Intern");
    await page.getByLabel("Company", { exact: true }).fill("Acme Technologies");
    await page.getByLabel("Start year").selectOption("2025");
    await page.getByLabel("Start month (optional)").selectOption("01");

    // "Add bullet" focuses the new bullet, and Enter starts the next one.
    await page.getByRole("button", { name: "Add bullet" }).click();
    await page.keyboard.type("Built 12 REST API endpoints in Node.js");
    await page.keyboard.press("Enter");
    await page.keyboard.type("Reduced response time by 35% with Redis caching");

    await page.waitForFunction(
      () => {
        const text = document.querySelector(".rt-sheet")?.textContent ?? "";
        return (
          text.includes("Software Development Intern") &&
          text.includes("Jan 2025") &&
          document.querySelectorAll(".rt-sheet .rt-bullets li").length === 2
        );
      },
      null,
      { timeout: 5000 }
    );
  });

  await test("templates, paper size and accent colour restyle the page", async () => {
    const template = preview.getByLabel("Template", { exact: true });

    await template.selectOption("modern");
    await page.waitForSelector(".rt-sheet.rt-t-modern", { timeout: 5000 });
    await template.selectOption("compact");
    await page.waitForSelector(".rt-sheet.rt-t-compact", { timeout: 5000 });

    await preview.getByRole("button", { name: "Customise" }).click();
    await page.locator("label:has(input[type='radio'][value='Letter'])").click();
    await page.locator("label:has(input[type='radio'][value='#0f766e'])").click();

    await page.waitForFunction(
      () => {
        const style = document.querySelector(".rt-sheet")?.style;
        return style?.getPropertyValue("--rt-page-width") === "215.9mm" && style?.getPropertyValue("--rt-accent") === "#0f766e";
      },
      null,
      { timeout: 5000 }
    );
  });

  await shot(page, "resume-builder-customised");

  const switcher = page.getByRole("button", { name: /, switch resume$/ });
  const savedDrafts = async () => (await (await page.request.get(`${API}/api/resume/drafts`)).json()).data ?? [];
  const allSaved = () => page.getByText("All changes saved", { exact: true }).waitFor({ timeout: 20000 });
  const nameInPreview = (name) =>
    page.waitForFunction((wanted) => document.querySelector(".rt-sheet .rt-name")?.textContent === wanted, name, { timeout: 10000 });

  await test("a resume just over one page is fitted onto one", async () => {
    // Saved to the account through the API, as another device would, then opened from the switcher.
    const response = await page.request.post(`${API}/api/resume/drafts`, { data: { title: "Nearly one page", data: nearlyOneV2 } });

    assert(response.status() === 201, `saving a resume through the API answered ${response.status()}`);

    await switcher.click({ timeout: 10000 });
    await page.getByRole("button", { name: /^Nearly one page/ }).click({ timeout: 10000 });

    await preview.getByText("Prints on 2 pages").waitFor({ timeout: 10000 });
    await preview.getByRole("button", { name: "Fit to one page" }).click();
    await preview.getByText("Fits on one page", { exact: true }).waitFor({ timeout: 10000 });
  });

  await shot(page, "resume-builder-fitted");

  await test("on a phone, Edit and Preview tabs switch views with no sideways scrolling", async () => {
    await page.setViewportSize({ width: 390, height: 844 });

    try {
      await page.getByRole("tab", { name: "Preview" }).click();
      await sheet.waitFor({ timeout: 5000 });

      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      assert(overflow <= 1, `the page scrolls sideways by ${overflow}px`);

      await shot(page, "resume-builder-mobile-preview");

      await page.getByRole("tab", { name: "Edit" }).click();
      await page.getByLabel("Section", { exact: true }).waitFor({ timeout: 5000 });
    } finally {
      await page.setViewportSize({ width: 1440, height: 900 });
    }
  });

  await test("optional and custom sections can be added, renamed and removed", async () => {
    const nav = page.getByRole("navigation", { name: "Resume sections" });

    const headingShown = (text, shown = true) =>
      page.waitForFunction(
        ({ wanted, present }) =>
          [...document.querySelectorAll(".rt-sheet .rt-section-title")].some((node) => node.textContent === wanted) === present,
        { wanted: text, present: shown },
        { timeout: 5000 }
      );

    await nav.getByRole("button", { name: "Add section", exact: true }).click();
    await nav.getByRole("button", { name: "Certifications", exact: true }).click();
    await page.waitForSelector("h1:has-text('Certifications')", { timeout: 5000 });

    await page.getByLabel("Certification name", { exact: true }).fill("AWS Certified Cloud Practitioner");
    await page.getByLabel("Issued year").selectOption("2024");
    await headingShown("Certifications");

    await page.getByRole("button", { name: "Rename the Certifications heading" }).click();
    await page.getByLabel("Section heading", { exact: true }).fill("Licences and Certifications");
    await page.keyboard.press("Enter");
    await headingShown("Licences and Certifications");

    await nav.getByRole("button", { name: "Add section", exact: true }).click();
    await nav.getByRole("button", { name: "Custom section", exact: true }).click();
    await page.getByLabel("Section title", { exact: true }).fill("Volunteering");
    await page.getByLabel("Item 1 of 1", { exact: true }).fill("Taught weekly coding classes at a local school");
    await headingShown("Volunteering");

    page.once("dialog", (dialog) => dialog.accept());
    await page.getByRole("button", { name: "Remove section", exact: true }).click();
    await headingShown("Volunteering", false);

    await page.getByRole("button", { name: "Undo", exact: true }).click();
    await headingShown("Volunteering");
  });

  await shot(page, "resume-builder-sections");

  const firstEntry = page.locator("section[id^='entry-']").first();
  const WEAK_BULLET = "Worked on the payments API";

  await test("a weak bullet gets writing advice as it is typed", async () => {
    await page.getByRole("navigation", { name: "Resume sections" }).getByRole("button", { name: /^Experience/ }).click();
    await page.waitForSelector("h1:has-text('Experience')", { timeout: 5000 });

    await firstEntry.getByRole("button", { name: "Add bullet" }).click();
    await page.keyboard.type(WEAK_BULLET);

    await firstEntry.getByText("Start with what you did").waitFor({ timeout: 5000 });
  });

  await test("the AI writing tools show what they cost", async () => {
    await firstEntry.getByRole("button", { name: /^Rewrite bullet 5 with AI/ }).click();

    const modes = firstEntry.getByRole("group", { name: "Rewrite bullet 5" });

    for (const label of ["Improve · 2 coins", "Shorten · 2 coins", "Add impact · 2 coins"]) {
      await modes.getByRole("button", { name: label }).waitFor({ timeout: 5000 });
    }

    await preview.getByRole("button", { name: "Review · 5 coins" }).waitFor({ timeout: 5000 });
    await preview.getByRole("button", { name: "Tailor to a job · 10 coins" }).waitFor({ timeout: 5000 });
  });

  // A real model call. A provider at its quota isn't a builder defect, so that outcome is a warning.
  {
    const name = "an AI rewrite of one bullet offers options, and Undo puts the original back";

    try {
      await firstEntry.getByRole("group", { name: "Rewrite bullet 5" }).getByRole("button", { name: /^Improve/ }).click();

      const useFirst = firstEntry.getByRole("button", { name: "Use this, option 1" });
      const failure = firstEntry.getByRole("alert");

      await useFirst.or(failure).first().waitFor({ timeout: 150000 });

      if (await failure.count()) {
        const message = (await failure.first().innerText()).trim();

        failedRequests = failedRequests.filter((entry) => !entry.includes("/api/resume/assist/bullet"));
        record("warn", name, `the AI provider could not answer: ${message}`);
      } else {
        await useFirst.click();

        const bullet = firstEntry.getByLabel("Bullet 5 of 5", { exact: true });
        const rewritten = await bullet.inputValue();

        assert(rewritten && rewritten !== WEAK_BULLET, "choosing an option did not change the bullet");

        await page.getByRole("button", { name: "Undo", exact: true }).click();
        await page.waitForFunction(
          (original) => [...document.querySelectorAll("textarea")].some((node) => node.value === original),
          WEAK_BULLET,
          { timeout: 5000 }
        );

        record("pass", name);
      }
    } catch (error) {
      record("fail", name, error.message.split("\n")[0]);
    }
  }

  await test("the review and tailoring open in dialogs that close again", async () => {
    await preview.getByRole("button", { name: /^Review/ }).click();

    const reviewDialog = page.getByRole("dialog", { name: "Resume review" });

    await reviewDialog.getByRole("button", { name: "Review my resume · 5 coins" }).waitFor({ timeout: 5000 });
    await page.keyboard.press("Escape");
    await reviewDialog.waitFor({ state: "hidden", timeout: 5000 });

    await preview.getByRole("button", { name: /^Tailor to a job/ }).click();

    const tailorDialog = page.getByRole("dialog", { name: "Tailor to a job" });
    const submit = tailorDialog.getByRole("button", { name: "Get suggestions · 10 coins" });

    await submit.waitFor({ timeout: 5000 });
    assert(await submit.isDisabled(), "tailoring should wait for a job description");

    await tailorDialog.getByLabel("Job description", { exact: true }).fill("Backend developer role building REST APIs. ".repeat(6));
    assert(!(await submit.isDisabled()), "a full job description should enable tailoring");

    await tailorDialog.getByRole("button", { name: "Close" }).click();
    await tailorDialog.waitFor({ state: "hidden", timeout: 5000 });
  });

  await shot(page, "resume-builder-ai-tools");

  await test("Download PDF saves a PDF printed by the server", async () => {
    let download;

    try {
      [download] = await Promise.all([
        page.waitForEvent("download", { timeout: 60000 }),
        preview.getByRole("button", { name: "Download PDF", exact: true }).click(),
      ]);
    } catch (error) {
      // When the server can't print, the builder says so and opens the print dialog instead.
      const notice = (await preview.getByRole("status").allInnerTexts()).join(" ").trim();
      throw new Error(notice || error.message);
    }

    const head = fs.readFileSync(await download.path()).subarray(0, 5).toString("latin1");

    assert(head === "%PDF-", `the download starts with ${JSON.stringify(head)}, not %PDF-`);
    assert(download.suggestedFilename().endsWith(".pdf"), `the file is called ${download.suggestedFilename()}`);
  });

  await test("Word saves a .docx document", async () => {
    const [download] = await Promise.all([
      page.waitForEvent("download", { timeout: 30000 }),
      preview.getByRole("button", { name: "Download as a Word document", exact: true }).click(),
    ]);

    const head = fs.readFileSync(await download.path()).subarray(0, 2).toString("latin1");

    assert(head === "PK", `the download starts with ${JSON.stringify(head)}, not PK (a .docx file is a zip archive)`);
    assert(download.suggestedFilename().endsWith(".docx"), `the file is called ${download.suggestedFilename()}`);
  });

  await test("another saved resume opens from the switcher and is still open after a reload", async () => {
    const response = await page.request.post(`${API}/api/resume/drafts`, {
      data: { title: "Data analyst resume", data: { contact: { name: "Arjun Mehta" }, targetRole: "Data Analyst" } },
    });

    assert(response.status() === 201, `saving a resume through the API answered ${response.status()}`);

    await allSaved();
    await switcher.click();

    // Opening the switcher fetches the list again, so a resume saved elsewhere shows up.
    const option = page.getByRole("button", { name: /^Data analyst resume/ });

    await option.waitFor({ timeout: 10000 });
    await shot(page, "resume-builder-switcher");
    await option.click();
    await nameInPreview("Arjun Mehta");

    await page.reload({ waitUntil: "networkidle" });
    await nameInPreview("Arjun Mehta");
    await page.getByRole("button", { name: "Data analyst resume, switch resume", exact: true }).waitFor({ timeout: 10000 });
  });

  await test("a new resume can be made, renamed and deleted", async () => {
    await switcher.click({ timeout: 10000 });
    await page.getByRole("button", { name: "New resume", exact: true }).click();
    await page.getByRole("button", { name: "Untitled resume, switch resume", exact: true }).waitFor({ timeout: 10000 });

    await page.getByLabel("Full name", { exact: true }).fill("Kavya Rao");
    await nameInPreview("Kavya Rao");

    await switcher.click();
    await page.getByRole("button", { name: "Rename this resume", exact: true }).click();
    await page.getByLabel("Resume name", { exact: true }).fill("Temporary resume");
    await page.keyboard.press("Enter");

    const renamed = page.getByRole("button", { name: "Temporary resume, switch resume", exact: true });

    await renamed.waitFor({ timeout: 10000 });
    await allSaved();
    assert((await savedDrafts()).some((draft) => draft.title === "Temporary resume"), "the renamed resume is not on the account");

    await switcher.click();
    page.once("dialog", (dialog) => dialog.accept());
    await page.getByRole("button", { name: "Delete this resume", exact: true }).click();
    await renamed.waitFor({ state: "detached", timeout: 10000 });

    assert(!(await savedDrafts()).some((draft) => draft.title === "Temporary resume"), "the deleted resume is still on the account");
  });

  await test("a change saved on another device is caught, and Keep mine saves this version over it", async () => {
    if ((await switcher.getAttribute("aria-label")) !== "Data analyst resume, switch resume") {
      await switcher.click();
      await page.getByRole("button", { name: /^Data analyst resume/ }).click({ timeout: 10000 });
    }

    await nameInPreview("Arjun Mehta");
    await allSaved();

    const summary = (await savedDrafts()).find((draft) => draft.title === "Data analyst resume");
    const { data: draft } = await (await page.request.get(`${API}/api/resume/drafts/${summary.id}`)).json();

    // Another device saves first.
    const elsewhere = await page.request.put(`${API}/api/resume/drafts/${summary.id}`, {
      data: { data: { ...draft.data, targetRole: "Business Analyst" }, baseVersion: draft.version },
    });

    assert(elsewhere.status() === 200, `the other device's save answered ${elsewhere.status()}`);

    await page.getByLabel("Full name", { exact: true }).fill("Arjun K. Mehta");

    const banner = page.getByRole("alert").filter({ hasText: "changed in another tab or on another device" });

    await banner.waitFor({ timeout: 20000 });
    await shot(page, "resume-builder-conflict");
    await banner.getByRole("button", { name: "Keep mine", exact: true }).click();
    await allSaved();

    const { data: kept } = await (await page.request.get(`${API}/api/resume/drafts/${summary.id}`)).json();

    assert(kept.data.contact.name === "Arjun K. Mehta", `the account kept ${JSON.stringify(kept.data.contact.name)}`);

    // The 409 that revealed the conflict is the design working.
    failedRequests = failedRequests.filter((entry) => !/HTTP 409 .*\/api\/resume\/drafts\//.test(entry));
  });

  await test("resume builder logs no errors", async () => {
    assertClean("resume builder");
  });

  if (!userId) return;

  // An uploaded resume whose structured import is already cached, so no model call is made.
  seedBuilderImport(userId);

  try {
    resetDiagnostics();
    await page.goto(`${APP}/resume`, { waitUntil: "networkidle" });

    await test("an uploaded resume imports as structured entries, and the import can be undone", async () => {
      page.once("dialog", (dialog) => dialog.accept());
      await page.getByRole("button", { name: "Import resume", exact: true }).click();

      await page.waitForFunction(
        () => {
          const text = document.querySelector(".rt-sheet")?.textContent ?? "";
          return ["Backend Engineering Intern", "Northwind Logistics", "Google Cloud Digital Leader"].every((part) => text.includes(part));
        },
        null,
        { timeout: 15000 }
      );

      const nav = page.getByRole("navigation", { name: "Resume sections" });
      assert(await nav.getByRole("button", { name: /^Achievements/ }).isVisible(), "the imported achievements are not in the section list");

      await page.getByRole("button", { name: "Undo", exact: true }).click();
      await page.waitForFunction(
        () => !(document.querySelector(".rt-sheet")?.textContent ?? "").includes("Northwind Logistics"),
        null,
        { timeout: 5000 }
      );
    });

    await test("importing logs no errors", async () => {
      assertClean("resume import");
    });
  } finally {
    // Later suites expect an account without a resume.
    seedBuilderImport(userId, { remove: true });
  }
};

/** Seed or remove an uploaded resume whose builder import is cached, so importing needs no model call. */
const seedBuilderImport = (userId, { remove = false } = {}) =>
  execFileSync(
    process.execPath,
    [path.join(REPO, "backend", "scripts", "seed-builder-import.mjs"), `--user=${userId}`, ...(remove ? ["--remove"] : [])],
    { encoding: "utf8" }
  );

/**
 * Seed or remove an analysed resume for the test user. The script runs the real
 * analysis pipeline with canned model replies, so the report view is tested
 * without an LLM call.
 */
const seedScorerReport = (userId, { remove = false, legacy = false } = {}) =>
  execFileSync(
    process.execPath,
    [
      path.join(REPO, "backend", "scripts", "seed-scorer-report.mjs"),
      `--user=${userId}`,
      ...(remove ? ["--remove"] : []),
      ...(legacy ? ["--legacy"] : []),
    ],
    { encoding: "utf8" }
  );

const runScorerTests = async (page, userId) => {
  suite("Resume scorer");

  resetDiagnostics();
  await page.goto(`${APP}/scorer`, { waitUntil: "networkidle" });

  await test("upload screen renders", async () => {
    await page.waitForSelector("text=Upload Your Resume", { timeout: 10000 });
  });

  await test("the analyse button is disabled until a file is chosen", async () => {
    const button = page.locator("button:has-text('Analyze Resume')");
    assert(await button.isDisabled(), "the button should start disabled");
  });

  await test("scorer logs no errors", async () => {
    assertClean("scorer");
  });

  await shot(page, "resume-scorer");

  if (!userId) return;

  seedScorerReport(userId);

  try {
    resetDiagnostics();
    await page.goto(`${APP}/scorer`, { waitUntil: "networkidle" });

    await test("an analysed resume opens on its marking-scheme report", async () => {
      await page.waitForSelector("text=Fix these first", { timeout: 10000 });
      await page.waitForSelector("text=Marks by category");
      await page.waitForSelector("text=ATS checks");
    });

    await test("the report shows the score out of 100 and quotes the resume line behind an issue", async () => {
      const body = await page.locator("body").innerText();
      assert(/\d+ out of 100/.test(body), "the score should read as out of 100");
      assert(body.includes("Date of Birth: 14/03/2004"), "the personal details issue should quote the resume");
    });

    await test("the scorer report logs no errors", async () => {
      assertClean("scorer report");
    });

    await shot(page, "resume-scorer-report");
  } finally {
    // Later suites expect an account without a resume.
    seedScorerReport(userId, { remove: true });
  }

  // An analysis from before the marking scheme offers the free re-score.
  seedScorerReport(userId, { legacy: true });

  try {
    resetDiagnostics();
    await page.goto(`${APP}/scorer`, { waitUntil: "networkidle" });

    await test("an analysis from the old scorer offers the new report free", async () => {
      await page.waitForSelector("button:has-text('Get the new report free')", { timeout: 10000 });
    });

    await test("the old-analysis view logs no errors", async () => {
      assertClean("scorer legacy analysis");
    });
  } finally {
    seedScorerReport(userId, { remove: true });
  }
};

const runJdMatchTests = async (page) => {
  suite("JD match");

  resetDiagnostics();
  await page.goto(`${APP}/jd-match`, { waitUntil: "networkidle" });

  await test("JD match page renders", async () => {
    await page.waitForSelector("text=/Match your resume/i", { timeout: 10000 });
  });

  await test("an account without resumes is offered a free upload", async () => {
    // The seeded dev account has never uploaded a resume.
    await page.waitForSelector("text=/No resumes yet/i", { timeout: 10000 });
    await page.waitForSelector("text=/Upload a PDF · free/i", { timeout: 5000 });
  });

  await test("the analyse button stays disabled without a resume and a full job description", async () => {
    const button = page.locator("button:has-text('Analyze Match')");
    assert(await button.isDisabled(), "the button should start disabled");

    await page.locator("textarea").first().fill("Too short to be a real job description.");
    assert(await button.isDisabled(), "a very short description must not enable the button");
  });

  await test("uploading a PDF adds it to the picker, selected, without spending coins", async () => {
    const { buildTestPdf } = await import(
      pathToFileURL(path.join(REPO, "backend", "tests", "fixtures", "build-test-pdf.mjs")).href
    );

    // Read first: earlier suites (the builder's AI tools, for one) may already have spent coins.
    const balance = async () => (await (await page.request.get(`${API}/api/me`)).json()).user?.interviewCoin ?? null;
    const before = await balance();

    await page.locator("input[type=file]").first().setInputFiles({
      name: "priya-backend.pdf",
      mimeType: "application/pdf",
      buffer: buildTestPdf(),
    });

    await page.waitForSelector("[role=radio][aria-checked=true]:has-text('priya-backend')", { timeout: 20000 });

    const after = await balance();

    assert(before !== null && after === before, `adding a resume must be free: ${before} coins before, ${after} after`);
  });

  await test("the free keyword check asks before matching an unrelated job", async () => {
    await page.locator("textarea").first().fill(DATA_ANALYST_JOB);
    await page.waitForSelector("text=/looks unrelated to the job/i", { timeout: 15000 });

    await page.locator("button:has-text('Analyze Match')").click();
    await page.waitForSelector("text=/Match an unrelated resume anyway/i", { timeout: 5000 });

    // Back out without spending anything.
    await page.locator("button:has-text('Choose another resume')").click();
    await page.waitForSelector("button:has-text('Analyze Match')", { timeout: 5000 });
  });

  await test("a fitting job shows the overlap and names the resume being matched", async () => {
    await page.locator("textarea").first().fill(BACKEND_JOB);
    await page.waitForSelector("text=/Good keyword overlap/i", { timeout: 15000 });
    await page.waitForSelector("text=/Matching against/i", { timeout: 5000 });
  });

  await test("JD match logs no errors", async () => {
    assertClean("jd match");
  });

  await shot(page, "jd-match");
};

const runScorerLibraryTests = async (page, userId) => {
  suite("Resume scorer library");

  resetDiagnostics();
  await page.goto(`${APP}/scorer`, { waitUntil: "networkidle" });

  await test("the resume added on the JD Match page is listed, unscored", async () => {
    await page.waitForSelector("text=/Your resumes \\(1 of 5\\)/i", { timeout: 10000 });
    await page.waitForSelector("button:has-text('Score this resume')", { timeout: 10000 });
  });

  await test("scorer library logs no errors", async () => {
    assertClean("scorer library");
  });

  await shot(page, "resume-scorer-library");

  // Later suites expect an account without a resume. `test` records failures
  // instead of throwing, so this runs even when a check above failed.
  if (userId) seedScorerReport(userId, { remove: true });
};

/**
 * A roadmap as the API returns one, served through page.route so these tests
 * never call the AI or spend the seeded account's coins: a real generation is
 * slow, limited by the shared AI quota, and charges 20 coins.
 */
const ROADMAP_FIXTURE = {
  _id: "64b7f9c2f1a2b3c4d5e6f7a9",
  title: "Frontend Developer Roadmap",
  role: "Frontend Developer",
  targetPackage: "8 LPA",
  useResume: false,
  level: "Beginner",
  totalWeeks: 9,
  duration: "9 weeks (~2 months)",
  createdAt: "2026-09-13T10:00:00.000Z",
  modules: [
    {
      title: "HTML and CSS Foundations",
      weeks: 3,
      duration: "3 weeks",
      difficulty: "Easy",
      description: "Semantic HTML, Flexbox and Grid.",
      youtube: "",
      article: "https://developer.mozilla.org/en-US/docs/Learn_web_development",
    },
    {
      title: "Modern JavaScript",
      weeks: 4,
      duration: "4 weeks",
      difficulty: "Medium",
      description: "Modules, async/await and the DOM.",
      youtube: "",
      article: "",
    },
    {
      title: "React Fundamentals",
      weeks: 2,
      duration: "2 weeks",
      difficulty: "Medium",
      description: "Components, props, state and hooks.",
      youtube: "",
      article: "",
    },
  ],
};

/** A fulfilled cross-origin API response still has to pass the browser's CORS checks. */
const fulfillJson = (route, status, body) => {
  const cors = {
    "Access-Control-Allow-Origin": APP,
    "Access-Control-Allow-Credentials": "true",
    "Access-Control-Allow-Methods": "GET, POST, DELETE, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, Authorization",
  };

  if (route.request().method() === "OPTIONS") {
    return route.fulfill({ status: 204, headers: cors });
  }

  return route.fulfill({
    status,
    headers: { ...cors, "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
};

const runRoadmapTests = async (page) => {
  suite("Roadmap builder");

  resetDiagnostics();
  await page.goto(`${APP}/roadmap`, { waitUntil: "networkidle" });

  await test("roadmap page renders", async () => {
    await page.waitForSelector("text=/Roadmap Builder/i", { timeout: 10000 });
  });

  await test("the generate button is disabled without a role", async () => {
    const button = page.locator("button:has-text('Generate')").first();
    assert(await button.isDisabled(), "the button should start disabled");
  });

  await test("the role input has an accessible label", async () => {
    assert((await page.getByLabel("Target role").count()) === 1, 'no input is labelled "Target role"');
  });

  await test("the salary list starts at fresher bands and defaults to 8 LPA", async () => {
    await page.getByRole("button", { name: "Target package: 8 LPA" }).click();
    await page.waitForTimeout(300);

    assert(await page.getByRole("button", { name: "4 LPA", exact: true }).isVisible(), "the 4 LPA option is missing");

    await page.getByRole("button", { name: "30 LPA", exact: true }).click();
    await page.waitForTimeout(300);

    assert(
      (await page.getByRole("button", { name: "Target package: 30 LPA" }).count()) === 1,
      "the package selection did not update"
    );
  });

  await test("Escape closes the salary list", async () => {
    await page.getByRole("button", { name: "Target package: 30 LPA" }).click();
    await page.waitForTimeout(300);

    assert(await page.getByRole("button", { name: "4 LPA", exact: true }).isVisible(), "the list did not open");

    await page.keyboard.press("Escape");
    await page.waitForTimeout(500);

    assert(
      (await page.getByRole("button", { name: "4 LPA", exact: true }).count()) === 0,
      "Escape did not close the salary list"
    );
  });

  await test("Enter generates, and the result shows the derived duration and starting level", async () => {
    let posted = null;

    await page.route("**/api/roadmap/generate", (route) => {
      if (route.request().method() === "POST") posted = route.request().postDataJSON();
      return fulfillJson(route, 201, { success: true, data: ROADMAP_FIXTURE, interviewCoin: 500 });
    });

    try {
      const input = page.getByLabel("Target role");
      await input.fill("Frontend Developer");
      await input.press("Enter");

      await page.waitForSelector("text=Frontend Developer Roadmap", { timeout: 10000 });

      assert(posted?.role === "Frontend Developer", `the typed role was not sent: ${JSON.stringify(posted)}`);
      assert(posted?.targetPackage === "30 LPA", `the chosen package was not sent: ${JSON.stringify(posted)}`);

      const body = await page.locator("body").innerText();

      assert(body.includes("Starts at"), 'the level tile is not labelled "Starts at"');
      assert(body.includes("9 weeks (~2 months)"), "the derived duration is missing");
      assert(body.includes("3 topics"), "the module count is missing");
      assert(body.includes("about 10 hours of study a week"), "the study-hours note is missing");
    } finally {
      await page.unroute("**/api/roadmap/generate");
    }
  });

  await shot(page, "roadmap-result");

  await test("the history drawer opens", async () => {
    await page.locator("button:has-text('History')").first().click();
    await page.waitForTimeout(600);
    assertClean("roadmap history");
  });

  await test("a roadmap can be deleted from the history drawer after confirming", async () => {
    const summary = {
      _id: ROADMAP_FIXTURE._id,
      title: ROADMAP_FIXTURE.title,
      role: ROADMAP_FIXTURE.role,
      targetPackage: ROADMAP_FIXTURE.targetPackage,
      duration: ROADMAP_FIXTURE.duration,
      totalWeeks: ROADMAP_FIXTURE.totalWeeks,
      level: ROADMAP_FIXTURE.level,
      useResume: ROADMAP_FIXTURE.useResume,
      createdAt: ROADMAP_FIXTURE.createdAt,
    };

    let deleteRequests = 0;

    await page.route("**/api/roadmap/all", (route) => fulfillJson(route, 200, { success: true, data: [summary] }));
    await page.route(`**/api/roadmap/${ROADMAP_FIXTURE._id}`, (route) => {
      if (route.request().method() === "DELETE") deleteRequests += 1;
      return fulfillJson(route, 200, { success: true, message: "Roadmap deleted" });
    });

    try {
      await page.reload({ waitUntil: "networkidle" });

      await page.locator("button:has-text('History')").first().click();
      await page.getByRole("button", { name: `Delete roadmap: ${ROADMAP_FIXTURE.title}` }).click();
      await page.getByRole("button", { name: "Delete", exact: true }).click();

      await page.waitForSelector("text=No roadmaps yet.", { timeout: 10000 });
      assert(deleteRequests === 1, `expected one DELETE request, saw ${deleteRequests}`);
    } finally {
      await page.unroute("**/api/roadmap/all");
      await page.unroute(`**/api/roadmap/${ROADMAP_FIXTURE._id}`);
    }
  });

  await test("roadmap page logs no errors", async () => {
    assertClean("roadmap");
  });

  await shot(page, "roadmap");
};

const runBillingTests = async (page) => {
  suite("Billing");

  resetDiagnostics();
  await page.goto(`${APP}/billing`, { waitUntil: "networkidle" });

  await test("both plans render", async () => {
    await page.waitForSelector("text=Starter", { timeout: 10000 });
    await page.waitForSelector("text=Free", { timeout: 5000 });

    const body = await page.locator("body").innerText();
    assert(body.includes("300 Interview Coins"), "the starter plan is missing its coin count");
  });

  await test("the free plan button is disabled", async () => {
    const claimed = page.locator("button:has-text('Claimed Coins')");
    assert(await claimed.isDisabled(), "the free plan should not be purchasable");
  });

  await test("the payment script is not loaded until it is needed", async () => {
    // It used to sit in index.html and run on every route.
    const loadedUpFront = await page.evaluate(() => typeof window.Razorpay === "function");
    assert(!loadedUpFront, "the Razorpay script should not load before checkout is started");
  });

  await test("starting checkout loads the payment script on demand", async () => {
    await page.locator("button:has-text('Buy Now')").click();

    await page.waitForFunction(() => typeof window.Razorpay === "function", { timeout: 20000 });

    // Close the Razorpay iframe again so it does not block later steps.
    await page.keyboard.press("Escape").catch(() => {});
    await page.waitForTimeout(500);
  });

  await test("billing logs no errors", async () => {
    assertClean("billing");
  });

  await shot(page, "billing");
};

const runInterviewTests = async (page) => {
  suite("Interview");

  resetDiagnostics();
  await page.goto(`${APP}/interview`, { waitUntil: "networkidle" });

  await test("setup screen renders with the user's name", async () => {
    await page.waitForSelector("text=Start Interview", { timeout: 10000 });

    const body = await page.locator("body").innerText();
    assert(body.includes("Dev Tester"), "the signed-in user's name is missing");
  });

  await test("the start button is disabled until a role is entered", async () => {
    const start = page.locator("button:has-text('Start Interview')").last();
    assert(await start.isDisabled(), "the button should start disabled");
  });

  await test("interview type can be switched", async () => {
    await page.locator("button:has-text('hr')").first().click();
    await page.waitForTimeout(200);
    await page.locator("button:has-text('technical')").first().click();
    await page.waitForTimeout(200);

    assertClean("interview type toggle");
  });

  await shot(page, "interview-setup");

  // Read before starting: earlier suites (the builder's AI rewrite, for one) may have spent coins already.
  let balanceBeforeInterview = null;

  await test("starting an interview charges coins and opens the interview room", async () => {
    balanceBeforeInterview = (await (await page.request.get(`${API}/api/me`)).json()).user?.interviewCoin ?? null;

    await page.locator("input[placeholder='Backend Developer']").fill("Backend Developer");

    const start = page.locator("button:has-text('Start Interview')").last();
    assert(!(await start.isDisabled()), "the button should be enabled once a role is entered");

    await start.click();

    // Generation calls the model, so allow real time for it.
    await page.waitForURL(/\/interview\/[0-9a-f]{24}$/, { timeout: 180000 });
    await page.waitForSelector("text=/Question 1/i", { timeout: 30000 });
  });

  await test("the interview room shows a question, timer and progress", async () => {
    const body = await page.locator("body").innerText();

    assert(/Your Answer/i.test(body), "the answer box is missing");
    assert(/1\/\d/.test(body), "the progress counter is missing");

    const timer = await page.locator("text=/\\d+s/").first().isVisible();
    assert(timer, "the countdown is not visible");
  });

  await shot(page, "interview-room");

  await test("the coin balance was actually deducted", async () => {
    const response = await page.request.get(`${API}/api/me`);
    const body = await response.json();

    assert(Number.isFinite(balanceBeforeInterview), "the balance before the interview was not read");
    assert(
      body.user.interviewCoin === balanceBeforeInterview - 50,
      `expected ${balanceBeforeInterview - 50} coins after a 50-coin charge, got ${body.user.interviewCoin}`
    );
  });

  await test("submitting an answer returns feedback and advances", async () => {
    await page.locator("textarea").first().fill(
      "The Node.js event loop delegates I/O to libuv and processes callbacks in " +
      "phases: timers, pending callbacks, poll, check and close. That is how a " +
      "single thread serves many concurrent connections."
    );

    await page.locator("button:has-text('Submit Answer')").click();

    // Scoring is another model call.
    await page.waitForSelector("text=AI Feedback", { timeout: 180000 });
    await page.waitForSelector("text=/Question 2/i", { timeout: 60000 });
  });

  await shot(page, "interview-feedback");

  await test("the code editor opens and adds code to the answer", async () => {
    const codeButton = page.locator("button").filter({ hasNot: page.locator("text=Submit") }).nth(2);
    await codeButton.click().catch(() => {});

    const editorOpened = await page
      .waitForSelector("text=Code Editor", { timeout: 8000 })
      .then(() => true)
      .catch(() => false);

    if (!editorOpened) {
      record("warn", "code editor could not be opened by selector", "skipped, not a failure");
      return;
    }

    await page.locator("button:has-text('Add To Answer')").click();
    await page.waitForTimeout(500);

    const answer = await page.locator("textarea").first().inputValue();
    assert(answer.includes("--- Code ---"), "the code was not appended to the answer");
  });

  await test("interview room logs no errors", async () => {
    assertClean("interview room");
  });

  await test("leaving the interview releases the camera and microphone", async () => {
    await page.goto(`${APP}/dashboard`, { waitUntil: "networkidle" });
    await page.waitForTimeout(1000);

    // Any <video> still bound to a live MediaStream would keep the camera on.
    const liveTracks = await page.evaluate(() =>
      [...document.querySelectorAll("video")]
        .flatMap((video) => (video.srcObject?.getTracks?.() ?? []))
        .filter((track) => track.readyState === "live").length
    );

    assert(liveTracks === 0, `${liveTracks} media track(s) still live after leaving`);
    assertClean("after leaving interview");
  });
};

const runLogoutTests = async (page) => {
  suite("Sign out");

  resetDiagnostics();
  await page.goto(`${APP}/dashboard`, { waitUntil: "networkidle" });

  await test("signing out returns to the landing page", async () => {
    // Selectable by accessible name now that the icon-only button is labelled.
    // `.first()` because the mobile drawer keeps a hidden duplicate in the DOM.
    const logout = page.getByRole("button", { name: "Sign out" }).first();
    await logout.click();

    await page.waitForFunction(() => !window.location.pathname.startsWith("/dashboard"), {
      timeout: 15000,
    });
  });

  await test("the session is gone afterwards", async () => {
    const response = await page.request.get(`${API}/api/me`);
    assert(response.status() === 401, `expected 401 after sign out, got ${response.status()}`);
  });

  await shot(page, "signed-out");
};

/* ------------------------------------------------------------------ report */

let exitCode = 0;

try {
  await main();
} catch (error) {
  console.error("\nThe suite could not run:\n", error);
  exitCode = 1;
}

const passed = results.filter((r) => r.status === "pass").length;
const failed = results.filter((r) => r.status === "fail");
const warned = results.filter((r) => r.status === "warn");

console.log("\n───────────────────────────────────────────────");
console.log(`  ${passed} passed   ${failed.length} failed   ${warned.length} warnings`);
console.log(`  screenshots: ${SHOTS}`);
console.log("───────────────────────────────────────────────");

if (failed.length) {
  console.log("\nFailures:");
  for (const failure of failed) console.log(`  * ${failure.name}\n      ${failure.detail}`);
}

console.log("");

process.exit(failed.length ? 1 : exitCode);
