/**
 * Recognise YouTube API errors that make every further search fail, and say
 * how long to stop searching.
 *
 * Once the daily search quota is gone every search fails until Google resets
 * it at midnight Pacific time, and the old lookup still fired one doomed
 * request per module for every roadmap. Pure, so it can be unit tested.
 */

const DAY_SECONDS = 24 * 60 * 60;
const MIN_DAILY_PAUSE_SECONDS = 5 * 60;
const RATE_LIMIT_PAUSE_SECONDS = 60;
const CONFIG_PAUSE_SECONDS = 10 * 60;

/** Seconds until the next midnight in America/Los_Angeles. */
export const secondsUntilPacificMidnight = (now = new Date()) => {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-US", {
      timeZone: "America/Los_Angeles",
      hourCycle: "h23",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    })
      .formatToParts(now)
      .filter((part) => part.type !== "literal")
      .map((part) => [part.type, Number(part.value)])
  );

  return DAY_SECONDS - (parts.hour * 3600 + parts.minute * 60 + parts.second);
};

/**
 * How long to stop calling the search API after this error, in seconds, or 0
 * when the next search may be tried straight away.
 *
 * Seen live on 2026-09-13: HTTP 429, status RESOURCE_EXHAUSTED, reason
 * rateLimitExceeded, message "... limit 'Search Queries per day' ...". The
 * documented form is HTTP 403 with reason quotaExceeded or dailyLimitExceeded.
 */
export const quotaBlockSeconds = (error, now = new Date()) => {
  const status = error?.response?.status;
  const body = error?.response?.data?.error ?? {};
  const reasons = (Array.isArray(body.errors) ? body.errors : []).map((item) => String(item?.reason ?? ""));
  const message = String(body.message ?? "");

  const daily =
    reasons.some((reason) => /^(quotaExceeded|dailyLimitExceeded)$/i.test(reason)) || /per day/i.test(message);

  if ((status === 403 || status === 429) && daily) {
    return Math.max(MIN_DAILY_PAUSE_SECONDS, secondsUntilPacificMidnight(now));
  }

  if (status === 429 || reasons.some((reason) => /rateLimitExceeded/i.test(reason))) {
    return RATE_LIMIT_PAUSE_SECONDS;
  }

  if (reasons.some((reason) => /^(keyInvalid|keyExpired|accessNotConfigured|ipRefererBlocked|forbidden)$/i.test(reason))) {
    return CONFIG_PAUSE_SECONDS;
  }

  return 0;
};
