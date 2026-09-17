import { test } from "node:test";
import assert from "node:assert/strict";

import { pickVideo, topicCacheKey } from "./video-pick.js";

const result = (videoId, channelTitle, title = `Video ${videoId}`) => ({
  id: { kind: "youtube#video", videoId },
  snippet: { title, channelTitle },
});

test("prefers the Virtual Code channel when it is among the results", () => {
  const video = pickVideo([result("a", "Some Channel"), result("b", "Virtual Code")]);

  assert.deepEqual(video, {
    title: "Video b",
    channel: "Virtual Code",
    url: "https://www.youtube.com/watch?v=b",
  });
});

test("otherwise takes the first result", () => {
  const video = pickVideo([result("a", "Traversy Media"), result("b", "freeCodeCamp")]);
  assert.equal(video.url, "https://www.youtube.com/watch?v=a");
});

test("skips results that are not videos, and returns null when nothing is usable", () => {
  assert.equal(pickVideo([{ id: { kind: "youtube#channel" }, snippet: { title: "x", channelTitle: "y" } }]), null);
  assert.equal(pickVideo([]), null);
  assert.equal(pickVideo(undefined), null);
});

test("equivalent topics share one cache entry", () => {
  assert.equal(topicCacheKey("  Docker & Kubernetes "), topicCacheKey("docker kubernetes"));
  assert.match(topicCacheKey("React Hooks"), /^yt:v2:/);
});

test("languages told apart only by symbols keep separate cache entries", () => {
  const keys = new Set(["C++ Fundamentals", "C# Fundamentals", "C Fundamentals", ".NET Fundamentals"].map(topicCacheKey));
  assert.equal(keys.size, 4);
});

test("a namespace keeps a stub API's results apart from real ones", () => {
  assert.equal(topicCacheKey("React Hooks", "ab12cd34:"), "yt:v2:ab12cd34:react hooks");
  assert.notEqual(topicCacheKey("React Hooks", "ab12cd34:"), topicCacheKey("React Hooks"));
});
