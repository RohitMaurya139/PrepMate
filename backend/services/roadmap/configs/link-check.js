/**
 * Check documentation links before they are saved.
 *
 * The docs lookup asks a model to recall URLs from memory; in a live audit 3 of
 * 22 returned 404 and 2 more redirected to a homepage. Each link is requested
 * (HEAD, then GET if the server refuses HEAD) through the guards in
 * link-safety.js, following at most three redirects, and dropped only when it
 * is definitely broken or unsafe. A link that fails for reasons that say
 * nothing about the page (bot protection, a timeout, a server error) is kept.
 *
 * No Redis import here: callers pass the cache in, which keeps this testable.
 */

import { createHash } from "node:crypto";
import https from "node:https";

import { createSafeLookup, isHomepageBounce, unsafeReason, verdictForStatus } from "./link-safety.js";

const MAX_REDIRECTS = 3;
const TIMEOUT_MS = 5_000;
const USER_AGENT = "Mozilla/5.0 (compatible; FresherAI link check)";

const DAY_SECONDS = 24 * 60 * 60;
const CACHE_TTL_SECONDS = { ok: 7 * DAY_SECONDS, unsafe: 7 * DAY_SECONDS, broken: DAY_SECONDS };

const safeLookup = createSafeLookup();

/** One HTTPS request that reads the status line and headers, never the body. */
export const requestHeaders = (url, { method, signal }) =>
  new Promise((resolve, reject) => {
    const request = https.request(
      url,
      {
        method,
        lookup: safeLookup,
        signal,
        headers: { "user-agent": USER_AGENT, accept: "text/html,application/xhtml+xml;q=0.9,*/*;q=0.8" },
      },
      (response) => {
        response.on("error", () => {});
        resolve({ status: response.statusCode ?? 0, location: response.headers.location });
        response.destroy();
      }
    );

    request.on("error", reject);
    request.end();
  });

/** A host that does not exist can never work; other network failures may be transient. */
const verdictForError = (error) => {
  if (error?.code === "EUNSAFEADDRESS") return "unsafe";
  if (error?.code === "ENOTFOUND") return "broken";
  return "inconclusive";
};

/**
 * Follow a link to its final response.
 * Resolves { verdict: "ok" | "broken" | "unsafe" | "inconclusive", url, status?, reason? }.
 */
export const checkLink = async (url, { request = requestHeaders, timeoutMs = TIMEOUT_MS } = {}) => {
  const signal = AbortSignal.timeout(timeoutMs);
  let current = url;

  for (let hop = 0; hop <= MAX_REDIRECTS; hop += 1) {
    const reason = unsafeReason(current);

    if (reason) return { verdict: "unsafe", url: current, reason };

    let response;

    try {
      response = await request(current, { method: "HEAD", signal });

      // Some servers refuse HEAD but answer GET normally.
      if ([403, 405, 501].includes(response.status)) {
        response = await request(current, { method: "GET", signal });
      }
    } catch (error) {
      return { verdict: verdictForError(error), url: current, reason: error?.code ?? error?.name };
    }

    const { status, location } = response;

    if (status >= 300 && status < 400 && location) {
      let next;

      try {
        next = new URL(location, current).toString();
      } catch {
        return { verdict: "broken", url: current, reason: "invalid redirect" };
      }

      if (isHomepageBounce(url, next)) {
        return { verdict: "broken", url: next, reason: "redirects to the homepage" };
      }

      current = next;
      continue;
    }

    return { verdict: verdictForStatus(status), url: current, status };
  }

  return { verdict: "inconclusive", url: current, reason: "too many redirects" };
};

/** Whether a verdict means the link should still be shown. */
export const isUsable = (verdict) => verdict === "ok" || verdict === "inconclusive";

const cacheKey = (url) => `linkcheck:v1:${createHash("sha256").update(url).digest("hex").slice(0, 40)}`;

const verdictFor = async (url, { check, cache }) => {
  const key = cacheKey(url);
  const cached = await cache?.get(key);

  if (cached?.verdict) return cached.verdict;

  let verdict;

  try {
    ({ verdict } = await check(url));
  } catch {
    verdict = "inconclusive";
  }

  // Inconclusive results are not remembered, so the next roadmap tries again.
  if (CACHE_TTL_SECONDS[verdict]) await cache?.set(key, { verdict }, CACHE_TTL_SECONDS[verdict]);

  return verdict;
};

/**
 * Check several links, each distinct URL once, a few at a time.
 * `cache` is { get(key), set(key, value, ttlSeconds) }. Resolves Map<url, verdict>.
 */
export const verifyLinks = async (urls, { check = checkLink, cache, concurrency = 8 } = {}) => {
  const unique = [...new Set(urls.filter(Boolean))];
  const verdicts = new Map();
  let next = 0;

  const worker = async () => {
    while (next < unique.length) {
      const url = unique[next];
      next += 1;
      verdicts.set(url, await verdictFor(url, { check, cache }));
    }
  };

  await Promise.all(Array.from({ length: Math.min(concurrency, unique.length) }, worker));

  return verdicts;
};
