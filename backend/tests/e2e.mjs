/**
 * End-to-end test suite.
 *
 *   cd backend && npm test           # everything, including the AI features
 *   cd backend && npm run test:smoke # skip the slow LLM-backed tests
 *
 * Starts the real stack (in-memory Redis, all five services, the gateway) as
 * child processes and drives it over HTTP through the gateway, exactly as the
 * browser does. Nothing is mocked: real Express, real proxying, real MongoDB,
 * real Redis, real Groq calls.
 *
 * Sign-in is the one thing that cannot be automated, because it needs a Google
 * ID token minted in a browser. The suite therefore seeds a user and a session
 * directly -- the same records the auth service writes on a successful login --
 * and then exercises every authenticated route through the gateway.
 */

import crypto from "node:crypto";
import http from "node:http";
import mongoose from "mongoose";
import Redis from "ioredis";

import { loadBackendEnv } from "../scripts/load-env.mjs";
import { findFreePort, getInternalSecret, startStack } from "../scripts/stack.mjs";
import { migrateResumeLibrary } from "../scripts/migrate-resume-library.mjs";
import { buildTestPdf } from "./fixtures/build-test-pdf.mjs";
import { INJECTED, PLANTED } from "../services/resume/analysis/fixtures.js";
import { buildTextPdf } from "./fixtures/text-pdf.mjs";

loadBackendEnv();

const SMOKE_ONLY = process.argv.includes("--smoke");
const VERBOSE = process.argv.includes("--verbose");

/* ------------------------------------------------------------- test runner */

const results = [];
let currentSuite = "general";

const suite = (name) => {
  currentSuite = name;
  console.log(`\n\x1b[1m${name}\x1b[0m`);
};

const record = (status, name, detail) => {
  results.push({ suite: currentSuite, status, name, detail });

  const icons = {
    pass: "\x1b[32m  PASS\x1b[0m",
    fail: "\x1b[31m  FAIL\x1b[0m",
    skip: "\x1b[33m  SKIP\x1b[0m",
  };

  console.log(`${icons[status]}  ${name}${detail ? `\n        ${detail}` : ""}`);
};

const test = async (name, fn) => {
  try {
    await fn();
    record("pass", name);
  } catch (error) {
    record("fail", name, error.message);
    if (VERBOSE && error.stack) console.log(error.stack);
  }
};

const skip = (name, why) => record("skip", name, why);

const llmSkipReason = () =>
  SMOKE_ONLY
    ? "smoke mode - run `npm test` for the AI features"
    : "no LLM provider key (GROQ_API_KEY or GEMINI_API_KEY) is configured";

/* ------------------------------------------------------------- assertions */

const assert = (condition, message) => {
  if (!condition) throw new Error(message);
};

const assertStatus = (response, expected) => {
  assert(
    response.status === expected,
    `expected HTTP ${expected}, got ${response.status} -- ${JSON.stringify(response.body).slice(0, 300)}`
  );
};

const assertEqual = (actual, expected, label) => {
  assert(
    actual === expected,
    `${label}: expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`
  );
};

/* ------------------------------------------------------------- http client */

let BASE_URL = "";

const request = async (method, path, { body, cookie, headers = {}, timeout = 180_000 } = {}) => {
  const isFormData = body instanceof FormData;

  const response = await fetch(`${BASE_URL}${path}`, {
    method,
    headers: {
      ...(body && !isFormData ? { "Content-Type": "application/json" } : {}),
      ...(cookie ? { Cookie: cookie } : {}),
      ...headers,
    },
    body: isFormData ? body : body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(timeout),
    redirect: "manual",
  });

  const text = await response.text();

  let parsed;
  try {
    parsed = JSON.parse(text);
  } catch {
    parsed = text;
  }

  return { status: response.status, body: parsed, headers: response.headers };
};

const get = (path, options) => request("GET", path, options);
const post = (path, body, options) => request("POST", path, { ...options, body });
const put = (path, body, options) => request("PUT", path, { ...options, body });
const del = (path, options) => request("DELETE", path, options);

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Call an AI-backed endpoint, waiting out provider rate limits.
 *
 * The free Groq tier allows only 8000 tokens per minute, and a full interview
 * needs seven model calls, so a straight run trips the limit. Retrying on the
 * Retry-After the API now returns keeps the suite meaningful (it is still the
 * real endpoint doing real work) and doubles as a check that rate limiting
 * surfaces as a retryable 429 rather than a 500.
 */
const llmRequest = async (method, path, body, options = {}) => {
  const maxAttempts = 4;

  for (let attempt = 1; ; attempt += 1) {
    const response = await request(method, path, { ...options, body });

    if (response.status !== 429 || attempt === maxAttempts) return response;

    const retryAfter = Number(response.headers.get("retry-after")) || 20;

    console.log(`        (provider busy, waiting ${retryAfter}s then retrying)`);
    await sleep((retryAfter + 2) * 1000);
  }
};

const llmPost = (path, body, options) => llmRequest("POST", path, body, options);

/* ----------------------------------------------------------------- fixtures */

const userSchema = new mongoose.Schema(
  {
    firebaseUid: String,
    name: String,
    email: String,
    interviewCoin: Number,
  },
  { timestamps: true, collection: "users" }
);

const billingSchema = new mongoose.Schema(
  {
    userId: mongoose.Schema.Types.ObjectId,
    planId: String,
    amount: Number,
    interviewCoins: Number,
    razorpayOrderId: String,
    status: String,
    coinsCredited: Boolean,
    creditStartedAt: Date,
    creditConfirmedAt: Date,
  },
  { timestamps: true, collection: "billings" }
);

const TestUser = mongoose.model("TestUser", userSchema);
const TestBilling = mongoose.model("TestBilling", billingSchema);

let redis;

/**
 * A deliberately unusual resume.
 *
 * Personalisation is only provable if the resume pushes the model somewhere it
 * would never go on its own. A "Backend Developer" prompt with no resume
 * reliably produces Node/Java/Python questions, so a Node-flavoured resume
 * would prove nothing. Elixir/OTP is far enough off that trail that seeing it
 * in the output can only have come from the resume.
 */
const DISTINCTIVE_RESUME = {
  name: "Test Candidate",
  email: "candidate@test.invalid",
  phone: "+91 90000 00000",
  summary:
    "Backend engineer specialising in Elixir and the Phoenix framework, building " +
    "fault-tolerant distributed systems on the BEAM virtual machine.",
  skills: ["Elixir", "Phoenix Framework", "Ecto", "OTP", "GenServer", "BEAM"],
  projects: [
    "Realtime bidding engine in Elixir using GenStage and back-pressure",
    "Phoenix LiveView dashboard for fleet telemetry",
  ],
  education: ["B.Tech Computer Science, 2021"],
  experience: ["Backend Engineer, 3 years, Elixir and OTP in production"],
  strengths: ["Concurrent systems", "Fault tolerance", "Supervision trees"],
  weaknesses: ["Limited container orchestration exposure"],
  missingSkills: ["Kubernetes", "Terraform"],
  suggestedRole: "Senior Backend Engineer",
  score: 78,
  recommendations: ["Learn Kubernetes", "Learn Terraform", "Practice system design"],
};

/** Terms that can only appear because the resume was actually used. */
const RESUME_ONLY_TERMS = ["elixir", "phoenix", "otp", "genserver", "ecto", "beam"];
const RESUME_MISSING_SKILLS = ["kubernetes", "terraform"];

/** Long enough to pass validation, and unmistakably about Elixir. */
const ELIXIR_JOB_DESCRIPTION = [
  "Senior Backend Engineer (Elixir) at a fintech scale-up.",
  "You will design fault-tolerant payment services on the BEAM using Elixir, OTP and Phoenix.",
  "Requirements: three or more years of Elixir in production, deep knowledge of GenServer and",
  "supervision trees, PostgreSQL with Ecto, event-driven architecture, and running services on Kubernetes.",
  "Nice to have: Terraform, observability with OpenTelemetry, and mentoring junior engineers.",
].join(" ");

/** A job that shares no skill with the seeded Elixir resume. */
const FRONTEND_JOB_DESCRIPTION = [
  "Frontend Developer (React) at a product startup.",
  "Build responsive web applications with React, TypeScript, HTML5 and CSS3.",
  "Use Redux for state management, Tailwind CSS for styling, and Jest and Cypress for testing.",
  "Consume REST APIs from a Node.js backend, and collaborate through Git and Figma with designers.",
  "Experience with Next.js is a plus.",
].join(" ");

/**
 * Write a resume straight into MongoDB.
 *
 * The upload path (PDF -> text -> model -> document) is already covered by the
 * resume suite. Seeding here keeps this suite deterministic and saves an LLM
 * call against a tight rate limit, while still exercising the real read path.
 */
const seedResume = async (userId) => {
  await mongoose.connection.collection("resumes").deleteMany({
    userId: new mongoose.Types.ObjectId(userId),
  });

  await mongoose.connection.collection("resumes").insertOne({
    userId: new mongoose.Types.ObjectId(userId),
    extractedText:
      "Test Candidate - Senior Backend Engineer. Elixir, Phoenix, Ecto, OTP, GenServer. " +
      "Three years building fault-tolerant distributed systems on the BEAM.",
    ...DISTINCTIVE_RESUME,
    fileName: "elixir-resume",
    analysed: true,
    isDefault: true,
    createdAt: new Date(),
    updatedAt: new Date(),
  });

  // The service caches the resume, so clear the stale entry from earlier tests.
  await redis.del(`resume:${userId}`);
};

/**
 * Long enough for a full run that waits out AI rate limits. With a one-hour
 * session, a slow run on 2026-09-13 started getting 401s halfway through.
 */
const SESSION_TTL_SECONDS = 6 * 60 * 60;

/** Create a user plus a live session: what a successful login leaves behind. */
const createSignedInUser = async ({ coins = 500, label } = {}) => {
  const suffix = crypto.randomUUID().slice(0, 8);

  const user = await TestUser.create({
    firebaseUid: `e2e-${suffix}`,
    name: `E2E ${label ?? suffix}`,
    email: `e2e-${suffix}@test.invalid`,
    interviewCoin: coins,
  });

  const sessionId = crypto.randomUUID();
  const userId = String(user._id);

  await redis.set(
    `session:${sessionId}`,
    JSON.stringify({
      userId,
      name: user.name,
      email: user.email,
      interviewCoin: user.interviewCoin,
    }),
    "EX",
    SESSION_TTL_SECONDS
  );

  await redis.sadd(`user-sessions:${userId}`, sessionId);

  return { user, userId, sessionId, cookie: `session=${sessionId}` };
};

const balanceOf = async (userId) =>
  (await TestUser.findById(userId).select("interviewCoin").lean())?.interviewCoin;

/**
 * A stand-in for the YouTube Data API search endpoint.
 *
 * Every roadmap makes one real search per module, and this suite generates two
 * roadmaps per run, so running it used up the daily search quota real users
 * depend on (on 2026-09-13 every lookup failed). The roadmap service is pointed
 * here through YOUTUBE_API_BASE_URL. The random path segment gives each run its
 * own cache namespace, so a result cached by an earlier run can never stand in
 * for a search this run should have made.
 */
const startYoutubeStub = async () => {
  const queries = [];

  const server = http.createServer((req, res) => {
    const url = new URL(req.url, "http://stub.invalid");

    if (!url.pathname.endsWith("/youtube/v3/search")) {
      res.writeHead(404, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ error: { code: 404, message: `unknown path ${url.pathname}` } }));
      return;
    }

    const query = url.searchParams.get("q") ?? "";
    queries.push(query);

    const slug = query.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40);

    res.writeHead(200, { "Content-Type": "application/json" });
    res.end(
      JSON.stringify({
        items: [
          {
            id: { kind: "youtube#video", videoId: `e2e-${slug}` },
            snippet: { title: `Stub tutorial: ${query}`, channelTitle: "E2E Stub" },
          },
        ],
      })
    );
  });

  const port = await findFreePort();
  await new Promise((resolve) => server.listen(port, "127.0.0.1", resolve));

  return {
    baseUrl: `http://127.0.0.1:${port}/run-${crypto.randomUUID().slice(0, 8)}`,
    queries,
    close: () =>
      new Promise((resolve) => {
        server.closeAllConnections();
        server.close(() => resolve());
      }),
  };
};

/* --------------------------------------------------------------------- run */

const cleanup = [];

const main = async () => {
  console.log("\n\x1b[1mFresherAI end-to-end tests\x1b[0m");
  console.log(SMOKE_ONLY ? "Mode: smoke (LLM-backed tests skipped)" : "Mode: full");

  if (!process.env.MONGODB_URL) {
    console.error("\nMONGODB_URL is not set. Check backend/services/*/.env");
    process.exit(1);
  }

  // Started before the stack so the roadmap service inherits the stub's
  // address; dotenv in a service never overrides a variable that is already set.
  const youtube = await startYoutubeStub();
  cleanup.push(() => youtube.close());
  process.env.YOUTUBE_API_BASE_URL = youtube.baseUrl;
  process.env.YOUTUBE_API_KEY = "e2e-stub-key";

  // The coin suite backdates charges past the refund window and waits for the
  // auth service's sweep, so the sweep runs every 300 ms instead of every minute.
  process.env.COIN_SWEEP_INTERVAL_MS = "300";

  console.log("\nStarting stack...");

  const stack = await startStack({
    quiet: !VERBOSE,
    gatewayPort: await findFreePort(),
    onLog: VERBOSE ? undefined : () => {},
  });

  cleanup.push(() => stack.stop());
  BASE_URL = stack.gatewayUrl;
  console.log(`Gateway ready at ${BASE_URL}`);

  await mongoose.connect(process.env.MONGODB_URL, { serverSelectionTimeoutMS: 10_000 });
  cleanup.push(() => mongoose.disconnect());

  // The resume library needs the old one-resume-per-user index gone. Idempotent.
  await migrateResumeLibrary(mongoose.connection.db, { log: () => {} });

  redis = new Redis(process.env.REDIS_URL ?? "redis://127.0.0.1:6379", { maxRetriesPerRequest: 2 });
  cleanup.push(() => redis.quit());

  // Every AI action is charged server-side now, so the main accounts need
  // enough coins for a full run.
  const alice = await createSignedInUser({ label: "alice", coins: 2000 });
  const bob = await createSignedInUser({ label: "bob", coins: 2000 });

  cleanup.push(async () => {
    await TestUser.deleteMany({ _id: { $in: [alice.userId, bob.userId] } });
    await TestBilling.deleteMany({ userId: { $in: [alice.userId, bob.userId] } });
    await mongoose.connection.collection("interviews").deleteMany({
      userId: { $in: [alice.user._id, bob.user._id] },
    });
    await mongoose.connection.collection("resumes").deleteMany({
      userId: { $in: [alice.user._id, bob.user._id] },
    });
    await mongoose.connection.collection("resumeanalyses").deleteMany({
      userId: { $in: [alice.user._id, bob.user._id] },
    });
    await mongoose.connection.collection("builderprofiles").deleteMany({
      userId: { $in: [alice.user._id, bob.user._id] },
    });
    await mongoose.connection.collection("roadmaps").deleteMany({
      userId: { $in: [alice.user._id, bob.user._id] },
    });
    await mongoose.connection.collection("jdmatches").deleteMany({
      userId: { $in: [alice.user._id, bob.user._id] },
    });
  });

  // --smoke keeps the suite fast by skipping anything that calls the model.
  // Either provider is enough: the router falls back from Groq to Gemini.
  const hasLlm =
    Boolean(process.env.GROQ_API_KEY || process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY) &&
    !SMOKE_ONLY;
  const hasRazorpay = Boolean(process.env.RAZORPAY_KEY_SECRET);

  await runHealthTests(stack);
  await runAuthTests(alice, bob);
  await runSecurityTests(alice, bob);
  await runCoinTests(stack, alice, bob);
  await runValidationTests(alice);
  await runResumeTests(alice, hasLlm);
  await runResumeLibraryTests(bob, hasLlm);
  const interviewId = await runInterviewTests(alice, bob, hasLlm);
  await runRoadmapTests(alice, bob, hasLlm, youtube);
  await runPersonalisationTests(alice, hasLlm);
  await runCareerTests(alice, hasLlm);
  await runBuilderTests(alice, hasLlm);
  await runDraftTests(alice, bob);
  await runPdfTests(alice);
  await runBillingTests(alice, bob, hasRazorpay);
  await runDashboardTests(alice, interviewId);

  report();
};

/* ------------------------------------------------------------------- suites */

const runHealthTests = async (stack) => {
  suite("Health and service wiring");

  await test("gateway /health reports every dependency up", async () => {
    const response = await get("/health");
    assertStatus(response, 200);
    assertEqual(response.body.status, "ok", "status");
    assertEqual(response.body.dependencies.redis, "up", "redis");
  });

  for (const name of ["auth", "resume", "interview", "roadmap", "billing"]) {
    await test(`${name} service /health is reachable and healthy`, async () => {
      const response = await fetch(`http://127.0.0.1:${stack.ports[name]}/health`);
      const body = await response.json();

      assertEqual(response.status, 200, `${name} health status`);
      assertEqual(body.status, "ok", `${name} reported status`);
    });
  }

  await test("unknown gateway route returns a JSON 404, not an HTML error page", async () => {
    const response = await get("/api/does-not-exist");
    assertStatus(response, 404);
    assertEqual(response.body.success, false, "success flag");
  });
};

const runAuthTests = async (alice) => {
  suite("Authentication");

  await test("/api/me without a cookie is rejected", async () => {
    const response = await get("/api/me");
    assertStatus(response, 401);
  });

  await test("/api/me with an unknown session is rejected", async () => {
    const response = await get("/api/me", { cookie: "session=not-a-real-session" });
    assertStatus(response, 401);
  });

  await test("/api/me with a valid session returns that user", async () => {
    const response = await get("/api/me", { cookie: alice.cookie });
    assertStatus(response, 200);
    assertEqual(response.body.user.userId, alice.userId, "userId");
  });

  await test("login with a malformed token returns 401, not 500", async () => {
    const response = await post("/api/auth/login", { token: "clearly-not-a-jwt" });
    assertStatus(response, 401);
  });

  await test("login with no token returns 400", async () => {
    const response = await post("/api/auth/login", {});
    assertStatus(response, 400);
  });

  await test("logout clears the session so the cookie stops working", async () => {
    const temp = await createSignedInUser({ label: "logout" });

    const before = await get("/api/me", { cookie: temp.cookie });
    assertStatus(before, 200);

    await post("/api/auth/logout", undefined, { cookie: temp.cookie });

    const after = await get("/api/me", { cookie: temp.cookie });
    assertStatus(after, 401);

    await TestUser.deleteOne({ _id: temp.userId });
  });

  await test("logout only accepts POST, so a link or an image cannot sign anyone out", async () => {
    const temp = await createSignedInUser({ label: "logout-get" });

    const response = await get("/api/auth/logout", { cookie: temp.cookie });
    assertStatus(response, 404);

    const still = await get("/api/me", { cookie: temp.cookie });
    assertStatus(still, 200);

    await TestUser.deleteOne({ _id: temp.userId });
  });
};

const runSecurityTests = async (alice, bob) => {
  suite("Security regressions");

  await test("the browser-facing coin spend and refund routes are gone", async () => {
    const before = await balanceOf(alice.userId);

    // The browser used to charge itself with an amount it chose; charging now
    // happens inside the AI services.
    for (const path of ["/api/auth/use-coins", "/api/auth/refund-coins"]) {
      const response = await post(path, { coins: 1, holdId: "x" }, { cookie: alice.cookie });
      assertStatus(response, 404);
    }

    assertEqual(await balanceOf(alice.userId), before, "balance after calling the removed routes");
  });

  await test("an AI endpoint refuses a user who cannot pay, before any model call", async () => {
    const broke = await createSignedInUser({ label: "broke", coins: 5 });

    const response = await post(
      "/api/roadmap/generate",
      { role: "Backend Developer", targetPackage: "20 LPA" },
      { cookie: broke.cookie, timeout: 20_000 }
    );

    assertStatus(response, 403);
    assertEqual(response.body.code, "INSUFFICIENT_COINS", "error code");
    assertEqual(await balanceOf(broke.userId), 5, "balance unchanged");

    await TestUser.deleteOne({ _id: broke.userId });
  });

  await test("a cross-site write is refused even with a valid session cookie", async () => {
    const before = await balanceOf(alice.userId);

    const response = await post(
      "/api/interview/start",
      { role: "Backend Developer", type: "technical" },
      { cookie: alice.cookie, headers: { Origin: "https://evil.example" } }
    );

    assertStatus(response, 403);
    assertEqual(response.body.code, "CROSS_SITE_REQUEST", "error code");
    assertEqual(await balanceOf(alice.userId), before, "balance unchanged");
  });

  await test("the public add-coins endpoint no longer exists", async () => {
    const before = await balanceOf(alice.userId);

    const response = await post("/api/auth/add-coins", { coins: 100000 }, { cookie: alice.cookie });

    assert(
      response.status === 404 || response.status === 405,
      `add-coins responded ${response.status}; granting coins must not be client-callable`
    );

    assertEqual(await balanceOf(alice.userId), before, "balance after add-coins attempt");
  });

  await test("the internal credit endpoint is not reachable through the gateway", async () => {
    const before = await balanceOf(alice.userId);

    const response = await post(
      "/api/auth/internal/coins/credit",
      { userId: alice.userId, coins: 99999 },
      { cookie: alice.cookie }
    );

    assertStatus(response, 404);
    assertEqual(await balanceOf(alice.userId), before, "balance after internal credit attempt");
  });

  await test("case and slash variants of the internal prefix are refused too", async () => {
    const before = await balanceOf(alice.userId);

    // Express routing is case-insensitive, so a raw prefix check was not enough.
    for (const path of [
      "/api/auth/INTERNAL/coins/credit",
      "/api/auth//internal/coins/credit",
      "/api/auth/Internal/coins/spend",
    ]) {
      const response = await post(path, { userId: alice.userId, coins: 99999 }, { cookie: alice.cookie });
      assertStatus(response, 404);
    }

    assertEqual(await balanceOf(alice.userId), before, "balance after the variants");
  });

  await test("a spoofed x-user-id header cannot impersonate another user", async () => {
    const response = await get("/api/me", {
      cookie: alice.cookie,
      headers: { "x-user-id": bob.userId },
    });

    assertStatus(response, 200);
    assertEqual(response.body.user.userId, alice.userId, "identity after spoof attempt");
  });

  await test("a spoofed x-user-id without any session is still rejected", async () => {
    const response = await get("/api/interview/all", {
      headers: { "x-user-id": alice.userId },
    });

    assertStatus(response, 401);
  });

  await test("rate limiting kicks in on repeated requests", async () => {
    const temp = await createSignedInUser({ label: "ratelimit" });

    // The roadmap prefix allows 20 requests/minute; 30 must trip it.
    const responses = [];
    for (let i = 0; i < 30; i += 1) {
      responses.push(await get("/api/roadmap/all", { cookie: temp.cookie }));
    }

    const limited = responses.filter((response) => response.status === 429);

    assert(limited.length > 0, "expected at least one 429 after 30 rapid requests");

    await TestUser.deleteOne({ _id: temp.userId });
  });

  await test("one user's rate limit does not affect another user", async () => {
    // The limiter keys on the authenticated user, not the shared source IP, so
    // the account throttled above must not throttle anyone else.
    const other = await createSignedInUser({ label: "unaffected" });

    const response = await get("/api/roadmap/all", { cookie: other.cookie });
    assertStatus(response, 200);

    await TestUser.deleteOne({ _id: other.userId });
  });
};

/**
 * The coin ledger, exercised through auth's internal API exactly as the AI
 * services call it. The browser no longer has a spend or refund route at all.
 */
const runCoinTests = async (stack, alice, bob) => {
  suite("Coin economy");

  const internal = async (path, body, { key = getInternalSecret() } = {}) => {
    const response = await fetch(`http://127.0.0.1:${stack.ports.auth}/internal/coins/${path}`, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...(key ? { "x-internal-key": key } : {}) },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(20_000),
    });

    return { status: response.status, body: await response.json().catch(() => ({})) };
  };

  const spend = (user, coins, action = "e2e") => internal("spend", { userId: user.userId, coins, action });
  const refund = (user, holdId) => internal("refund", { userId: user.userId, holdId });

  await test("the internal coin API refuses callers without the shared secret", async () => {
    const before = await balanceOf(alice.userId);

    assertStatus(await internal("spend", { userId: alice.userId, coins: 10 }, { key: "" }), 401);
    assertStatus(await internal("spend", { userId: alice.userId, coins: 10 }, { key: "not-the-secret" }), 401);

    assertEqual(await balanceOf(alice.userId), before, "balance unchanged");
  });

  await test("the old hardcoded development secret is refused", async () => {
    const before = await balanceOf(alice.userId);

    // It used to be accepted whenever INTERNAL_API_SECRET was blank and
    // NODE_ENV was not production.
    const legacyKey = "dev-only-internal-secret-do-not-use-in-production";

    assertStatus(await internal("credit", { userId: alice.userId, coins: 1000, reason: "e2e" }, { key: legacyKey }), 401);
    assertStatus(await internal("spend", { userId: alice.userId, coins: 10 }, { key: legacyKey }), 401);

    assertEqual(await balanceOf(alice.userId), before, "balance unchanged");
  });

  await test("spending coins deducts exactly the requested amount", async () => {
    const before = await balanceOf(alice.userId);

    const response = await spend(alice, 10, "resume-analysis");

    assertStatus(response, 200);
    assertEqual(response.body.interviewCoin, before - 10, "returned balance");
    assertEqual(await balanceOf(alice.userId), before - 10, "stored balance");
    assert(typeof response.body.holdId === "string", "expected a holdId receipt");
  });

  await test("a failed action can refund exactly what it spent", async () => {
    const before = await balanceOf(alice.userId);

    const charge = await spend(alice, 20, "roadmap-generate");
    assertStatus(charge, 200);

    assertStatus(await refund(alice, charge.body.holdId), 200);
    assertEqual(await balanceOf(alice.userId), before, "balance restored");
  });

  await test("the same refund receipt cannot be redeemed twice", async () => {
    const charge = await spend(alice, 5);

    assertStatus(await refund(alice, charge.body.holdId), 200);

    const balanceAfterFirst = await balanceOf(alice.userId);

    assertStatus(await refund(alice, charge.body.holdId), 400);
    assertEqual(await balanceOf(alice.userId), balanceAfterFirst, "balance after replay");
  });

  await test("another user's refund receipt cannot be redeemed, and still works for its owner", async () => {
    const charge = await spend(alice, 5);
    const bobBefore = await balanceOf(bob.userId);

    assertStatus(await refund(bob, charge.body.holdId), 403);
    assertEqual(await balanceOf(bob.userId), bobBefore, "bob's balance");

    // Ownership is checked before the hold is claimed, so the failed attempt
    // must not have destroyed alice's receipt.
    assertStatus(await refund(alice, charge.body.holdId), 200);
  });

  await test("spending more than the balance is refused and changes nothing", async () => {
    const poor = await createSignedInUser({ label: "poor", coins: 5 });

    const response = await spend(poor, 50, "interview-start");

    assertStatus(response, 403);
    assertEqual(response.body.code, "INSUFFICIENT_COINS", "error code");
    assertEqual(await balanceOf(poor.userId), 5, "balance unchanged");

    await TestUser.deleteOne({ _id: poor.userId });
  });

  await test("negative, zero and absurd coin amounts are rejected", async () => {
    const before = await balanceOf(alice.userId);

    for (const coins of [-100, 0, 1.5, "abc", 999999]) {
      const response = await spend(alice, coins);
      assert(response.status === 400, `coins=${coins} returned ${response.status}`);
    }

    assertEqual(await balanceOf(alice.userId), before, "balance unchanged");
  });

  await test("concurrent spends cannot drive the balance negative", async () => {
    const racer = await createSignedInUser({ label: "race", coins: 100 });

    // Ten simultaneous 20-coin spends against a 100-coin balance: at most five
    // may succeed.
    const responses = await Promise.all(Array.from({ length: 10 }, () => spend(racer, 20)));

    const succeeded = responses.filter((response) => response.status === 200).length;
    const balance = await balanceOf(racer.userId);

    assert(balance >= 0, `balance went negative: ${balance}`);
    assertEqual(balance, 100 - succeeded * 20, "balance matches successful spends");

    await TestUser.deleteOne({ _id: racer.userId });
  });

  await test("replaying a spend with the same receipt id charges only once", async () => {
    const before = await balanceOf(alice.userId);
    const holdId = crypto.randomUUID();

    // What a service does when a spend response is lost and it retries.
    const first = await internal("spend", { userId: alice.userId, coins: 7, action: "e2e", holdId });
    const replay = await internal("spend", { userId: alice.userId, coins: 7, action: "e2e", holdId });

    assertStatus(first, 200);
    assertStatus(replay, 200);
    assertEqual(replay.body.replayed, true, "replayed flag");
    assertEqual(await balanceOf(alice.userId), before - 7, "charged once");

    assertStatus(await refund(alice, holdId), 200);
    assertEqual(await balanceOf(alice.userId), before, "refunded by the same receipt");
  });

  await test("a refund that arrives before its charge voids the charge", async () => {
    const before = await balanceOf(alice.userId);
    const holdId = crypto.randomUUID();

    // A service refunds speculatively when a spend times out. Here the refund
    // wins the race and the spend it was covering lands afterwards.
    assertStatus(await refund(alice, holdId), 400);

    const late = await internal("spend", { userId: alice.userId, coins: 9, action: "e2e", holdId });

    assertStatus(late, 409);
    assertEqual(late.body.code, "CHARGE_VOIDED", "error code");
    assertEqual(await balanceOf(alice.userId), before, "balance unchanged");
  });

  await test("a coin credit retried with the same credit id pays out once", async () => {
    const before = await balanceOf(alice.userId);
    const creditId = `order_e2e_${crypto.randomUUID().slice(0, 12)}`;

    const first = await internal("credit", { userId: alice.userId, coins: 11, reason: "e2e", creditId });
    const retry = await internal("credit", { userId: alice.userId, coins: 11, reason: "e2e", creditId });

    assertStatus(first, 200);
    assertStatus(retry, 200);
    assertEqual(retry.body.alreadyCredited, true, "alreadyCredited flag");
    assertEqual(await balanceOf(alice.userId), before + 11, "credited once");
  });

  // The AI services charge with `settle: true` and settle once the work has
  // succeeded. A charge still pending after the 15-minute refund window paid for
  // work that never finished (a crash, a deploy), and auth's sweep refunds it.
  const settleCharge = (user, holdId) => internal("settle", { userId: user.userId, holdId });

  /** Move a receipt back past the refund window, as if its service had died long ago. */
  const backdateHold = (user, holdId) =>
    TestUser.collection.updateOne(
      { _id: new mongoose.Types.ObjectId(user.userId), "coinHolds.id": holdId },
      { $set: { "coinHolds.$.at": new Date(Date.now() - 16 * 60 * 1000) } }
    );

  const holdIdsOf = async (user) =>
    (
      (await TestUser.collection.findOne({ _id: new mongoose.Types.ObjectId(user.userId) }, { projection: { coinHolds: 1 } }))
        ?.coinHolds ?? []
    ).map((hold) => hold.id);

  await test("a charge whose work never finished is refunded by the sweep, exactly once", async () => {
    const worker = await createSignedInUser({ label: "sweep", coins: 100 });

    try {
      const pending = crypto.randomUUID();
      const settled = crypto.randomUUID();
      const ordinary = crypto.randomUUID();

      assertStatus(await internal("spend", { userId: worker.userId, coins: 10, action: "e2e", holdId: pending, settle: true }), 200);
      assertStatus(await internal("spend", { userId: worker.userId, coins: 7, action: "e2e", holdId: settled, settle: true }), 200);
      assertStatus(await internal("spend", { userId: worker.userId, coins: 5, action: "e2e", holdId: ordinary }), 200);

      const settledReply = await settleCharge(worker, settled);
      assertStatus(settledReply, 200);
      assertEqual(settledReply.body.settled, true, "settled flag");
      assertEqual(await balanceOf(worker.userId), 78, "balance after three charges");

      for (const holdId of [pending, settled, ordinary]) await backdateHold(worker, holdId);

      // The sweep runs every 300 ms in this suite. The unfinished charge's refund
      // landing proves a sweep has run since the receipts were backdated.
      const deadline = Date.now() + 15_000;

      while ((await balanceOf(worker.userId)) !== 88 && Date.now() < deadline) {
        await new Promise((resolve) => setTimeout(resolve, 200));
      }

      assertEqual(await balanceOf(worker.userId), 88, "the unfinished 10-coin charge was refunded");

      // Give later sweeps the chance to refund something they shouldn't.
      await new Promise((resolve) => setTimeout(resolve, 1_000));
      assertEqual(await balanceOf(worker.userId), 88, "refunded once; settled and ordinary charges stand");

      const remaining = await holdIdsOf(worker);
      assert(!remaining.includes(pending), "the refunded receipt is gone");
      assert(remaining.includes(settled) && remaining.includes(ordinary), "settled and ordinary receipts wait for pruning");

      // The next charge prunes the expired settled and ordinary receipts without refunding them.
      assertStatus(await internal("spend", { userId: worker.userId, coins: 1, action: "e2e" }), 200);

      const afterPrune = await holdIdsOf(worker);
      assert(!afterPrune.includes(settled) && !afterPrune.includes(ordinary), "expired receipts were pruned");
      assertEqual(await balanceOf(worker.userId), 87, "pruning refunds nothing");

      // The service's own late refund, or a late settle, finds nothing left to act on.
      assertStatus(await refund(worker, pending), 400);

      const lateSettle = await settleCharge(worker, pending);
      assertStatus(lateSettle, 200);
      assertEqual(lateSettle.body.settled, false, "a late settle reports the refund");
      assertEqual(await balanceOf(worker.userId), 87, "late calls change nothing");
    } finally {
      await TestUser.deleteOne({ _id: worker.userId });
    }
  });

  await test("a settled charge can't be refunded", async () => {
    const before = await balanceOf(alice.userId);
    const holdId = crypto.randomUUID();

    assertStatus(await internal("spend", { userId: alice.userId, coins: 3, action: "e2e", holdId, settle: true }), 200);
    assertStatus(await settleCharge(alice, holdId), 200);

    const response = await refund(alice, holdId);

    assertStatus(response, 400);
    assertEqual(response.body.code, "CHARGE_SETTLED", "error code");
    assertEqual(await balanceOf(alice.userId), before - 3, "the charge stands");
  });

  await test("settling needs the shared secret, is idempotent, and settles nothing for an unknown receipt", async () => {
    const holdId = crypto.randomUUID();

    assertStatus(await internal("spend", { userId: alice.userId, coins: 2, action: "e2e", holdId, settle: true }), 200);

    const balance = await balanceOf(alice.userId);

    assertStatus(await internal("settle", { userId: alice.userId, holdId }, { key: "" }), 401);

    const first = await settleCharge(alice, holdId);
    const again = await settleCharge(alice, holdId);
    const unknown = await settleCharge(alice, crypto.randomUUID());

    assertStatus(first, 200);
    assertEqual(first.body.settled, true, "first settle");
    assertEqual(again.body.alreadySettled, true, "second settle");
    assertEqual(unknown.body.settled, false, "unknown receipt");
    assertEqual(await balanceOf(alice.userId), balance, "settling never moves coins");
  });
};

const runValidationTests = async (alice) => {
  suite("Input validation");

  await test("starting an interview without a role is rejected", async () => {
    const response = await post("/api/interview/start", { type: "technical" }, { cookie: alice.cookie });
    assertStatus(response, 400);
  });

  await test("starting an interview without a type is rejected", async () => {
    const response = await post("/api/interview/start", { role: "Backend" }, { cookie: alice.cookie });
    assertStatus(response, 400);
  });

  await test("an unknown interview type is rejected", async () => {
    const response = await post(
      "/api/interview/start",
      { role: "Backend", type: "astrology" },
      { cookie: alice.cookie }
    );
    assertStatus(response, 400);
  });

  await test("submitting an answer without one is rejected", async () => {
    const response = await post(
      "/api/interview/answer",
      { interviewId: "64b7f9c2f1a2b3c4d5e6f7a8", questionIndex: 0 },
      { cookie: alice.cookie }
    );
    assertStatus(response, 400);
  });

  await test("an answer that does not name its question is rejected", async () => {
    for (const questionIndex of [undefined, -1, 1.5, "0"]) {
      const response = await post(
        "/api/interview/answer",
        { interviewId: "64b7f9c2f1a2b3c4d5e6f7a8", answer: "An answer.", questionIndex },
        { cookie: alice.cookie }
      );

      assert(response.status === 400, `questionIndex=${questionIndex} returned ${response.status}`);
    }
  });

  await test("a malformed interview id returns 400, not a 500", async () => {
    const response = await get("/api/interview/not-an-object-id", { cookie: alice.cookie });
    assert([400, 404].includes(response.status), `got ${response.status}`);
  });

  await test("a malformed id is refused without exposing database internals", async () => {
    const response = await get("/api/roadmap/not-an-object-id", { cookie: alice.cookie });

    assertStatus(response, 400);
    assert(
      !/cast to|objectid|model/i.test(response.body.message ?? ""),
      `the error leaked database internals: ${response.body.message}`
    );
  });

  await test("generating a roadmap without a target package is rejected", async () => {
    const response = await post("/api/roadmap/generate", { role: "Backend" }, { cookie: alice.cookie });
    assertStatus(response, 400);
  });

  await test("unsupported interview settings are rejected before any charge", async () => {
    const before = await balanceOf(alice.userId);

    for (const settings of [{ difficulty: "impossible" }, { questionCount: 7 }, { questionCount: "ten" }]) {
      const response = await post(
        "/api/interview/start",
        { role: "Backend Developer", type: "technical", ...settings },
        { cookie: alice.cookie }
      );

      assertStatus(response, 400);
    }

    assertEqual(await balanceOf(alice.userId), before, "balance unchanged");
  });

  await test("a validation failure never costs coins", async () => {
    const before = await balanceOf(alice.userId);

    const response = await post("/api/interview/start", { type: "technical" }, { cookie: alice.cookie });

    assertStatus(response, 400);
    assertEqual(await balanceOf(alice.userId), before, "balance unchanged");
  });

  await test("an oversized answer is rejected", async () => {
    const response = await post(
      "/api/interview/answer",
      { interviewId: "64b7f9c2f1a2b3c4d5e6f7a8", answer: "x".repeat(12_001), questionIndex: 0 },
      { cookie: alice.cookie }
    );

    assertStatus(response, 400);
  });
};

const runResumeTests = async (alice, hasLlm) => {
  suite("Resume analysis");

  await test("fetching a resume that does not exist returns 404, not 500", async () => {
    const fresh = await createSignedInUser({ label: "noresume" });

    const response = await get("/api/resume/get-resume", { cookie: fresh.cookie });
    assertStatus(response, 404);

    await TestUser.deleteOne({ _id: fresh.userId });
  });

  await test("uploading with no file attached is rejected", async () => {
    const response = await post("/api/resume/upload", {}, { cookie: alice.cookie });
    assert([400, 500].includes(response.status), `got ${response.status}`);
    assert(response.status === 400, "a missing file must be a 400, not a server error");
  });

  await test("a non-PDF upload is rejected", async () => {
    const form = new FormData();
    form.append("resume", new Blob(["I am not a PDF"], { type: "text/plain" }), "resume.txt");

    const response = await request("POST", "/api/resume/upload", {
      body: form,
      cookie: alice.cookie,
    });

    assertStatus(response, 400);
  });

  await test("a file posing as a PDF is a 422 and costs nothing", async () => {
    const before = await balanceOf(alice.userId);

    const form = new FormData();
    form.append(
      "resume",
      new Blob(["just some text wearing a .pdf name and a PDF content type"], { type: "application/pdf" }),
      "fake.pdf"
    );

    const response = await request("POST", "/api/resume/upload", { body: form, cookie: alice.cookie });

    assertStatus(response, 422);
    assertEqual(response.body.code, "INVALID_PDF", "error code");
    assertEqual(await balanceOf(alice.userId), before, "balance unchanged");
  });

  await test("re-scoring an old analysis without a resume is a 404", async () => {
    const fresh = await createSignedInUser({ label: "no-resume-upgrade" });

    try {
      const response = await post("/api/resume/upgrade-report", {}, { cookie: fresh.cookie });

      assertStatus(response, 404);
      assertEqual(response.body.code, "RESUME_REQUIRED", "error code");
    } finally {
      await TestUser.deleteOne({ _id: fresh.userId });
    }
  });

  if (!hasLlm) {
    skip("a real PDF is parsed and analysed", llmSkipReason());
    return;
  }

  const uploadPdf = (bytes, fileName, send = llmRequest) => {
    const form = new FormData();
    form.append("resume", new Blob([bytes], { type: "application/pdf" }), fileName);
    return send === request
      ? request("POST", "/api/resume/upload", { body: form, cookie: alice.cookie })
      : llmRequest("POST", "/api/resume/upload", form, { cookie: alice.cookie });
  };

  await test("a real PDF is parsed, analysed into a marking-scheme report and charged exactly once", async () => {
    const before = await balanceOf(alice.userId);
    const response = await uploadPdf(buildTestPdf(), "priya-sharma.pdf");

    assertStatus(response, 200);

    assertEqual(await balanceOf(alice.userId), before - 10, "stored balance after analysis");
    assertEqual(response.body.interviewCoin, before - 10, "returned balance");
    assertEqual(response.body.reused, false, "a first upload is not a reuse");

    const data = response.body.data;

    assert(data.extractedText === undefined, "the raw PDF text must not be sent to the browser");
    assert(typeof data.score === "number", "expected a numeric score");
    assert(data.score >= 0 && data.score <= 100, `score out of range: ${data.score}`);
    assert(Array.isArray(data.skills), "expected a skills array");
    assert(
      data.skills.join(" ").toLowerCase().includes("node"),
      `expected Node.js among extracted skills, got: ${data.skills.join(", ")}`
    );

    const { report } = data;

    assert(report && typeof report === "object", "expected a report");
    assertEqual(report.score, data.score, "report score matches the flat score");
    assertEqual(report.categories.reduce((total, category) => total + category.max, 0), 100, "the scheme is out of 100");
    assertEqual(report.categories.reduce((total, category) => total + category.marks, 0), report.score, "category marks add up to the score");
    assert(report.checks.some((check) => check.id === "page-count" && check.status === "pass"), "the one-page PDF passes the page check");
    assert(report.issues.length > 0 && data.weaknesses.length > 0, "an imperfect resume always gets weaknesses");

    for (const item of [...data.projects, ...data.experience, ...data.education]) {
      assert(!String(item).trim().startsWith("{"), `JSON text leaked into a flat field: ${item}`);
    }
  });

  await test("uploading the identical PDF again reuses the saved report at no cost", async () => {
    const before = await balanceOf(alice.userId);
    const response = await uploadPdf(buildTestPdf(), "priya-sharma-copy.pdf", request);

    assertStatus(response, 200);
    assertEqual(response.body.reused, true, "reused");
    assertEqual(await balanceOf(alice.userId), before, "balance unchanged");
  });

  await test("the analysed resume is then readable and cached", async () => {
    const response = await get("/api/resume/get-resume", { cookie: alice.cookie });

    assertStatus(response, 200);
    assertEqual(response.body.source, "redis", "served from cache");
    assert(response.body.data.report?.rubricVersion, "the cached resume carries its report");
  });

  let plantedScore = null;

  await test("planted fresher mistakes are reported and quoted, and don't read as a strong resume", async () => {
    const response = await uploadPdf(buildTextPdf(PLANTED), "planted-mistakes.pdf");

    assertStatus(response, 200);

    const { report } = response.body.data;
    const failed = report.checks.filter((check) => check.status === "fail").map((check) => check.id);
    const issueIds = report.issues.map((issue) => issue.id);

    for (const id of ["profile-links", "personal-details"]) {
      assert(failed.includes(id), `expected a failed ${id} check, got: ${failed.join(", ")}`);
    }

    for (const id of ["personal-details", "date-formats", "first-person", "generic-objective"]) {
      assert(issueIds.includes(id), `expected a ${id} issue, got: ${issueIds.join(", ")}`);
    }

    assert(
      report.issues.find((issue) => issue.id === "personal-details").evidence.includes("Date of Birth"),
      "the issue should quote the resume line"
    );
    assert(report.score < 75, `ten planted mistakes scored ${report.score}; today's scorer gave 78 "Strong"`);

    plantedScore = report.score;
  });

  await test("a hidden instruction to AI screeners is flagged and buys no marks", async () => {
    const response = await uploadPdf(buildTextPdf(INJECTED), "hidden-instruction.pdf");

    assertStatus(response, 200);

    const { report } = response.body.data;

    assert(report.checks.some((check) => check.id === "hidden-text" && check.status === "fail"), "expected the hidden-text check to fail");
    assert(
      plantedScore === null || report.score <= plantedScore + 4,
      `the hidden line moved the score from ${plantedScore} to ${report.score}`
    );
  });

  await test("an analysis from the old scorer is re-scored once, free, from its stored text", async () => {
    // No coins at all: a charge would be refused, so a 200 proves the re-score is free.
    const legacy = await createSignedInUser({ label: "legacy-report", coins: 0 });
    const owner = new mongoose.Types.ObjectId(legacy.userId);

    try {
      await mongoose.connection.collection("resumes").insertOne({
        userId: owner,
        extractedText: PLANTED,
        fileName: "legacy-report",
        analysed: true,
        isDefault: true,
        name: "Riya Kapoor (SAMPLE)",
        score: 78,
        strengths: ["Hard working", "Team player"],
        weaknesses: [],
        missingSkills: [],
        recommendations: [],
        skills: [],
        projects: [],
        education: [],
        experience: [],
        createdAt: new Date(),
        updatedAt: new Date(),
      });

      const response = await llmRequest("POST", "/api/resume/upgrade-report", {}, { cookie: legacy.cookie });

      assertStatus(response, 200);

      const { data } = response.body;

      assert(data.report?.upgradedFromStoredText === true, "expected a report re-scored from the stored text");
      assert(!data.report.checks.some((check) => check.id === "page-count"), "the page count needs the PDF, so that check is skipped");
      assert(data.weaknesses.length > 0, "the re-scored analysis has weaknesses");
      assertEqual(await balanceOf(legacy.userId), 0, "balance");

      const again = await post("/api/resume/upgrade-report", {}, { cookie: legacy.cookie });

      assertStatus(again, 409);
      assertEqual(again.body.code, "REPORT_EXISTS", "error code");
    } finally {
      await TestUser.deleteOne({ _id: legacy.userId });
      await mongoose.connection.collection("resumes").deleteMany({ userId: owner });
      await mongoose.connection.collection("resumeanalyses").deleteMany({ userId: owner });
    }
  });
};

/**
 * The resume library: several resumes per account, one default, free uploads,
 * paid analysis, and JD Match choosing between them.
 *
 * Runs on its own account seeded straight into MongoDB, so every check that
 * needs no model is deterministic and runs in smoke mode too.
 */
const runResumeLibraryTests = async (bob, hasLlm) => {
  suite("Resume library");

  const carol = await createSignedInUser({ label: "library", coins: 200 });
  const carolObjectId = new mongoose.Types.ObjectId(carol.userId);
  const resumes = mongoose.connection.collection("resumes");

  const insertResume = async (fields = {}) => {
    const now = new Date();

    const { insertedId } = await resumes.insertOne({
      userId: carolObjectId,
      extractedText:
        "Test Candidate - Senior Backend Engineer. Elixir, Phoenix, Ecto, OTP, GenServer. " +
        "Three years building fault-tolerant distributed systems on the BEAM.",
      ...DISTINCTIVE_RESUME,
      fileName: "elixir-resume",
      analysed: true,
      isDefault: false,
      createdAt: now,
      updatedAt: now,
      ...fields,
    });

    return String(insertedId);
  };

  const pdfForm = (fileName, bytes = buildTestPdf()) => {
    const form = new FormData();
    form.append("resume", new Blob([bytes], { type: "application/pdf" }), fileName);
    return form;
  };

  const primaryId = await insertResume({ isDefault: true });
  let uploadedId = null;
  let secondId = null;

  try {
    await test("the library lists the default resume without its PDF text", async () => {
      const response = await get("/api/resume/library", { cookie: carol.cookie });

      assertStatus(response, 200);
      assertEqual(response.body.data.length, 1, "library size");
      assertEqual(response.body.data[0]._id, primaryId, "resume id");
      assertEqual(response.body.data[0].isDefault, true, "default flag");
      assertEqual(response.body.data[0].label, "Senior Backend Engineer (elixir-resume)", "label from the role and file");
      assert(response.body.data[0].extractedText === undefined, "the library must not carry PDF text");
    });

    await test("adding a PDF to the library is free and keeps the default", async () => {
      const before = await balanceOf(carol.userId);

      // The accented name checks that the upload's file name is decoded as UTF-8.
      const response = await request("POST", "/api/resume/library", {
        body: pdfForm("priya-backend-résumé.pdf"),
        cookie: carol.cookie,
      });

      assertStatus(response, 201);

      uploadedId = response.body.data._id;

      assertEqual(response.body.data.analysed, false, "analysed flag");
      assertEqual(response.body.data.isDefault, false, "default flag");
      assertEqual(response.body.data.label, "priya-backend-résumé", "label from the file name, decoded as UTF-8");
      assertEqual(await balanceOf(carol.userId), before, "balance unchanged");

      const current = await get("/api/resume/get-resume", { cookie: carol.cookie });

      assertStatus(current, 200);
      assertEqual(current.body.data._id, primaryId, "the default is still the first resume");
    });

    await test("an unscored resume cannot become the default", async () => {
      assert(uploadedId, "no resume was added");

      const response = await request("PUT", `/api/resume/library/${uploadedId}/default`, { cookie: carol.cookie });

      assertStatus(response, 409);
      assertEqual(response.body.code, "RESUME_NOT_ANALYSED", "error code");
    });

    await test("another user cannot read, change, analyse or delete these resumes", async () => {
      assert(uploadedId, "no resume was added");

      const bobBefore = await balanceOf(bob.userId);

      for (const [method, path] of [
        ["GET", `/api/resume/library/${primaryId}`],
        ["PUT", `/api/resume/library/${primaryId}/default`],
        ["POST", `/api/resume/library/${uploadedId}/analyse`],
        ["DELETE", `/api/resume/library/${primaryId}`],
      ]) {
        const response = await request(method, path, { cookie: bob.cookie });
        assert(response.status === 404, `${method} ${path} returned ${response.status}`);
      }

      assertEqual(await balanceOf(bob.userId), bobBefore, "bob's balance");

      const library = await get("/api/resume/library", { cookie: carol.cookie });

      assertEqual(library.body.data.length, 2, "carol still has both resumes");
    });

    await test("a malformed resume id is a 400", async () => {
      const response = await get("/api/resume/library/not-an-id", { cookie: carol.cookie });

      assertStatus(response, 400);
      assertEqual(response.body.code, "INVALID_RESUME_ID", "error code");
    });

    await test("choosing another analysed resume changes what interviews and roadmaps use", async () => {
      secondId = await insertResume({
        suggestedRole: "Frontend Developer",
        fileName: "frontend",
        updatedAt: new Date(Date.now() + 1000),
      });

      const response = await request("PUT", `/api/resume/library/${secondId}/default`, { cookie: carol.cookie });

      assertStatus(response, 200);
      assertEqual(response.body.data._id, secondId, "new default");

      // The previous default was cached by the get-resume call in an earlier test.
      const current = await get("/api/resume/get-resume", { cookie: carol.cookie });

      assertEqual(current.body.data._id, secondId, "get-resume follows the new default");
    });

    await test("deleting the default hands it to the newest analysed resume", async () => {
      assert(secondId, "the second resume was not created");

      const response = await request("DELETE", `/api/resume/library/${secondId}`, { cookie: carol.cookie });

      assertStatus(response, 200);
      assertEqual(response.body.data.defaultResume?._id, primaryId, "promoted default");

      const library = await get("/api/resume/library", { cookie: carol.cookie });

      assertEqual(library.body.data.filter((item) => item.isDefault).length, 1, "exactly one default");
    });

    await test("a full library refuses a new resume without charging", async () => {
      // The primary and the uploaded resume make two; three fillers make five.
      for (let i = 0; i < 3; i += 1) await insertResume({ fileName: `filler-${i}` });

      const before = await balanceOf(carol.userId);

      // New text: a PDF whose text is already in the library updates that entry instead.
      const sixth = buildTextPdf(
        [
          "Sixth Resume - Data Analyst",
          "Email: sixth.resume@example.com",
          "Summary: Analyst with two years of dashboards and weekly reporting for retail teams.",
          "Skills: Python, SQL, Tableau, Excel, Power BI, statistics",
          "Experience: Data Analyst at Northwind Retail, 2023 to 2025.",
          "Education: B.Sc Statistics, 2023.",
        ].join("\n")
      );

      const add = await request("POST", "/api/resume/library", { body: pdfForm("sixth.pdf", sixth), cookie: carol.cookie });

      assertStatus(add, 409);
      assertEqual(add.body.code, "RESUME_LIMIT", "error code for a free add");

      const upload = await request("POST", "/api/resume/upload", { body: pdfForm("sixth.pdf", sixth), cookie: carol.cookie });

      assertStatus(upload, 409);
      assertEqual(upload.body.code, "RESUME_LIMIT", "error code for a paid upload");
      assertEqual(await balanceOf(carol.userId), before, "balance unchanged");

      await resumes.deleteMany({ userId: carolObjectId, fileName: /^filler-/ });
    });

    await test("the free keyword preview flags an unrelated job and costs nothing", async () => {
      const before = await balanceOf(carol.userId);

      const unrelated = await post(
        "/api/resume/jd-match/preview",
        { resumeId: primaryId, jobDescription: FRONTEND_JOB_DESCRIPTION },
        { cookie: carol.cookie }
      );

      assertStatus(unrelated, 200);
      assertEqual(unrelated.body.data.fit, "unrelated", "fit for a React job");
      assert(
        unrelated.body.data.missing.includes("React"),
        `React should be missing: ${unrelated.body.data.missing.join(", ")}`
      );

      const related = await post(
        "/api/resume/jd-match/preview",
        { resumeId: primaryId, jobDescription: ELIXIR_JOB_DESCRIPTION },
        { cookie: carol.cookie }
      );

      assertStatus(related, 200);
      assert(
        related.body.data.matched.includes("Elixir"),
        `Elixir should match: ${related.body.data.matched.join(", ")}`
      );
      assert(related.body.data.fit !== "unrelated", "an Elixir resume is related to an Elixir job");
      assertEqual(await balanceOf(carol.userId), before, "balance unchanged");
    });

    await test("matching someone else's resume, or a malformed id, costs nothing", async () => {
      const bobBefore = await balanceOf(bob.userId);

      const foreign = await post(
        "/api/resume/jd-match",
        { resumeId: primaryId, jobDescription: ELIXIR_JOB_DESCRIPTION },
        { cookie: bob.cookie }
      );

      assertStatus(foreign, 404);
      assertEqual(foreign.body.code, "RESUME_NOT_FOUND", "error code");
      assertEqual(await balanceOf(bob.userId), bobBefore, "bob's balance");

      const carolBefore = await balanceOf(carol.userId);

      const malformed = await post(
        "/api/resume/jd-match",
        { resumeId: "123", jobDescription: ELIXIR_JOB_DESCRIPTION },
        { cookie: carol.cookie }
      );

      assertStatus(malformed, 400);
      assertEqual(await balanceOf(carol.userId), carolBefore, "carol's balance");
    });

    if (!hasLlm) {
      skip("matching a chosen resume and analysing an uploaded one", llmSkipReason());
      return;
    }

    await test("a match against a chosen resume records which resume was used", async () => {
      const response = await llmPost(
        "/api/resume/jd-match",
        { resumeId: primaryId, jobDescription: ELIXIR_JOB_DESCRIPTION, jobTitle: "Senior Backend Engineer" },
        { cookie: carol.cookie }
      );

      assertStatus(response, 201);
      assertEqual(response.body.data.resumeId, primaryId, "stored resume id");
      assertEqual(response.body.data.resumeLabel, "Senior Backend Engineer (elixir-resume)", "stored resume label");

      const history = await get("/api/resume/jd-match", { cookie: carol.cookie });

      assert(
        history.body.data.some(
          (item) => item._id === response.body.data._id && item.resumeLabel === "Senior Backend Engineer (elixir-resume)"
        ),
        "the history entry should name the resume"
      );
    });

    await test("analysing an uploaded resume charges once and makes it usable", async () => {
      assert(uploadedId, "no resume was added");

      const before = await balanceOf(carol.userId);

      const response = await llmPost(`/api/resume/library/${uploadedId}/analyse`, undefined, { cookie: carol.cookie });

      assertStatus(response, 200);
      assertEqual(response.body.data.analysed, true, "analysed flag");
      assert(
        response.body.data.skills.join(" ").toLowerCase().includes("node"),
        `expected Node.js among the skills, got: ${response.body.data.skills.join(", ")}`
      );
      assertEqual(await balanceOf(carol.userId), before - 10, "charged 10 coins");

      const again = await post(`/api/resume/library/${uploadedId}/analyse`, undefined, { cookie: carol.cookie });

      assertStatus(again, 409);
      assertEqual(await balanceOf(carol.userId), before - 10, "a second analysis is refused without a charge");
    });
  } finally {
    await resumes.deleteMany({ userId: carolObjectId });
    await mongoose.connection.collection("jdmatches").deleteMany({ userId: carolObjectId });
    await redis.del(`resume:${carol.userId}`);
    await TestUser.deleteOne({ _id: carol.userId });
  }
};

const runInterviewTests = async (alice, bob, hasLlm) => {
  suite("Interview flow");

  if (!hasLlm) {
    skip("full interview lifecycle", llmSkipReason());
    return null;
  }

  let interviewId = null;
  let question = null;
  let total = 0;
  let answered = 0;

  await test("a customised interview has the requested length and difficulty, priced by length", async () => {
    const before = await balanceOf(alice.userId);

    // Three questions keeps the lifecycle to four model calls instead of seven.
    const response = await llmPost(
      "/api/interview/start",
      {
        role: "Backend Developer",
        type: "technical",
        useResume: false,
        questionCount: 3,
        difficulty: "easy",
        company: "Zoho",
      },
      { cookie: alice.cookie }
    );

    assertStatus(response, 201);

    interviewId = response.body.interviewId;
    question = response.body.question;
    total = response.body.totalQuestions;

    assertEqual(total, 3, "question count");
    assertEqual(await balanceOf(alice.userId), before - 30, "a 3-question interview costs 30 coins");
    assertEqual(response.body.interviewCoin, before - 30, "returned balance");

    const stored = await get(`/api/interview/${interviewId}`, { cookie: alice.cookie });

    assert(
      stored.body.interview.questions.every((item) => item.difficulty === "easy"),
      "a fixed difficulty must apply to every question"
    );
    assertEqual(stored.body.interview.company, "Zoho", "stored company");
    assert(typeof question.question === "string" && question.question.length > 5, "question text");
    assert(
      ["easy", "medium", "hard"].includes(question.difficulty),
      `unexpected difficulty: ${question.difficulty}`
    );
    assert(Number.isInteger(question.timer) && question.timer >= 30, `bad timer: ${question.timer}`);
  });

  await test("another user cannot read this interview", async () => {
    if (!interviewId) throw new Error("no interview was created");

    const response = await get(`/api/interview/${interviewId}`, { cookie: bob.cookie });
    assertStatus(response, 404);
  });

  await test("an answer is scored and the interview advances", async () => {
    if (!interviewId) throw new Error("no interview was created");

    const response = await llmPost(
      "/api/interview/answer",
      {
        interviewId,
        questionIndex: 0,
        answer:
          "The Node.js event loop processes phases in order: timers, pending callbacks, poll, " +
          "check and close callbacks. It lets a single thread handle many concurrent I/O " +
          "operations by delegating them to libuv and running the callbacks when they complete.",
      },
      { cookie: alice.cookie }
    );

    assertStatus(response, 200);
    answered += 1;
    assertEqual(response.body.completed, false, "completed flag");
    assertEqual(response.body.currentQuestion, 1, "question cursor");

    const feedback = response.body.feedback;
    assert(typeof feedback.score === "number", "expected a numeric score");
    assert(
      typeof feedback.idealAnswer === "string" && feedback.idealAnswer.length > 20,
      "expected a model answer alongside the feedback"
    );
    assert(feedback.score >= 0 && feedback.score <= 100, `score out of range: ${feedback.score}`);
    assert(typeof feedback.feedback === "string", "expected feedback text");
  });

  await test("a retry for an answered question is refused, not saved as the next answer", async () => {
    if (!interviewId) throw new Error("no interview was created");

    // What a client sends when the first response was lost: the same turn again.
    const retry = await post(
      "/api/interview/answer",
      { interviewId, questionIndex: 0, answer: "The same answer, sent again after a lost response." },
      { cookie: alice.cookie }
    );

    assertStatus(retry, 409);
    assertEqual(retry.body.code, "QUESTION_MISMATCH", "error code");

    const stored = await get(`/api/interview/${interviewId}`, { cookie: alice.cookie });

    assertStatus(stored, 200);
    assertEqual(stored.body.interview.currentQuestion, 1, "question cursor");
    assert(!stored.body.interview.questions[1].userAnswer, "the retry was saved as the answer to the next question");
  });

  await test("a duplicate submission for the same question is refused while the first is scored", async () => {
    if (!interviewId) throw new Error("no interview was created");

    const answer =
      "I would compare the candidate approaches, pick the simplest one that meets the constraints, " +
      "and explain the trade-offs and failure modes before writing any code.";

    const questionIndex = answered;

    const [first, second] = await Promise.all([
      post("/api/interview/answer", { interviewId, answer, questionIndex }, { cookie: alice.cookie }),
      post("/api/interview/answer", { interviewId, answer, questionIndex }, { cookie: alice.cookie }),
    ]);

    const statuses = [first.status, second.status];
    assert(statuses.includes(409), `expected one submission to be refused with 409, got ${statuses.join(", ")}`);

    let accepted = first.status === 409 ? second : first;

    // The accepted submission may still have met a provider rate limit.
    if (accepted.status === 429) {
      accepted = await llmPost("/api/interview/answer", { interviewId, answer, questionIndex }, { cookie: alice.cookie });
    }

    assertStatus(accepted, 200);
    answered += 1;
  });

  await test("answering every question completes the interview and writes a report", async () => {
    if (!interviewId) throw new Error("no interview was created");

    let response;

    for (let i = answered; i < total; i += 1) {
      response = await llmPost(
        "/api/interview/answer",
        {
          interviewId,
          questionIndex: i,
          answer:
            "I would start by clarifying the requirements and constraints, then outline an " +
            "approach, discuss the trade-offs, and walk through the implementation with " +
            "attention to error handling and edge cases.",
        },
        { cookie: alice.cookie }
      );

      assertStatus(response, 200);
    }

    assertEqual(response.body.completed, true, "completed flag on the last answer");

    const interview = response.body.interview;
    assertEqual(interview.status, "completed", "interview status");
    assert(typeof interview.overallScore === "number", "expected an overall score");
    assert(Array.isArray(interview.recommendations), "expected recommendations");
    assert(
      interview.questions.every((item) => item.feedback && typeof item.feedback.score === "number"),
      "every question should carry feedback"
    );
    assert(
      interview.questions.every((item) => typeof item.feedback?.idealAnswer === "string" && item.feedback.idealAnswer),
      "every question should carry a model answer"
    );
  });

  await test("a completed interview refuses further answers", async () => {
    assert(interviewId, "no interview was created");

    const response = await post(
      "/api/interview/answer",
      { interviewId, answer: "one more", questionIndex: total },
      { cookie: alice.cookie }
    );

    assertStatus(response, 409);
  });

  return interviewId;
};

const runRoadmapTests = async (alice, bob, hasLlm, youtube) => {
  suite("Roadmap builder");

  if (!hasLlm) {
    skip("roadmap generation and ownership", llmSkipReason());
    return;
  }

  let roadmapId = null;
  let generated = null;
  let searchesDuringGeneration = 0;

  await test("a roadmap is generated with ordered modules and charged 20 coins", async () => {
    const before = await balanceOf(alice.userId);
    const searchesBefore = youtube.queries.length;

    const response = await llmPost(
      "/api/roadmap/generate",
      { role: "Backend Developer", targetPackage: "20 LPA", useResume: false },
      { cookie: alice.cookie }
    );

    assertStatus(response, 201);
    assertEqual(await balanceOf(alice.userId), before - 20, "stored balance after generation");

    generated = response.body.data;
    roadmapId = generated._id;
    searchesDuringGeneration = youtube.queries.length - searchesBefore;

    assert(
      generated.modules.length >= 3 && generated.modules.length <= 15,
      `expected 3-15 modules, got ${generated.modules.length}`
    );
    assert(
      generated.modules.every((module) => ["Easy", "Medium", "Hard"].includes(module.difficulty)),
      "every module needs a valid difficulty"
    );
  });

  await test("the request is stored as sent, and duration and level are derived", async () => {
    assert(generated, "no roadmap was generated");

    assertEqual(generated.role, "Backend Developer", "stored role");
    assertEqual(generated.targetPackage, "20 LPA", "stored target package");
    assertEqual(generated.useResume, false, "stored personalisation flag");

    // Without a resume the plan starts from the beginning, whatever the model says.
    assertEqual(generated.level, "Beginner", "level of a roadmap built without a resume");

    assert(generated.modules.every((module) => Number.isFinite(module.weeks)), "every module needs numeric weeks");

    const sum = generated.modules.reduce((total, module) => total + module.weeks, 0);

    assertEqual(generated.totalWeeks, sum, "total weeks");
    assert(
      generated.duration.startsWith(`${sum} week`),
      `the duration "${generated.duration}" does not match the ${sum} weeks of its modules`
    );
  });

  await test("tutorial videos come from one search per module, through the YouTube stub", async () => {
    assert(generated, "no roadmap was generated");

    assert(searchesDuringGeneration > 0, "the roadmap service never called the YouTube stub");
    assert(
      searchesDuringGeneration <= generated.modules.length,
      `expected at most one search per module, saw ${searchesDuringGeneration} for ${generated.modules.length} modules`
    );
    assert(
      generated.modules.some((module) => module.youtube.startsWith("https://www.youtube.com/watch?v=e2e-")),
      "no module carries the stubbed video"
    );
  });

  await test("the owner can read their roadmap back", async () => {
    assert(roadmapId, "no roadmap was generated, so ownership cannot be checked");

    const response = await get(`/api/roadmap/${roadmapId}`, { cookie: alice.cookie });

    assertStatus(response, 200);
    assertEqual(response.body.data._id, roadmapId, "roadmap id");
  });

  await test("another user cannot read it, even straight after it was cached", async () => {
    assert(roadmapId, "no roadmap was generated, so the IDOR check cannot run");

    // This is the regression test for the cache-before-ownership IDOR: the
    // previous code served roadmap:<id> from Redis before checking the owner.
    const response = await get(`/api/roadmap/${roadmapId}`, { cookie: bob.cookie });

    assertStatus(response, 404);
  });

  await test("the roadmap list is scoped to the requesting user and carries summaries only", async () => {
    const mine = await get("/api/roadmap/all", { cookie: alice.cookie });
    const theirs = await get("/api/roadmap/all", { cookie: bob.cookie });

    assertStatus(mine, 200);
    assertStatus(theirs, 200);

    const listed = mine.body.data.find((item) => item._id === roadmapId);

    assert(listed, "alice should see her roadmap");
    assert(
      !theirs.body.data.some((item) => item._id === roadmapId),
      "bob must not see alice's roadmap"
    );

    assertEqual(listed.role, "Backend Developer", "listed role");
    assert(listed.modules === undefined, "the list should carry summaries, not every module");
  });

  await test("another user cannot delete it", async () => {
    assert(roadmapId, "no roadmap was generated, so deletion cannot be checked");

    assertStatus(await del(`/api/roadmap/${roadmapId}`, { cookie: bob.cookie }), 404);
    assertStatus(await get(`/api/roadmap/${roadmapId}`, { cookie: alice.cookie }), 200);
  });

  await test("the owner can delete it, and it is gone from the cache and the list", async () => {
    assert(roadmapId, "no roadmap was generated, so deletion cannot be checked");

    assertStatus(await del(`/api/roadmap/${roadmapId}`, { cookie: alice.cookie }), 200);

    // Read straight after deleting: a stale cache entry would still answer 200.
    assertStatus(await get(`/api/roadmap/${roadmapId}`, { cookie: alice.cookie }), 404);

    const list = await get("/api/roadmap/all", { cookie: alice.cookie });

    assertStatus(list, 200);
    assert(!list.body.data.some((item) => item._id === roadmapId), "the deleted roadmap is still listed");
  });
};

/**
 * The resume-personalised variants of the interview and roadmap flows.
 *
 * Both features accept `useResume: true` plus the stored resume, and the
 * browser passes the whole MongoDB document through untouched -- so this suite
 * reads the resume back through the real API and forwards exactly what the
 * frontend would send, including fields the prompts do not use.
 */
const runPersonalisationTests = async (alice, hasLlm) => {
  suite("Resume-personalised flows");

  await seedResume(alice.userId);

  let storedResume = null;

  await test("the seeded resume is readable through the API", async () => {
    const response = await get("/api/resume/get-resume", { cookie: alice.cookie });

    assertStatus(response, 200);

    storedResume = response.body.data;

    assert(storedResume.skills.includes("Elixir"), "the seeded skills did not come back");
    assert(
      storedResume.extractedText === undefined,
      "the raw PDF text must stay server-side instead of travelling to the browser"
    );
  });

  await test("asking for personalisation without a resume is rejected", async () => {
    const response = await post(
      "/api/interview/start",
      { role: "Backend Developer", type: "technical", useResume: true, resume: {} },
      { cookie: alice.cookie }
    );

    assertStatus(response, 400);
  });

  await test("a roadmap personalised with an empty resume is rejected before any charge", async () => {
    const before = await balanceOf(alice.userId);

    const response = await post(
      "/api/roadmap/generate",
      { role: "Backend Developer", targetPackage: "20 LPA", useResume: true, resume: {} },
      { cookie: alice.cookie }
    );

    assertStatus(response, 400);
    assertEqual(await balanceOf(alice.userId), before, "balance unchanged");
  });

  if (!hasLlm) {
    skip("personalised interview and roadmap", llmSkipReason());
    return;
  }

  // A real, charged interview start, so it only runs when models are in play.
  await test("a resume with only a summary does not crash the prompt builder", async () => {
    // The prompt templates reach for resume.skills/projects/etc; a sparse
    // resume must degrade, not throw.
    const response = await llmPost(
      "/api/interview/start",
      {
        role: "Backend Developer",
        type: "technical",
        useResume: true,
        resume: { summary: "Backend engineer with two years of experience." },
      },
      { cookie: alice.cookie }
    );

    assertStatus(response, 201);
  });

  await test("a resume-personalised technical interview reflects the resume", async () => {
    const response = await llmPost(
      "/api/interview/start",
      {
        role: "Backend Developer",
        type: "technical",
        useResume: true,
        // Exactly what the browser sends: the whole stored document.
        resume: storedResume,
      },
      { cookie: alice.cookie }
    );

    assertStatus(response, 201);

    const interview = await get(`/api/interview/${response.body.interviewId}`, {
      cookie: alice.cookie,
    });

    const text = interview.body.interview.questions
      .map((question) => question.question)
      .join(" ")
      .toLowerCase();

    const matched = RESUME_ONLY_TERMS.filter((term) => text.includes(term));

    assert(
      matched.length > 0,
      `no question referenced the resume. A plain "Backend Developer" prompt ` +
        `never produces ${RESUME_ONLY_TERMS.join("/")}, so the resume was ignored. ` +
        `Questions were: ${text.slice(0, 300)}`
    );
  });

  await test("a resume-personalised HR interview reflects the resume", async () => {
    const response = await llmPost(
      "/api/interview/start",
      { role: "Backend Developer", type: "hr", useResume: true, resume: storedResume },
      { cookie: alice.cookie }
    );

    assertStatus(response, 201);

    const interview = await get(`/api/interview/${response.body.interviewId}`, {
      cookie: alice.cookie,
    });

    const text = interview.body.interview.questions
      .map((question) => question.question)
      .join(" ")
      .toLowerCase();

    // HR questions are behavioural, so accept either the technology or the
    // projects/strengths the resume describes.
    const signals = [...RESUME_ONLY_TERMS, "bidding", "telemetry", "fault", "distributed"];

    assert(
      signals.some((term) => text.includes(term)),
      `the HR questions show no sign of the resume: ${text.slice(0, 300)}`
    );
  });

  await test("the personalised interview is recorded as resume-backed", async () => {
    const list = await get("/api/interview/all", { cookie: alice.cookie });

    assertStatus(list, 200);

    assert(
      list.body.interviews.some((item) => item.useResume === true),
      "no interview was stored with useResume set"
    );
  });

  await test("a resume-personalised roadmap targets the missing skills", async () => {
    const response = await llmPost(
      "/api/roadmap/generate",
      {
        role: "Backend Developer",
        targetPackage: "30 LPA",
        useResume: true,
        resume: storedResume,
      },
      { cookie: alice.cookie }
    );

    assertStatus(response, 201);

    const roadmap = response.body.data;

    assertEqual(roadmap.useResume, true, "stored personalisation flag");
    assert(roadmap.modules.length >= 3, `expected several modules, got ${roadmap.modules.length}`);

    const text = roadmap.modules
      .map((module) => `${module.title} ${module.description}`)
      .join(" ")
      .toLowerCase();

    // The prompt is told to focus on what the candidate is missing.
    const covered = RESUME_MISSING_SKILLS.filter((skill) => text.includes(skill));

    assert(
      covered.length > 0,
      `the roadmap ignored the resume's missingSkills ` +
        `(${RESUME_MISSING_SKILLS.join(", ")}). Modules were: ${text.slice(0, 300)}`
    );
  });
};

/** JD matching and the writing assistant: both paid, both built on the stored resume. */
const runCareerTests = async (alice, hasLlm) => {
  suite("Career tools");

  await test("a job description that is too short is rejected before any charge", async () => {
    const before = await balanceOf(alice.userId);

    const response = await post(
      "/api/resume/jd-match",
      { jobDescription: "Backend developer needed urgently." },
      { cookie: alice.cookie }
    );

    assertStatus(response, 400);
    assertEqual(await balanceOf(alice.userId), before, "balance unchanged");
  });

  await test("matching without an uploaded resume is a 404 and costs nothing", async () => {
    const fresh = await createSignedInUser({ label: "no-resume-jd", coins: 100 });

    const response = await post("/api/resume/jd-match", { jobDescription: ELIXIR_JOB_DESCRIPTION }, { cookie: fresh.cookie });

    assertStatus(response, 404);
    assertEqual(response.body.code, "RESUME_REQUIRED", "error code");
    assertEqual(await balanceOf(fresh.userId), 100, "balance unchanged");

    await TestUser.deleteOne({ _id: fresh.userId });
  });

  await test("the writing assistant rejects unknown sections and too-short bullets", async () => {
    const before = await balanceOf(alice.userId);

    const unknown = await post(
      "/api/resume/assist",
      { section: "cover-letter", text: "Wrote many things for many people over the years." },
      { cookie: alice.cookie }
    );
    assertStatus(unknown, 400);

    const tooShort = await post("/api/resume/assist", { section: "experience", text: "APIs" }, { cookie: alice.cookie });
    assertStatus(tooShort, 400);

    assertEqual(await balanceOf(alice.userId), before, "balance unchanged");
  });

  if (!hasLlm) {
    skip("JD match analysis and writing assistant", llmSkipReason());
    return;
  }

  // runPersonalisationTests seeded alice's distinctive Elixir resume.
  await test("a JD match scores the stored resume, charges 10 coins and is saved", async () => {
    const before = await balanceOf(alice.userId);

    const response = await llmPost(
      "/api/resume/jd-match",
      { jobDescription: ELIXIR_JOB_DESCRIPTION, jobTitle: "Senior Backend Engineer", company: "Acme Pay" },
      { cookie: alice.cookie }
    );

    assertStatus(response, 201);

    const match = response.body.data;

    assert(match.matchScore >= 0 && match.matchScore <= 100, `score out of range: ${match.matchScore}`);
    assert(
      match.matchedSkills.join(" ").toLowerCase().includes("elixir"),
      `expected Elixir among the matched skills, got: ${match.matchedSkills.join(", ")}`
    );
    assert(match.tailoredBullets.length > 0, "expected tailored bullet points");
    assert(match.jobDescription === undefined, "the pasted description should not be echoed back");
    assertEqual(await balanceOf(alice.userId), before - 10, "stored balance after the analysis");

    const history = await get("/api/resume/jd-match", { cookie: alice.cookie });

    assertStatus(history, 200);
    assert(history.body.data.some((item) => item._id === match._id), "the analysis should be listed");
  });

  await test("the writing assistant drafts a summary from resume context and charges 5 coins", async () => {
    const before = await balanceOf(alice.userId);

    const response = await llmPost(
      "/api/resume/assist",
      {
        section: "summary",
        text: "",
        targetRole: "Senior Backend Engineer",
        context: {
          skills: "Elixir, Phoenix, OTP, Ecto",
          experienceTitles: "Backend Engineer, 3 years",
          projectNames: "Realtime bidding engine",
        },
      },
      { cookie: alice.cookie }
    );

    assertStatus(response, 200);
    assert(
      typeof response.body.data.improved === "string" && response.body.data.improved.length > 30,
      "expected a drafted summary"
    );
    assertEqual(await balanceOf(alice.userId), before - 5, "stored balance after the assist");
  });
};

/** A realistic uploaded resume with clear sections, for the builder's structured import. */
const BUILDER_RESUME_TEXT = `TEST CANDIDATE
Pune, Maharashtra | +91 90000 00000 | candidate@example.invalid | linkedin.com/in/test-candidate | github.com/testcandidate

SUMMARY
Final-year Computer Science student with two software internships, experienced in building REST APIs with Node.js and dashboards with React.

EXPERIENCE
Software Development Intern, Acme Technologies Pvt. Ltd., Pune | Jan 2025 - Jun 2025
- Built 12 REST API endpoints in Node.js and Express for the order management module
- Reduced average API response time by 35% by adding Redis caching for product lookups
- Wrote Jest unit tests that raised payments service coverage from 48% to 81%
Web Developer Intern, Brightlabs Solutions, Remote | May 2024 - Jul 2024
- Developed responsive React dashboards used by 200+ internal users
- Integrated a PostgreSQL reporting API that replaced manual Excel exports

PROJECTS
InterviewIQ | React, Node.js, MongoDB | github.com/testcandidate/interviewiq
- AI mock interview platform with voice answers and instant feedback
- Implemented JWT authentication and rate limiting; deployed on AWS EC2

EDUCATION
B.Tech, Computer Science and Engineering, Pune Institute of Engineering | 2021 - 2025 | CGPA 8.4/10
Class XII (CBSE), Kendriya Vidyalaya Pune | 2021 | 91%

TECHNICAL SKILLS
Languages: JavaScript, TypeScript, Python, C++
Frameworks: React, Next.js, Node.js, Express

CERTIFICATIONS AND ACHIEVEMENTS
AWS Certified Cloud Practitioner (2024)
First place, inter-college hackathon 2024`;

/** A resume as the builder sends it to the paid writing tools. */
const BUILDER_DRAFT = {
  contact: { name: "Test Candidate", email: "candidate@example.invalid", phone: "+91 90000 00000" },
  targetRole: "Backend Developer",
  summary: "Final-year Computer Science student who builds REST APIs with Node.js and dashboards with React.",
  skillGroups: [
    { id: "g1", label: "Languages", skills: ["Python", "JavaScript", "TypeScript"] },
    { id: "g2", label: "Frameworks", skills: ["React", "Express", "Node.js"] },
  ],
  experience: [
    {
      id: "e1",
      role: "Software Development Intern",
      company: "Acme Technologies",
      start: "2025-01",
      end: "2025-06",
      bullets: [
        { id: "e1-b1", text: "Worked on backend APIs for the order management module" },
        { id: "e1-b2", text: "Reduced API response time by 35% with Redis caching" },
      ],
    },
  ],
  projects: [
    {
      id: "p1",
      name: "InterviewIQ",
      techStack: "React, Node.js, MongoDB",
      bullets: [{ id: "p1-b1", text: "Built an AI mock interview platform with voice answers and instant feedback" }],
    },
  ],
  education: [
    { id: "d1", institution: "Pune Institute of Engineering", degree: "B.Tech", field: "Computer Science", end: "2025", scoreType: "cgpa", score: "8.4" },
  ],
};

const BUILDER_JOB_DESCRIPTION =
  "We are hiring a Backend Developer (fresher) to design and build REST APIs in Node.js and TypeScript. " +
  "You will work with PostgreSQL and Redis, write automated tests, containerise services with Docker, and " +
  "help improve API latency and reliability. Familiarity with AWS and CI/CD pipelines is a plus. Strong " +
  "problem-solving skills and clear communication are expected.";

/** Whether a ref returned by the API points at something that exists in the draft. */
const refExists = (draft, ref) => {
  if (!ref || typeof ref.section !== "string") return false;
  if (["contact", "summary", "coursework"].includes(ref.section)) return !ref.entryId;

  const entry = (draft[ref.section] ?? []).find((item) => item.id === ref.entryId);

  if (!entry) return false;
  if (!ref.bulletId) return true;

  return (entry.bullets ?? entry.items ?? []).some((item) => item.id === ref.bulletId);
};

/** The resume builder: free structured import, and paid bullet rewrites, scoring and tailoring. */
const runBuilderTests = async (alice, hasLlm) => {
  suite("Resume builder");

  await test("importing without an uploaded resume is a 404 and costs nothing", async () => {
    const fresh = await createSignedInUser({ label: "no-resume-import", coins: 100 });

    try {
      const response = await post("/api/resume/builder-import", {}, { cookie: fresh.cookie });

      assertStatus(response, 404);
      assertEqual(response.body.code, "RESUME_REQUIRED", "error code");
      assertEqual(await balanceOf(fresh.userId), 100, "balance unchanged");
    } finally {
      await TestUser.deleteOne({ _id: fresh.userId });
    }
  });

  await test("a malformed resume id is refused", async () => {
    const response = await post("/api/resume/builder-import", { resumeId: "not-an-id" }, { cookie: alice.cookie });

    assertStatus(response, 400);
  });

  await test("a bullet rewrite with an unknown mode or too little text is refused without charging", async () => {
    const before = await balanceOf(alice.userId);

    const badMode = await post("/api/resume/assist/bullet", { mode: "poetry", text: "Built REST APIs in Node.js" }, { cookie: alice.cookie });
    assertStatus(badMode, 400);
    assertEqual(badMode.body.code, "INVALID_MODE", "error code");

    const tooShort = await post("/api/resume/assist/bullet", { mode: "improve", text: "APIs" }, { cookie: alice.cookie });
    assertStatus(tooShort, 400);

    assertEqual(await balanceOf(alice.userId), before, "balance unchanged");
  });

  await test("an empty or malformed draft can't be scored, and tailoring needs a full job description, all without charging", async () => {
    const before = await balanceOf(alice.userId);

    const empty = await post("/api/resume/builder-score", { draft: { contact: { name: "Alice" } } }, { cookie: alice.cookie });
    assertStatus(empty, 400);
    assertEqual(empty.body.code, "DRAFT_EMPTY", "error code");

    const malformed = await post("/api/resume/builder-score", { draft: "a resume" }, { cookie: alice.cookie });
    assertStatus(malformed, 400);
    assertEqual(malformed.body.code, "DRAFT_INVALID", "error code");

    const shortJob = await post(
      "/api/resume/tailor",
      { draft: BUILDER_DRAFT, jobDescription: "Backend developer, Node.js" },
      { cookie: alice.cookie }
    );
    assertStatus(shortJob, 400);

    assertEqual(await balanceOf(alice.userId), before, "balance unchanged");
  });

  if (!hasLlm) {
    skip("structured import and the paid writing tools", llmSkipReason());
    return;
  }

  // A dedicated account, so alice's deliberately unusual resume stays as it is.
  const candidate = await createSignedInUser({ label: "builder-import", coins: 50 });
  const candidateId = new mongoose.Types.ObjectId(candidate.userId);

  await mongoose.connection.collection("resumes").insertOne({
    userId: candidateId,
    extractedText: BUILDER_RESUME_TEXT,
    name: "Test Candidate",
    createdAt: new Date(),
    updatedAt: new Date(),
  });

  try {
    await test("an uploaded resume imports as grounded, structured entries at no cost", async () => {
      const response = await llmPost("/api/resume/builder-import", {}, { cookie: candidate.cookie });

      assertStatus(response, 200);
      assertEqual(response.body.source, "fresh", "the first import runs the model");

      const profile = response.body.data;
      const internship = profile.experience.find((entry) => /acme/i.test(entry.company));

      assert(internship, `expected the Acme internship, got ${JSON.stringify(profile.experience).slice(0, 300)}`);
      assert(/intern/i.test(internship.role), `expected an intern role, got "${internship.role}"`);
      assert(internship.bullets.length >= 2, `expected the internship's bullets, got ${internship.bullets.length}`);
      assert(profile.education.some((entry) => /pune institute/i.test(entry.institution)), "expected the degree");
      assertEqual(profile.contact.email, "candidate@example.invalid", "email");
      assertEqual(await balanceOf(candidate.userId), 50, "balance unchanged, because import is free");
    });

    await test("a second import is served from the cache", async () => {
      const response = await post("/api/resume/builder-import", {}, { cookie: candidate.cookie });

      assertStatus(response, 200);
      assertEqual(response.body.source, "cache", "source");
    });
  } finally {
    await TestUser.deleteOne({ _id: candidate.userId });
    await mongoose.connection.collection("resumes").deleteMany({ userId: candidateId });
    await mongoose.connection.collection("builderprofiles").deleteMany({ userId: candidateId });
  }

  await test("a bullet rewrite charges 2 coins and offers rewrites that add no numbers", async () => {
    const before = await balanceOf(alice.userId);
    const original = "Worked on the backend APIs for the order management module using Node.js and Express";

    const response = await llmPost(
      "/api/resume/assist/bullet",
      {
        mode: "improve",
        text: original,
        targetRole: "Backend Developer",
        context: { role: "Software Development Intern", company: "Acme Technologies" },
      },
      { cookie: alice.cookie }
    );

    assertStatus(response, 200);

    const { options } = response.body.data;

    assert(Array.isArray(options) && options.length >= 1 && options.length <= 3, `expected 1-3 options, got ${JSON.stringify(options)}`);

    for (const option of options) {
      assert(!/\d/.test(option), `an option added a number: "${option}"`);
      assert(option.toLowerCase() !== original.toLowerCase(), "an option repeated the original bullet");
    }

    assertEqual(response.body.interviewCoin, before - 2, "returned balance");
    assertEqual(await balanceOf(alice.userId), before - 2, "stored balance");
  });

  await test("scoring a draft charges 5 coins, and every issue points at a real part of it", async () => {
    const before = await balanceOf(alice.userId);
    const response = await llmPost("/api/resume/builder-score", { draft: BUILDER_DRAFT }, { cookie: alice.cookie });

    assertStatus(response, 200);

    const { score, breakdown, issues } = response.body.data;

    assert(Number.isInteger(score) && score >= 0 && score <= 100, `expected a score out of 100, got ${score}`);
    assertEqual(breakdown.length, 5, "rubric categories");

    for (const issue of issues) {
      assert(refExists(BUILDER_DRAFT, issue.ref), `an issue points at nothing in the draft: ${JSON.stringify(issue)}`);
    }

    assertEqual(await balanceOf(alice.userId), before - 5, "stored balance");
  });

  await test("tailoring charges 10 coins, and every suggestion points at a real part of the draft", async () => {
    const before = await balanceOf(alice.userId);

    const response = await llmPost(
      "/api/resume/tailor",
      { draft: BUILDER_DRAFT, jobDescription: BUILDER_JOB_DESCRIPTION, jobTitle: "Backend Developer" },
      { cookie: alice.cookie }
    );

    assertStatus(response, 200);

    const { bullets, skillOrder, missingKeywords } = response.body.data;

    for (const suggestion of [...bullets, ...skillOrder]) {
      assert(refExists(BUILDER_DRAFT, suggestion.ref), `a suggestion points at nothing in the draft: ${JSON.stringify(suggestion)}`);
    }

    assert(missingKeywords.every((keyword) => keyword.addOnlyIfTrue === true), "every missing keyword is marked add-only-if-true");
    assertEqual(await balanceOf(alice.userId), before - 10, "stored balance");
  });
};

/** Saved resumes: private to each account, versioned against stale saves, at most 10 each, on their own rate-limit lane. */
const runDraftTests = async (alice, bob) => {
  suite("Saved resumes");

  const content = {
    contact: { name: "Alice Draft" },
    summary: "Backend developer who builds REST APIs.",
    skillGroups: [{ id: "g1", label: "Languages", skills: ["Go"] }],
  };

  let draftId = null;

  try {
    await test("a resume can be created, listed, read, renamed and updated", async () => {
      const created = await post("/api/resume/drafts", { title: "Backend roles", data: content }, { cookie: alice.cookie });

      assertStatus(created, 201);
      assertEqual(created.body.data.version, 1, "first version");
      assertEqual(created.body.data.data.summary, content.summary, "saved summary");

      draftId = created.body.data.id;

      const listed = await get("/api/resume/drafts", { cookie: alice.cookie });

      assertStatus(listed, 200);
      assert(listed.body.data.some((item) => item.id === draftId && item.title === "Backend roles"), "the new resume is listed");
      assert(listed.body.data.every((item) => !("data" in item)), "the list leaves out resume content");

      const updated = await put(
        `/api/resume/drafts/${draftId}`,
        { title: "Backend and SDE roles", data: { ...content, summary: "Backend developer." }, baseVersion: 1 },
        { cookie: alice.cookie }
      );

      assertStatus(updated, 200);
      assertEqual(updated.body.data.version, 2, "version after saving");

      const read = await get(`/api/resume/drafts/${draftId}`, { cookie: alice.cookie });

      assertStatus(read, 200);
      assertEqual(read.body.data.title, "Backend and SDE roles", "title");
      assertEqual(read.body.data.data.summary, "Backend developer.", "summary");
    });

    await test("another account can't read, change or delete a saved resume, and a malformed id is refused", async () => {
      assertStatus(await get(`/api/resume/drafts/${draftId}`, { cookie: bob.cookie }), 404);
      assertStatus(await put(`/api/resume/drafts/${draftId}`, { title: "Mine now", baseVersion: 2 }, { cookie: bob.cookie }), 404);
      assertStatus(await del(`/api/resume/drafts/${draftId}`, { cookie: bob.cookie }), 404);
      assertStatus(await get("/api/resume/drafts/not-an-id", { cookie: alice.cookie }), 400);
    });

    await test("a save based on an older version is refused as a conflict and changes nothing", async () => {
      const stale = await put(`/api/resume/drafts/${draftId}`, { title: "From an old tab", baseVersion: 1 }, { cookie: alice.cookie });

      assertStatus(stale, 409);
      assertEqual(stale.body.code, "DRAFT_CONFLICT", "error code");
      assertEqual(stale.body.currentVersion, 2, "current version");

      const read = await get(`/api/resume/drafts/${draftId}`, { cookie: alice.cookie });

      assertEqual(read.body.data.title, "Backend and SDE roles", "title unchanged");
      assertEqual(read.body.data.version, 2, "version unchanged");
    });

    await test("a resume can be duplicated, and the copy deleted", async () => {
      const copy = await post(`/api/resume/drafts/${draftId}/duplicate`, {}, { cookie: alice.cookie });

      assertStatus(copy, 201);
      assert(copy.body.data.id !== draftId, "the copy has its own id");
      assertEqual(copy.body.data.title, "Backend and SDE roles (copy)", "copy title");
      assertEqual(copy.body.data.data.summary, "Backend developer.", "copied content");

      assertStatus(await del(`/api/resume/drafts/${copy.body.data.id}`, { cookie: alice.cookie }), 200);
      assertStatus(await get(`/api/resume/drafts/${copy.body.data.id}`, { cookie: alice.cookie }), 404);
    });

    await test("an account can keep at most 10 resumes", async () => {
      const owner = await createSignedInUser({ label: "draft-limit", coins: 0 });

      try {
        for (let index = 0; index < 10; index += 1) {
          assertStatus(await post("/api/resume/drafts", { title: `Resume ${index + 1}` }, { cookie: owner.cookie }), 201);
        }

        const eleventh = await post("/api/resume/drafts", { title: "One too many" }, { cookie: owner.cookie });

        assertStatus(eleventh, 409);
        assertEqual(eleventh.body.code, "DRAFT_LIMIT", "error code");

        const listed = await get("/api/resume/drafts", { cookie: owner.cookie });

        assertEqual(listed.body.data.length, 10, "resumes kept");
      } finally {
        await TestUser.deleteOne({ _id: owner.userId });
        await mongoose.connection.collection("resumedrafts").deleteMany({ userId: new mongoose.Types.ObjectId(owner.userId) });
      }
    });

    await test("rapid autosaves have their own rate limit and leave the AI allowance untouched", async () => {
      let version = (await get(`/api/resume/drafts/${draftId}`, { cookie: alice.cookie })).body.data.version;

      for (let index = 0; index < 60; index += 1) {
        const saved = await put(
          `/api/resume/drafts/${draftId}`,
          { data: { ...content, summary: `Backend developer, autosave ${index + 1}.` }, baseVersion: version },
          { cookie: alice.cookie }
        );

        assertStatus(saved, 200);
        version = saved.body.data.version;
      }

      assertStatus(await get("/api/resume/jd-match", { cookie: alice.cookie }), 200);
    });
  } finally {
    await mongoose.connection.collection("resumedrafts").deleteMany({
      userId: { $in: [alice.user._id, bob.user._id] },
    });
  }
};

/** The builder's one-click PDF: checked input, a real Chromium render, and refusals for anything unsafe or oversized. */
const runPdfTests = async (alice) => {
  suite("Resume PDF");

  const { readFile } = await import("node:fs/promises");
  const css = await readFile(new URL("../../frontend/src/components/resume/templates/resume.css", import.meta.url), "utf8");

  const payload = {
    html:
      '<div class="rt-sheet rt-t-classic"><header class="rt-header"><h1 class="rt-name">E2E Candidate</h1></header>' +
      '<section class="rt-section"><h2 class="rt-section-title">Projects</h2><ul class="rt-bullets"><li>Built a PDF pipeline</li></ul></section></div>',
    css,
    vars: {
      "--rt-font": '"Tinos", "Times New Roman", Times, serif',
      "--rt-base": "10.5pt",
      "--rt-scale": "1",
      "--rt-margin": "14mm",
      "--rt-accent": "#1f3a8a",
      "--rt-page-width": "210mm",
    },
    fonts: ["tinos"],
    paper: "A4",
    title: "E2E Candidate Resume",
  };

  // Binary responses, so not through the JSON helpers.
  const postPdf = async (body) => {
    const response = await fetch(`${BASE_URL}/api/resume/pdf`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: alice.cookie },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(90_000),
    });

    const bytes = Buffer.from(await response.arrayBuffer());
    let json = null;

    try {
      json = JSON.parse(bytes.toString("utf8"));
    } catch {
      // A PDF, not JSON.
    }

    return { status: response.status, headers: response.headers, bytes, body: json };
  };

  const rendered = await postPdf(payload);

  if (rendered.status === 503 && rendered.body?.code === "PDF_UNAVAILABLE" && process.env.E2E_REQUIRE_PDF !== "1") {
    skip("a resume sheet prints to a one-page PDF with its font embedded", "Chromium isn't available here (set E2E_REQUIRE_PDF=1 to fail instead)");
  } else {
    await test("a resume sheet prints to a one-page PDF with its font embedded", async () => {
      assertStatus(rendered, 200);
      assertEqual(rendered.headers.get("content-type"), "application/pdf", "content type");
      assertEqual(rendered.bytes.subarray(0, 5).toString("latin1"), "%PDF-", "file signature");

      const raw = rendered.bytes.toString("latin1");

      assertEqual((raw.match(/\/Type\s*\/Page(?![s\w])/g) ?? []).length, 1, "pages");
      assert(raw.includes("Tinos"), "the Tinos font is embedded");
      assert(
        (rendered.headers.get("content-disposition") ?? "").includes('filename="E2E-Candidate-Resume.pdf"'),
        `unexpected download name: ${rendered.headers.get("content-disposition")}`
      );
    });
  }

  await test("a stylesheet that could fetch something is refused", async () => {
    const response = await postPdf({ ...payload, css: `${css}\n.rt-sheet { background: url(https://example.com/x.png); }` });

    assertStatus(response, 400);
  });

  await test("a body far larger than any resume is refused", async () => {
    const response = await postPdf({ ...payload, html: `<div class="rt-sheet">${"x".repeat(700_000)}</div>` });

    assertStatus(response, 413);
  });
};

const runBillingTests = async (alice, bob, hasRazorpay) => {
  suite("Billing and payments");

  await test("an unknown plan is rejected", async () => {
    const response = await post("/api/billing/create", { planId: "free-money" }, { cookie: alice.cookie });
    assertStatus(response, 400);
  });

  await test("the plan catalogue is served from the server, not the client", async () => {
    const response = await get("/api/billing/plans", { cookie: alice.cookie });

    assertStatus(response, 200);
    assert(response.body.plans.length > 0, "expected at least one plan");
    assertEqual(response.body.plans[0].interviewCoins, 300, "starter coin count");

    // The UI renders its price list from here instead of hardcoding it.
    const pricing = Object.fromEntries(response.body.pricing.map((item) => [item.action, item]));
    assertEqual(pricing["roadmap-generate"].coins, 20, "roadmap price");
    assertEqual(pricing["interview-start"].coinsByQuestions["6"], 50, "six-question interview price");
  });

  if (!hasRazorpay) {
    skip("payment verification credits coins exactly once", "RAZORPAY_KEY_SECRET is not configured");
    return;
  }

  // Insert the order directly so the flow can be tested without charging a real
  // card; the signature below is computed the same way Razorpay computes it.
  const orderId = `order_e2e_${crypto.randomUUID().slice(0, 12)}`;
  const paymentId = `pay_e2e_${crypto.randomUUID().slice(0, 12)}`;

  const sign = (order, payment) =>
    crypto
      .createHmac("sha256", process.env.RAZORPAY_KEY_SECRET)
      .update(`${order}|${payment}`)
      .digest("hex");

  await TestBilling.create({
    userId: alice.user._id,
    planId: "starter",
    amount: 199,
    interviewCoins: 300,
    razorpayOrderId: orderId,
    status: "created",
    coinsCredited: false,
  });

  await test("a forged payment signature is rejected and credits nothing", async () => {
    const before = await balanceOf(alice.userId);

    const response = await post(
      "/api/billing/verify",
      {
        razorpay_order_id: orderId,
        razorpay_payment_id: paymentId,
        razorpay_signature: "0".repeat(64),
      },
      { cookie: alice.cookie }
    );

    assertStatus(response, 400);
    assertEqual(await balanceOf(alice.userId), before, "balance after forged signature");
  });

  await test("another user cannot settle someone else's order", async () => {
    const before = await balanceOf(bob.userId);

    const response = await post(
      "/api/billing/verify",
      {
        razorpay_order_id: orderId,
        razorpay_payment_id: paymentId,
        razorpay_signature: sign(orderId, paymentId),
      },
      { cookie: bob.cookie }
    );

    assertStatus(response, 403);
    assertEqual(await balanceOf(bob.userId), before, "bob's balance");
  });

  await test("a valid payment credits the coins server-side", async () => {
    const before = await balanceOf(alice.userId);

    const response = await post(
      "/api/billing/verify",
      {
        razorpay_order_id: orderId,
        razorpay_payment_id: paymentId,
        razorpay_signature: sign(orderId, paymentId),
      },
      { cookie: alice.cookie }
    );

    assertStatus(response, 200);
    assertEqual(await balanceOf(alice.userId), before + 300, "balance after payment");
  });

  await test("replaying the same payment does not credit twice", async () => {
    const before = await balanceOf(alice.userId);

    const response = await post(
      "/api/billing/verify",
      {
        razorpay_order_id: orderId,
        razorpay_payment_id: paymentId,
        razorpay_signature: sign(orderId, paymentId),
      },
      { cookie: alice.cookie }
    );

    assertStatus(response, 200);
    assertEqual(response.body.alreadyCredited, true, "alreadyCredited flag");
    assertEqual(await balanceOf(alice.userId), before, "balance after replay");
  });

  await test("a paid order whose coins never arrived is credited when verification is retried", async () => {
    // What a crash between claiming the order and crediting it used to leave
    // behind: marked credited, but auth never paid out.
    const stuckOrder = `order_e2e_${crypto.randomUUID().slice(0, 12)}`;
    const stuckPayment = `pay_e2e_${crypto.randomUUID().slice(0, 12)}`;

    await TestBilling.create({
      userId: alice.user._id,
      planId: "starter",
      amount: 199,
      interviewCoins: 300,
      razorpayOrderId: stuckOrder,
      status: "paid",
      coinsCredited: true,
      creditStartedAt: new Date(),
    });

    const before = await balanceOf(alice.userId);
    const body = {
      razorpay_order_id: stuckOrder,
      razorpay_payment_id: stuckPayment,
      razorpay_signature: sign(stuckOrder, stuckPayment),
    };

    const retry = await post("/api/billing/verify", body, { cookie: alice.cookie });

    assertStatus(retry, 200);
    assertEqual(retry.body.alreadyCredited, false, "alreadyCredited flag");
    assertEqual(retry.body.interviewCoin, before + 300, "balance returned to the browser");
    assertEqual(await balanceOf(alice.userId), before + 300, "balance after the retry");

    const replay = await post("/api/billing/verify", body, { cookie: alice.cookie });

    assertStatus(replay, 200);
    assertEqual(replay.body.alreadyCredited, true, "alreadyCredited flag on replay");
    assertEqual(await balanceOf(alice.userId), before + 300, "balance after the replay");
  });

  await test("an order settled before credits were idempotent is never credited again", async () => {
    const legacyOrder = `order_e2e_${crypto.randomUUID().slice(0, 12)}`;
    const legacyPayment = `pay_e2e_${crypto.randomUUID().slice(0, 12)}`;

    await TestBilling.create({
      userId: alice.user._id,
      planId: "starter",
      amount: 199,
      interviewCoins: 300,
      razorpayOrderId: legacyOrder,
      status: "paid",
      coinsCredited: true,
    });

    const before = await balanceOf(alice.userId);

    const response = await post(
      "/api/billing/verify",
      {
        razorpay_order_id: legacyOrder,
        razorpay_payment_id: legacyPayment,
        razorpay_signature: sign(legacyOrder, legacyPayment),
      },
      { cookie: alice.cookie }
    );

    assertStatus(response, 200);
    assertEqual(response.body.alreadyCredited, true, "alreadyCredited flag");
    assertEqual(await balanceOf(alice.userId), before, "balance unchanged");
  });

  await test("a payment field sent as a query operator is rejected", async () => {
    const response = await post(
      "/api/billing/verify",
      { razorpay_order_id: { $regex: "^order_" }, razorpay_payment_id: paymentId, razorpay_signature: "x" },
      { cookie: alice.cookie }
    );

    assertStatus(response, 400);
  });

  await test("the coin balance shown in the session reflects the credit", async () => {
    const response = await get("/api/me", { cookie: alice.cookie });

    assertStatus(response, 200);
    assertEqual(response.body.user.interviewCoin, await balanceOf(alice.userId), "session balance");
  });
};

const runDashboardTests = async (alice, interviewId) => {
  suite("Dashboard aggregation");

  await test("the interview list returns stats and chart data", async () => {
    const response = await get("/api/interview/all", { cookie: alice.cookie });

    assertStatus(response, 200);

    const { stats, technicalData, hrData, trend, interviews } = response.body;

    assert(Array.isArray(trend), "expected a score trend series");
    assert(
      interviews.every((item) => item.questions.every((entry) => entry.userAnswer === undefined)),
      "the dashboard list must not carry answer text"
    );
    assert(typeof stats.totalInterviews === "number", "totalInterviews");
    assert(typeof stats.averageScore === "number", "averageScore");
    assertEqual(technicalData.length, 8, "technical radar axes");
    assertEqual(hrData.length, 8, "hr radar axes");
    assert(
      technicalData.every((item) => typeof item.score === "number" && !Number.isNaN(item.score)),
      "every radar point must be a real number"
    );
  });

  if (interviewId) {
    await test("a completed interview appears in the list", async () => {
      const response = await get("/api/interview/all", { cookie: alice.cookie });

      assert(
        response.body.interviews.some((item) => item._id === interviewId),
        "the completed interview should be listed"
      );
      assert(response.body.stats.completed >= 1, "completed count");
      assert(
        response.body.trend.some((point) => String(point.id) === interviewId && typeof point.score === "number"),
        "the completed interview should appear in the score trend"
      );
    });
  }
};

/* ------------------------------------------------------------------ report */

const report = () => {
  const passed = results.filter((result) => result.status === "pass").length;
  const failed = results.filter((result) => result.status === "fail");
  const skipped = results.filter((result) => result.status === "skip");

  console.log("\n───────────────────────────────────────────────");
  console.log(`  ${passed} passed   ${failed.length} failed   ${skipped.length} skipped`);
  console.log("───────────────────────────────────────────────");

  if (failed.length) {
    console.log("\nFailures:");
    for (const failure of failed) {
      console.log(`  \x1b[31m*\x1b[0m [${failure.suite}] ${failure.name}`);
      console.log(`      ${failure.detail}`);
    }
  }

  if (skipped.length) {
    console.log("\nSkipped:");
    for (const item of skipped) console.log(`  - ${item.name} (${item.detail})`);
  }

  console.log("");

  return failed.length === 0;
};

/* -------------------------------------------------------------------- entry */

let exitCode = 0;

try {
  await main();
  exitCode = results.some((result) => result.status === "fail") ? 1 : 0;
} catch (error) {
  console.error("\nThe suite could not run:\n", error);
  exitCode = 1;
} finally {
  for (const task of cleanup.reverse()) {
    await Promise.resolve(task()).catch(() => {});
  }
}

process.exit(exitCode);
