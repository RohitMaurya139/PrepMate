import Redis from "ioredis";
import { env, envInt, isProduction } from "../env.js";

/**
 * Shared Redis client.
 *
 * IMPORTANT: this module reads REDIS_URL at import time, so every service entry
 * point must evaluate `import "dotenv/config"` BEFORE it imports anything that
 * reaches this file. ES module imports are evaluated in source order, so that
 * simply means keeping `import "dotenv/config"` as the first import in index.js.
 * (Previously services called dotenv.config() in the module *body*, which runs
 * after all imports have already been evaluated -- so REDIS_URL was always
 * undefined here and every service silently talked to localhost:6379.)
 */

const REDIS_URL = env("REDIS_URL");

if (!REDIS_URL) {
  const message =
    "[redis] REDIS_URL is not set. Falling back to redis://127.0.0.1:6379 " +
    "(use `npm run dev:redis` locally, or an ElastiCache endpoint in AWS).";

  if (isProduction()) {
    // Never let production quietly point at a loopback address.
    throw new Error("[redis] REDIS_URL is required when NODE_ENV=production.");
  }

  console.warn(message);
}

const options = {
  // Fail a command after a couple of attempts rather than queueing it forever,
  // so a Redis outage surfaces as a fast 5xx instead of a hung request.
  maxRetriesPerRequest: envInt("REDIS_MAX_RETRIES_PER_REQUEST", 2),
  enableReadyCheck: true,
  connectTimeout: envInt("REDIS_CONNECT_TIMEOUT_MS", 10_000),
  // Exponential backoff, capped, so a cold ElastiCache node does not get hammered.
  retryStrategy: (attempt) => Math.min(attempt * 200, 5_000),
};

const redis = REDIS_URL ? new Redis(REDIS_URL, options) : new Redis(options);

redis.on("connect", () => console.log("[redis] connected"));
redis.on("ready", () => console.log("[redis] ready"));

// Without an 'error' listener ioredis emits an unhandled error event, which on
// modern Node crashes the process the moment Redis blips.
redis.on("error", (error) => console.error(`[redis] ${error.message}`));

redis.on("end", () => console.warn("[redis] connection closed"));

/**
 * Cache helpers. Redis is a cache here, never the source of truth, so a cache
 * failure must degrade to a database read rather than fail the request.
 */

export const cacheGet = async (key) => {
  try {
    const cached = await redis.get(key);
    return cached ? JSON.parse(cached) : null;
  } catch (error) {
    console.error(`[redis] cacheGet(${key}) failed: ${error.message}`);
    return null;
  }
};

/** Always pass a TTL: unbounded cache entries go stale and are never evicted. */
export const cacheSet = async (key, value, ttlSeconds) => {
  try {
    await redis.set(key, JSON.stringify(value), "EX", ttlSeconds);
  } catch (error) {
    console.error(`[redis] cacheSet(${key}) failed: ${error.message}`);
  }
};

export const cacheDel = async (...keys) => {
  try {
    if (keys.length) await redis.del(...keys);
  } catch (error) {
    console.error(`[redis] cacheDel(${keys.join(",")}) failed: ${error.message}`);
  }
};

/** Used by /health to report dependency status. */
export const redisHealthy = async () => {
  try {
    return (await redis.ping()) === "PONG";
  } catch {
    return false;
  }
};

export default redis;
