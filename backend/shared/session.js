/**
 * Single source of truth for session storage and cookie semantics.
 *
 * The gateway reads sessions and the auth service writes them; keeping the key
 * format, TTL and cookie flags in one place stops the two drifting apart.
 */

import { env, envBool, envInt, isProduction } from "./env.js";

export const SESSION_COOKIE = "session";

/** Seven days, matching the cookie maxAge below. */
export const SESSION_TTL_SECONDS = envInt("SESSION_TTL_SECONDS", 60 * 60 * 24 * 7);

export const sessionKey = (sessionId) => `session:${sessionId}`;

/**
 * Cookie flags.
 *
 * Previously these were hard-coded to `secure: true, sameSite: "none"`, which
 * browsers reject over plain http -- so login could never work on localhost.
 * Defaults now follow NODE_ENV and can be overridden for split-domain
 * deployments (frontend on CloudFront, API on another host) where the cookie
 * genuinely has to be cross-site.
 */
export const cookieOptions = () => {
  const secure = envBool("COOKIE_SECURE", isProduction());

  // SameSite=None is only honoured on secure cookies, so it must not be the
  // default for local http development.
  const sameSite = env("COOKIE_SAME_SITE", secure ? "none" : "lax");
  const domain = env("COOKIE_DOMAIN");

  return {
    httpOnly: true,
    secure,
    sameSite,
    maxAge: SESSION_TTL_SECONDS * 1000,
    path: "/",
    ...(domain ? { domain } : {}),
  };
};

/** Same flags minus maxAge -- clearCookie must match or the browser keeps it. */
export const clearCookieOptions = () => {
  const { maxAge, ...rest } = cookieOptions();
  return rest;
};

/** The fields the gateway injects downstream; keep this shape stable. */
export const toSessionPayload = (user) => ({
  userId: String(user._id),
  name: user.name,
  email: user.email,
  interviewCoin: user.interviewCoin,
});

/**
 * Sessions are keyed by an opaque session id, so a balance change made outside
 * the request that owns the cookie (a Razorpay credit, say) has no way to find
 * the cached copies to refresh. We therefore track the live session ids for a
 * user in a Redis set and fan updates out across them.
 */

export const userSessionsKey = (userId) => `user-sessions:${userId}`;

export const trackSession = async (redis, userId, sessionId) => {
  const key = userSessionsKey(userId);
  await redis.sadd(key, sessionId);
  await redis.expire(key, SESSION_TTL_SECONDS);
};

export const untrackSession = async (redis, userId, sessionId) => {
  if (!userId || !sessionId) return;
  await redis.srem(userSessionsKey(userId), sessionId);
};

/**
 * Merge `patch` into every live session for a user. Best-effort: the database
 * is the source of truth, so a failure here only means a slightly stale
 * coin balance in the UI until the next login.
 */
export const patchUserSessions = async (redis, userId, patch) => {
  try {
    const key = userSessionsKey(userId);
    const sessionIds = await redis.smembers(key);
    if (!sessionIds.length) return;

    await Promise.all(
      sessionIds.map(async (sessionId) => {
        const raw = await redis.get(sessionKey(sessionId));

        if (!raw) {
          // Expired session: drop it from the index so the set does not grow.
          await redis.srem(key, sessionId);
          return;
        }

        const merged = { ...JSON.parse(raw), ...patch };

        // XX: only overwrite a session that still exists. A logout landing
        // between the read above and this write used to be undone -- the
        // plain SET recreated the deleted session for another week. KEEPTTL:
        // the session keeps its own expiry. (Both need Redis 6.0 or newer.)
        const written = await redis.set(sessionKey(sessionId), JSON.stringify(merged), "KEEPTTL", "XX");

        if (written === null) await redis.srem(key, sessionId);
      })
    );
  } catch (error) {
    console.error(`[session] failed to patch sessions for ${userId}: ${error.message}`);
  }
};
