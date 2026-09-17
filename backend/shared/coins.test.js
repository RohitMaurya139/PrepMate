import { test } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";

import { withCoins } from "./coins.js";

process.env.INTERNAL_API_SECRET = "test-secret";

const UUID = /^[0-9a-f-]{36}$/;

/**
 * A fake auth service that records calls and answers with `handler`.
 * A handler that returns null drops the connection without answering.
 */
const startAuth = async (handler) => {
  const calls = [];

  const server = http.createServer(async (req, res) => {
    let raw = "";
    for await (const chunk of req) raw += chunk;

    const call = { path: req.url, headers: req.headers, body: JSON.parse(raw || "{}") };
    calls.push(call);

    const answer = handler(call);

    if (!answer) {
      req.socket.destroy();
      return;
    }

    const [status, body] = answer;
    res.writeHead(status, { "Content-Type": "application/json" });
    res.end(JSON.stringify(body));
  });

  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  process.env.AUTH_SERVICE_URL = `http://127.0.0.1:${server.address().port}`;

  return {
    calls,
    pathsOf: () => calls.map((call) => call.path),
    close: () =>
      new Promise((resolve) => {
        server.closeAllConnections();
        server.close(resolve);
      }),
  };
};

const reqFor = (userId) => ({ headers: { "x-user-id": userId } });

const SPEND = "/internal/coins/spend";
const REFUND = "/internal/coins/refund";
const SETTLE = "/internal/coins/settle";

/** Spends succeed, settles succeed, refunds succeed. `settleAnswer` overrides the settle reply. */
const spendOk =
  (interviewCoin, settleAnswer = () => [200, { success: true, settled: true }]) =>
  (call) => {
    if (call.path === SPEND) return [200, { success: true, holdId: call.body.holdId, interviewCoin }];
    if (call.path === SETTLE) return settleAnswer(call);

    return [200, { success: true, refunded: 20, interviewCoin: interviewCoin + 20 }];
  };

test("charges the server-side price with its own receipt id, runs the work, settles and returns the balance", async (t) => {
  const auth = await startAuth(spendOk(90));
  t.after(auth.close);

  const outcome = await withCoins({ req: reqFor("user-1"), action: "roadmap-generate" }, async () => "roadmap");

  assert.deepEqual(outcome, { result: "roadmap", interviewCoin: 90, coinsSpent: 20 });
  assert.deepEqual(auth.pathsOf(), [SPEND, SETTLE]);
  assert.equal(auth.calls[0].headers["x-internal-key"], "test-secret");

  const { holdId, ...body } = auth.calls[0].body;
  assert.match(holdId, UUID);
  assert.deepEqual(body, { userId: "user-1", coins: 20, action: "roadmap-generate", settle: true });

  assert.equal(auth.calls[1].headers["x-internal-key"], "test-secret");
  assert.deepEqual(auth.calls[1].body, { userId: "user-1", holdId });
});

test("the interview price follows the question count", async (t) => {
  const auth = await startAuth(spendOk(20));
  t.after(auth.close);

  await withCoins({ req: reqFor("user-1"), action: "interview-start", questionCount: 10 }, async () => "ok");

  assert.equal(auth.calls[0].body.coins, 80);
});

test("refunds the exact charge when the work fails, never settles it, then rethrows the original error", async (t) => {
  const auth = await startAuth(spendOk(40));
  t.after(auth.close);

  await assert.rejects(
    withCoins({ req: reqFor("user-1"), action: "jd-match" }, async () => {
      throw new Error("model exploded");
    }),
    /model exploded/
  );

  assert.deepEqual(auth.pathsOf(), [SPEND, REFUND]);
  assert.deepEqual(auth.calls[1].body, { userId: "user-1", holdId: auth.calls[0].body.holdId });
});

test("a settle that keeps failing still returns the result, after two attempts, and says the sweep will refund", async (t) => {
  const auth = await startAuth(spendOk(60, () => [500, { success: false, message: "auth is poorly" }]));
  t.after(auth.close);
  const errors = t.mock.method(console, "error", () => {});

  const outcome = await withCoins({ req: reqFor("user-1"), action: "resume-analysis" }, async () => "report");

  assert.deepEqual(outcome, { result: "report", interviewCoin: 60, coinsSpent: 10 });
  assert.deepEqual(auth.pathsOf(), [SPEND, SETTLE, SETTLE]);
  assert.ok(errors.mock.calls.some((call) => /sweep will refund/.test(call.arguments[0])));
});

test("a settle whose connection drops still returns the result", async (t) => {
  const auth = await startAuth(spendOk(60, () => null));
  t.after(auth.close);
  t.mock.method(console, "error", () => {});

  const outcome = await withCoins({ req: reqFor("user-1"), action: "resume-analysis" }, async () => "report");

  assert.equal(outcome.result, "report");
  assert.deepEqual(auth.pathsOf(), [SPEND, SETTLE, SETTLE]);
});

test("work that finished after its charge was refunded is logged, and the result is still returned", async (t) => {
  const auth = await startAuth(spendOk(60, () => [200, { success: true, settled: false }]));
  t.after(auth.close);
  const errors = t.mock.method(console, "error", () => {});

  const outcome = await withCoins({ req: reqFor("user-1"), action: "jd-match" }, async () => "match");

  assert.equal(outcome.result, "match");
  assert.deepEqual(auth.pathsOf(), [SPEND, SETTLE]);
  assert.ok(errors.mock.calls.some((call) => /had been refunded/.test(call.arguments[0])));
});

test("an auth service without the settle route is asked once and the result is returned", async (t) => {
  const auth = await startAuth(spendOk(60, () => [404, { success: false, message: "Route not found" }]));
  t.after(auth.close);
  t.mock.method(console, "error", () => {});

  const outcome = await withCoins({ req: reqFor("user-1"), action: "jd-match" }, async () => "match");

  assert.equal(outcome.result, "match");
  assert.deepEqual(auth.pathsOf(), [SPEND, SETTLE]);
});

test("a spend that fails on the auth side is refunded by id, in case it charged first", async (t) => {
  const auth = await startAuth((call) =>
    call.path === SPEND
      ? [500, { success: false, message: "boom after the debit" }]
      : [200, { success: true, refunded: 10, interviewCoin: 100 }]
  );
  t.after(auth.close);

  let ran = false;

  await assert.rejects(
    withCoins({ req: reqFor("user-1"), action: "jd-match" }, async () => {
      ran = true;
    }),
    (error) => error.statusCode === 503 && error.code === "COINS_UNAVAILABLE"
  );

  assert.equal(ran, false);
  assert.equal(auth.calls[1].path, REFUND);
  assert.equal(auth.calls[1].body.holdId, auth.calls[0].body.holdId);
});

test("an insufficient balance is a 403, nothing runs and nothing is refunded", async (t) => {
  const auth = await startAuth(() => [
    403,
    { success: false, message: "Not enough interview coins. This action costs 20, your balance is 5.", code: "INSUFFICIENT_COINS" },
  ]);
  t.after(auth.close);

  let ran = false;

  await assert.rejects(
    withCoins({ req: reqFor("user-1"), action: "roadmap-generate" }, async () => {
      ran = true;
    }),
    (error) => error.statusCode === 403 && error.code === "INSUFFICIENT_COINS" && /balance is 5/.test(error.message)
  );

  assert.equal(ran, false);
  assert.equal(auth.calls.length, 1);
});

test("an unreachable auth service is a 503 and the work never runs", async () => {
  const probe = http.createServer();
  await new Promise((resolve) => probe.listen(0, "127.0.0.1", resolve));
  const { port } = probe.address();
  await new Promise((resolve) => probe.close(resolve));

  process.env.AUTH_SERVICE_URL = `http://127.0.0.1:${port}`;

  let ran = false;

  await assert.rejects(
    withCoins({ req: reqFor("user-1"), action: "resume-assist" }, async () => {
      ran = true;
    }),
    (error) => error.statusCode === 503 && error.code === "COINS_UNAVAILABLE"
  );

  assert.equal(ran, false);
});

test("a request without the gateway's user header is rejected before charging", async (t) => {
  const auth = await startAuth(spendOk(10));
  t.after(auth.close);

  await assert.rejects(
    withCoins({ req: { headers: {} }, action: "jd-match" }, async () => "never"),
    (error) => error.statusCode === 401
  );

  assert.equal(auth.calls.length, 0);
});

test("a result the database refuses is refunded and reported as the AI's failure, not a 400", async (t) => {
  const auth = await startAuth(spendOk(30));
  t.after(auth.close);
  t.mock.method(console, "error", () => {});

  await assert.rejects(
    withCoins({ req: reqFor("user-1"), action: "roadmap-generate" }, async () => {
      throw Object.assign(new Error("Roadmap validation failed: modules.0.description: Path `description` is required."), {
        name: "ValidationError",
      });
    }),
    (error) =>
      error.statusCode === 502 && error.code === "AI_RESULT_INVALID" && !/validation failed/i.test(error.message)
  );

  assert.deepEqual(auth.pathsOf(), [SPEND, REFUND]);
});

test("a spend refused because its receipt was voided is a 503, and nothing is refunded", async (t) => {
  const auth = await startAuth(() => [409, { success: false, code: "CHARGE_VOIDED" }]);
  t.after(auth.close);
  t.mock.method(console, "error", () => {});

  let ran = false;

  await assert.rejects(
    withCoins({ req: reqFor("user-1"), action: "jd-match" }, async () => {
      ran = true;
    }),
    (error) => error.statusCode === 503 && error.code === "COINS_UNAVAILABLE"
  );

  assert.equal(ran, false);
  assert.equal(auth.calls.length, 1);
});

test("without the shared secret nothing is charged and the work never runs", async (t) => {
  const auth = await startAuth(spendOk(10));
  t.after(auth.close);
  t.mock.method(console, "error", () => {});

  const previous = process.env.INTERNAL_API_SECRET;
  process.env.INTERNAL_API_SECRET = "";
  t.after(() => {
    process.env.INTERNAL_API_SECRET = previous;
  });

  let ran = false;

  await assert.rejects(
    withCoins({ req: reqFor("user-1"), action: "roadmap-generate" }, async () => {
      ran = true;
    }),
    (error) => error.statusCode === 503 && error.code === "COINS_UNAVAILABLE"
  );

  assert.equal(ran, false);
  assert.equal(auth.calls.length, 0);
});
