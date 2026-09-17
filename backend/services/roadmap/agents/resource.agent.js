import llm from "../configs/llm.js";
import searchVideo from "../configs/youtube.js";
import { isUsable, verifyLinks } from "../configs/link-check.js";
import { envBool } from "../../../shared/env.js";
import { cacheGet, cacheSet } from "../../../shared/redis/redis.js";

const DOCS_PROMPT = `
You are an expert software engineer.

For every module below return the best page to learn it from.

Rules:

1. Prefer official documentation.
2. If official documentation does not exist, return the best learning article.
3. Link to the specific page that teaches the module's topic, not a site's homepage or documentation index.
4. Only return a URL you are confident exists. If you are not sure, return an empty string.
5. Return ONLY valid JSON.
6. Do not explain anything.
7. Keep the same title.
8. Every article must be a full https:// URL.

Return format:

[
  {
    "title":"",
    "article":""
  }
]
`;

/** Titles are matched loosely: the model often changes punctuation or case. */
const titleKey = (title) => String(title).toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

const linkCache = { get: cacheGet, set: cacheSet };

/**
 * Attach a video and an article to every module.
 *
 * Both lookups are best-effort: a roadmap without links is still useful, so a
 * YouTube quota error or an unusable docs reply must not fail the request. They
 * are independent, so they run side by side to stay inside the gateway's 120s
 * LLM timeout after the roadmap itself has been generated. Documentation links
 * are checked before they are attached.
 */
const resourceAgent = async (state) => {
  const roadmap = state.roadmap;

  if (!roadmap?.modules?.length) return state;

  const [docsMap, videos] = await Promise.all([
    fetchDocs(roadmap.modules).then(dropBrokenLinks),
    Promise.all(roadmap.modules.map((module) => findVideo(module.videoQuery || module.title))),
  ]);

  const modules = roadmap.modules.map((module, index) => ({
    ...module,
    youtube: videos[index]?.url ?? "",
    article: docsMap.get(titleKey(module.title)) ?? "",
  }));

  // Return a new object rather than mutating state.roadmap in place, so the
  // graph state stays immutable between nodes.
  return { ...state, roadmap: { ...roadmap, modules } };
};

const findVideo = async (topic) => {
  try {
    return await searchVideo(topic);
  } catch (error) {
    console.warn(`[roadmap] video lookup failed for "${topic}": ${error.message}`);
    return null;
  }
};

const fetchDocs = async (modules) => {
  const docsMap = new Map();

  try {
    const docs = await llm.invokeJson(
      [
        { role: "system", content: DOCS_PROMPT },
        { role: "user", content: `Modules:\n${modules.map((module) => module.title).join("\n")}` },
      ],
      {
        label: "documentation lookup",
        deadlineMs: 25_000,
        parse: (parsed) => {
          const items = Array.isArray(parsed) ? parsed : parsed?.modules ?? parsed?.resources;

          if (!Array.isArray(items)) throw new Error("expected an array of documentation links");

          return items;
        },
      }
    );

    for (const item of docs) {
      // Only real web links: these render as <a href>, so never trust a scheme
      // like javascript: that a model could be talked into producing.
      if (typeof item?.title === "string" && /^https?:\/\//i.test(item?.article ?? "")) {
        docsMap.set(titleKey(item.title), item.article);
      }
    }
  } catch (error) {
    console.warn(`[roadmap] documentation lookup failed: ${error.message}`);
  }

  return docsMap;
};

/**
 * Drop documentation links that are definitely broken or unsafe to request.
 * ROADMAP_VERIFY_LINKS=false skips the check, for example when working offline.
 */
const dropBrokenLinks = async (docsMap) => {
  if (!docsMap.size || !envBool("ROADMAP_VERIFY_LINKS", true)) return docsMap;

  try {
    const verdicts = await verifyLinks([...docsMap.values()], { cache: linkCache });
    const kept = new Map([...docsMap].filter(([, url]) => isUsable(verdicts.get(url))));

    if (kept.size < docsMap.size) {
      console.warn(
        `[roadmap] dropped ${docsMap.size - kept.size} of ${docsMap.size} documentation links that failed the link check`
      );
    }

    return kept;
  } catch (error) {
    console.warn(`[roadmap] link check failed, keeping the links unverified: ${error.message}`);
    return docsMap;
  }
};

export default resourceAgent;
