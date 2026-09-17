import { createHash } from "node:crypto";
import axios from "axios";
import { env } from "../../../shared/env.js";
import { cacheGet, cacheSet } from "../../../shared/redis/redis.js";
import { pickVideo, topicCacheKey } from "./video-pick.js";
import { quotaBlockSeconds } from "./youtube-quota.js";

const DEFAULT_BASE_URL = "https://www.googleapis.com";

const HIT_TTL_SECONDS = 7 * 24 * 60 * 60;
const MISS_TTL_SECONDS = 24 * 60 * 60;

/**
 * YOUTUBE_API_BASE_URL exists for the e2e suite, which points the service at a
 * stub instead of spending the real search quota. Cache and pause keys are
 * namespaced by it, so stub results never mix with real ones.
 */
const apiBase = () => env("YOUTUBE_API_BASE_URL", DEFAULT_BASE_URL).replace(/\/+$/, "");

const namespaceFor = (base) =>
  base === DEFAULT_BASE_URL ? "" : `${createHash("sha256").update(base).digest("hex").slice(0, 8)}:`;

const pauseKey = (namespace) => `yt:paused:${namespace}`;

/** Also held in memory, so a pause holds while Redis is unreachable. */
let pausedUntil = 0;

const isPaused = async (namespace) => Date.now() < pausedUntil || Boolean(await cacheGet(pauseKey(namespace)));

/**
 * Find a tutorial video for a roadmap module.
 *
 * Each search costs 100 units of the default 10,000-unit daily YouTube quota,
 * so it is one search per topic, cached for a week (a topic with no video for
 * a day), with the Virtual Code channel preferred within those results. After
 * an error every further search would repeat (the daily quota, a bad key),
 * searching pauses instead of failing once per module for every roadmap.
 *
 * Returns null rather than throwing: the roadmap is still useful without a
 * video. Failed lookups are not cached, so they are retried next time.
 */
const searchVideo = async (topic) => {
  const apiKey = env("YOUTUBE_API_KEY");

  if (!apiKey || !topic) return null;

  const base = apiBase();
  const namespace = namespaceFor(base);
  const key = topicCacheKey(topic, namespace);
  const cached = await cacheGet(key);

  if (cached) return cached.video ?? null;

  if (await isPaused(namespace)) return null;

  try {
    const { data } = await axios.get(`${base}/youtube/v3/search`, {
      params: {
        key: apiKey,
        part: "snippet",
        q: `${topic} tutorial`,
        maxResults: 5,
        type: "video",
      },
      timeout: 8000,
    });

    const video = pickVideo(data?.items);

    await cacheSet(key, { video }, video ? HIT_TTL_SECONDS : MISS_TTL_SECONDS);

    return video;
  } catch (error) {
    const reason = error.response?.data?.error?.message ?? error.message;
    const pauseSeconds = quotaBlockSeconds(error);

    if (!pauseSeconds) {
      console.warn(`[roadmap] youtube lookup failed for "${topic}": ${reason}`);
      return null;
    }

    // Every search in flight fails the same way, so pause and log only once.
    if (Date.now() >= pausedUntil) {
      pausedUntil = Date.now() + pauseSeconds * 1000;
      console.warn(`[roadmap] pausing YouTube searches for ${Math.ceil(pauseSeconds / 60)} min: ${reason}`);
      await cacheSet(pauseKey(namespace), { reason }, pauseSeconds);
    }

    return null;
  }
};

export default searchVideo;
