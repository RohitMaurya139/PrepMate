import { test } from "node:test";
import assert from "node:assert/strict";

import { checkLink, isUsable, verifyLinks } from "./link-check.js";

/** A fake transport: answers from a table keyed by "METHOD url" or url, and records every call. */
const fakeTransport = (table) => {
  const calls = [];

  const request = async (url, { method }) => {
    calls.push(`${method} ${url}`);
    const answer = table[`${method} ${url}`] ?? table[url];

    if (answer instanceof Error) throw answer;
    if (!answer) throw new Error(`unexpected request: ${method} ${url}`);

    return answer;
  };

  return { request, calls };
};

test("a page that answers 200 is ok", async () => {
  const { request } = fakeTransport({ "https://docs.example.com/guide": { status: 200 } });

  assert.equal((await checkLink("https://docs.example.com/guide", { request })).verdict, "ok");
});

test("404 and 410 are broken, and bot protection or a server error is inconclusive", async () => {
  const { request } = fakeTransport({
    "https://docs.example.com/gone": { status: 404 },
    "https://docs.example.com/removed": { status: 410 },
    "https://docs.example.com/blocked": { status: 429 },
    "https://docs.example.com/down": { status: 503 },
  });

  assert.equal((await checkLink("https://docs.example.com/gone", { request })).verdict, "broken");
  assert.equal((await checkLink("https://docs.example.com/removed", { request })).verdict, "broken");
  assert.equal((await checkLink("https://docs.example.com/blocked", { request })).verdict, "inconclusive");
  assert.equal((await checkLink("https://docs.example.com/down", { request })).verdict, "inconclusive");
});

test("a server that refuses HEAD is asked again with GET", async () => {
  const { request, calls } = fakeTransport({
    "HEAD https://docs.example.com/guide": { status: 405 },
    "GET https://docs.example.com/guide": { status: 200 },
  });

  assert.equal((await checkLink("https://docs.example.com/guide", { request })).verdict, "ok");
  assert.deepEqual(calls, ["HEAD https://docs.example.com/guide", "GET https://docs.example.com/guide"]);
});

test("redirects are followed, and a deep link that lands on the homepage is broken", async () => {
  const moved = fakeTransport({
    "https://reactjs.org/docs/getting-started.html": { status: 301, location: "https://react.dev/learn" },
    "https://react.dev/learn": { status: 200 },
  });

  const followed = await checkLink("https://reactjs.org/docs/getting-started.html", { request: moved.request });
  assert.equal(followed.verdict, "ok");
  assert.equal(followed.url, "https://react.dev/learn");

  const bounced = fakeTransport({
    "https://material.io/design": { status: 301, location: "https://m3.material.io/" },
  });

  assert.equal((await checkLink("https://material.io/design", { request: bounced.request })).verdict, "broken");
  assert.equal(bounced.calls.length, 1);
});

test("a redirect towards an internal address is refused without requesting it", async () => {
  const { request, calls } = fakeTransport({
    "https://docs.example.com/guide": { status: 302, location: "https://127.0.0.1/admin" },
  });

  assert.equal((await checkLink("https://docs.example.com/guide", { request })).verdict, "unsafe");
  assert.deepEqual(calls, ["HEAD https://docs.example.com/guide"]);
});

test("an unsafe link is never requested at all", async () => {
  const { request, calls } = fakeTransport({});

  assert.equal((await checkLink("http://docs.example.com/guide", { request })).verdict, "unsafe");
  assert.equal(calls.length, 0);
});

test("more than three redirects is inconclusive", async () => {
  const table = {};

  for (let hop = 0; hop < 10; hop += 1) {
    table[`https://docs.example.com/${hop}`] = { status: 302, location: `/${hop + 1}` };
  }

  const { request, calls } = fakeTransport(table);

  assert.equal((await checkLink("https://docs.example.com/0", { request })).verdict, "inconclusive");
  assert.equal(calls.length, 4);
});

test("an unknown host is broken, but a timeout keeps the link", async () => {
  const { request } = fakeTransport({
    "https://no-such-site.example/guide": Object.assign(new Error("getaddrinfo ENOTFOUND"), { code: "ENOTFOUND" }),
    "https://slow.example.com/guide": Object.assign(new Error("The operation was aborted"), { name: "TimeoutError" }),
  });

  assert.equal((await checkLink("https://no-such-site.example/guide", { request })).verdict, "broken");
  assert.equal((await checkLink("https://slow.example.com/guide", { request })).verdict, "inconclusive");
});

test("isUsable keeps ok and inconclusive links and drops the rest", () => {
  assert.equal(isUsable("ok"), true);
  assert.equal(isUsable("inconclusive"), true);
  assert.equal(isUsable("broken"), false);
  assert.equal(isUsable("unsafe"), false);
  assert.equal(isUsable(undefined), false);
});

test("verifyLinks checks each distinct link once and caches only definite answers", async () => {
  const verdicts = {
    "https://a.example/x": "ok",
    "https://b.example/x": "broken",
    "https://c.example/x": "inconclusive",
  };

  const checked = [];
  const check = async (url) => {
    checked.push(url);
    return { verdict: verdicts[url] };
  };

  const store = new Map();
  const cache = {
    get: async (key) => store.get(key) ?? null,
    set: async (key, value) => {
      store.set(key, value);
    },
  };

  const urls = ["https://a.example/x", "https://a.example/x", "https://b.example/x", "https://c.example/x", ""];

  assert.deepEqual(Object.fromEntries(await verifyLinks(urls, { check, cache })), verdicts);
  assert.equal(checked.length, 3);
  assert.equal(store.size, 2);

  assert.deepEqual(Object.fromEntries(await verifyLinks(urls, { check, cache })), verdicts);
  assert.deepEqual(checked.slice(3), ["https://c.example/x"]);
});
