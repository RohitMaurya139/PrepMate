import { test } from "node:test";
import assert from "node:assert/strict";

import {
  createSafeLookup,
  isHomepageBounce,
  isPublicAddress,
  unsafeReason,
  verdictForStatus,
} from "./link-safety.js";

test("public addresses pass and every private, loopback or reserved range is refused", () => {
  for (const address of ["8.8.8.8", "151.101.1.69", "2606:4700:4700::1111", "::ffff:8.8.8.8"]) {
    assert.equal(isPublicAddress(address), true, address);
  }

  for (const address of [
    "10.1.2.3",
    "172.16.5.4",
    "192.168.1.1",
    "127.0.0.1",
    "169.254.169.254",
    "100.64.0.1",
    "0.0.0.0",
    "::1",
    "::",
    "fd12::1",
    "fe80::1",
    "::ffff:10.0.0.1",
    "::ffff:169.254.169.254",
    "64:ff9b::a00:1",
    "not-an-ip",
  ]) {
    assert.equal(isPublicAddress(address), false, address);
  }
});

test("only plain https links to public host names may be fetched", () => {
  assert.equal(unsafeReason("https://developer.mozilla.org/en-US/docs/Web/JavaScript"), null);
  assert.equal(unsafeReason("https://example.com:443/docs"), null);

  const refused = {
    "http://example.com/docs": "not https",
    "javascript:alert(1)": "not https",
    "https://example.com:8443/docs": "non-standard port",
    "https://user:secret@example.com/": "embedded credentials",
    "https://127.0.0.1/admin": "raw IP address",
    "https://[::1]/": "raw IP address",
    "https://2130706433/": "raw IP address",
    "https://localhost/": "not a public host name",
    "https://intranet/": "not a public host name",
    "https://printer.local/": "not a public host name",
    "": "not a usable URL",
    [`https://example.com/${"a".repeat(600)}`]: "not a usable URL",
  };

  for (const [url, reason] of Object.entries(refused)) {
    assert.equal(unsafeReason(url), reason, url);
  }
});

const resolverReturning = (addresses) => (hostname, options, callback) => callback(null, addresses);

const lookup = (resolver, hostname, options) =>
  new Promise((resolve) => {
    createSafeLookup(resolver)(hostname, options, (error, address, family) => resolve({ error, address, family }));
  });

test("the safe lookup hands public addresses to the connection", async () => {
  const resolver = resolverReturning([
    { address: "93.184.216.34", family: 4 },
    { address: "2606:2800:220:1::248", family: 6 },
  ]);

  const single = await lookup(resolver, "example.com", {});
  assert.equal(single.error, null);
  assert.equal(single.address, "93.184.216.34");
  assert.equal(single.family, 4);

  const all = await lookup(resolver, "example.com", { all: true });
  assert.equal(all.error, null);
  assert.equal(all.address.length, 2);
});

test("the safe lookup refuses a host that resolves to any internal address", async () => {
  const rebinding = resolverReturning([
    { address: "93.184.216.34", family: 4 },
    { address: "10.0.0.5", family: 4 },
  ]);

  assert.equal((await lookup(rebinding, "evil.example", {})).error.code, "EUNSAFEADDRESS");

  const missing = (hostname, options, callback) =>
    callback(Object.assign(new Error("getaddrinfo ENOTFOUND"), { code: "ENOTFOUND" }));

  assert.equal((await lookup(missing, "nope.example", {})).error.code, "ENOTFOUND");
});

test("status codes map to verdicts, and a deep link bounced to the homepage counts as missing", () => {
  assert.equal(verdictForStatus(200), "ok");
  assert.equal(verdictForStatus(204), "ok");
  assert.equal(verdictForStatus(404), "broken");
  assert.equal(verdictForStatus(410), "broken");
  assert.equal(verdictForStatus(403), "inconclusive");
  assert.equal(verdictForStatus(429), "inconclusive");
  assert.equal(verdictForStatus(503), "inconclusive");

  assert.equal(isHomepageBounce("https://material.io/design", "https://m3.material.io/"), true);
  assert.equal(isHomepageBounce("https://reactjs.org/docs/getting-started.html", "https://react.dev/learn"), false);
  assert.equal(isHomepageBounce("https://expressjs.com/", "https://expressjs.com/"), false);
});
