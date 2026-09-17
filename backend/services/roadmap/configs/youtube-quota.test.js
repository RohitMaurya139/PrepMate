import { test } from "node:test";
import assert from "node:assert/strict";

import { quotaBlockSeconds, secondsUntilPacificMidnight } from "./youtube-quota.js";

const apiError = (status, error) => ({ response: { status, data: { error } } });

test("the pause lasts until midnight Pacific time, when Google resets daily quotas", () => {
  // 07:00 UTC is midnight PDT in September.
  assert.equal(secondsUntilPacificMidnight(new Date("2026-09-13T07:00:00Z")), 86_400);
  // 06:59 UTC the next day is 23:59 PDT.
  assert.equal(secondsUntilPacificMidnight(new Date("2026-09-14T06:59:00Z")), 60);
  // 08:00 UTC is midnight PST in January.
  assert.equal(secondsUntilPacificMidnight(new Date("2026-01-15T08:00:00Z")), 86_400);
});

test("the daily search quota error seen live pauses searching until the reset", () => {
  const live = apiError(429, {
    code: 429,
    status: "RESOURCE_EXHAUSTED",
    message:
      "Quota exceeded for quota metric 'Search Queries' and limit 'Search Queries per day' of service " +
      "'youtube.googleapis.com' for consumer 'project_number:123'.",
    errors: [{ reason: "rateLimitExceeded", domain: "global" }],
  });

  // 23:00 PDT: one hour left.
  assert.equal(quotaBlockSeconds(live, new Date("2026-09-14T06:00:00Z")), 3_600);
  // 23:59 PDT: never less than five minutes.
  assert.equal(quotaBlockSeconds(live, new Date("2026-09-14T06:59:00Z")), 300);
});

test("the documented quotaExceeded form is also a daily pause", () => {
  const documented = apiError(403, {
    code: 403,
    message: "The request cannot be completed because you have exceeded your quota.",
    errors: [{ reason: "quotaExceeded", domain: "youtube.quota" }],
  });

  assert.equal(quotaBlockSeconds(documented, new Date("2026-09-14T06:00:00Z")), 3_600);
});

test("a short rate limit pauses for a minute and a bad key for ten", () => {
  const perMinute = apiError(429, {
    message: "Quota exceeded for quota metric 'Queries' and limit 'Queries per minute'.",
    errors: [{ reason: "rateLimitExceeded" }],
  });

  const badKey = apiError(400, {
    message: "API key not valid. Please pass a valid API key.",
    errors: [{ reason: "keyInvalid" }],
  });

  assert.equal(quotaBlockSeconds(perMinute), 60);
  assert.equal(quotaBlockSeconds(badKey), 600);
});

test("errors unrelated to quota or the key do not pause searching", () => {
  assert.equal(quotaBlockSeconds(apiError(500, { message: "Backend Error" })), 0);
  assert.equal(quotaBlockSeconds(new Error("socket hang up")), 0);
  assert.equal(quotaBlockSeconds(undefined), 0);
});
