/**
 * Choosing a tutorial video for a roadmap module from YouTube search results.
 *
 * Pure functions, kept apart from the API call so they can be unit tested.
 */

const PREFERRED_CHANNEL = "virtual code";

const isVideo = (item) => typeof item?.id?.videoId === "string" && item.id.videoId.length > 0;

/** Prefer the Virtual Code channel within the results, otherwise the top video. */
export const pickVideo = (items) => {
  const videos = (Array.isArray(items) ? items : []).filter(isVideo);

  if (!videos.length) return null;

  const preferred = videos.find((item) =>
    String(item.snippet?.channelTitle ?? "").toLowerCase().includes(PREFERRED_CHANNEL)
  );

  const video = preferred ?? videos[0];

  return {
    title: video.snippet?.title ?? "",
    channel: video.snippet?.channelTitle ?? "",
    url: `https://www.youtube.com/watch?v=${encodeURIComponent(video.id.videoId)}`,
  };
};

/**
 * Normalised so "Docker & Kubernetes" and "docker kubernetes" share one cache
 * entry, while the symbols that name different languages survive as words:
 * stripping them filed C++, C# and C tutorials under the same key. The
 * namespace keeps results from a stub API apart from real ones.
 */
export const topicCacheKey = (topic, namespace = "") => {
  const words = String(topic ?? "")
    .toLowerCase()
    .replace(/\+/g, " plus ")
    .replace(/#/g, " sharp ")
    .replace(/\./g, " dot ")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

  return `yt:v2:${namespace}${words}`;
};
