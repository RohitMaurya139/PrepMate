import { cacheDel, cacheGet, cacheSet } from "../../../shared/redis/redis.js";
import { AppError, asyncHandler, badRequest, notFound, requireUserId } from "../../../shared/http/http.js";
import { withCoins } from "../../../shared/coins.js";
import { clampText, hasResumeContent, sanitizeResume } from "../../../shared/prompt-input.js";
import graph from "../graph/roadmap.graph.js";
import Roadmap from "../models/roadmap.model.js";

const CACHE_TTL_SECONDS = 60 * 60;

/** The history drawer shows a summary per roadmap, never the modules. */
const LIST_FIELDS = "title role targetPackage duration totalWeeks level useResume createdAt";
const LIST_LIMIT = 50;

/**
 * Cache keys are scoped by user.
 *
 * The previous key was `roadmap:<id>` and was read *before* the ownership
 * query, so any signed-in user who knew (or guessed) a roadmap id could read
 * another user's roadmap straight out of the cache.
 */
const roadmapKey = (userId, id) => `roadmap:${userId}:${id}`;
const listKey = (userId) => `userRoadmaps:${userId}`;

export const generateRoadmap = asyncHandler(async (req, res) => {
  const userId = requireUserId(req);
  const role = clampText(req.body?.role, 120);
  const targetPackage = clampText(req.body?.targetPackage, 40);
  const useResume = Boolean(req.body?.useResume);

  if (!role || !targetPackage) {
    throw badRequest("Role and target package are required");
  }

  // Only the fields the prompt uses, each capped: the browser sends the whole
  // stored resume and must not be able to inflate every model call.
  const resume = useResume ? sanitizeResume(req.body?.resume) : null;

  // sanitizeResume turns `{}` into an object of empty fields, so checking for
  // an object let a "personalised" roadmap with no resume data cost 20 coins.
  if (useResume && !hasResumeContent(resume)) {
    throw badRequest("Resume personalisation was requested but no resume data was provided");
  }

  // Validation is done, so charging now can only cost coins for real work,
  // and a failed generation refunds them.
  const { result: roadmap, interviewCoin } = await withCoins(
    { req, action: "roadmap-generate" },
    async () => {
      const result = await graph.invoke({ role, targetPackage, useResume, resume });

      if (!result?.roadmap?.modules?.length) {
        throw new AppError("The AI could not generate a roadmap for that role. Please try again.", 502, "ROADMAP_EMPTY");
      }

      // The validated request wins over anything with the same name in the
      // model's reply: history has to show what the user actually asked for.
      return Roadmap.create({ ...result.roadmap, userId, role, targetPackage, useResume });
    }
  );

  await cacheSet(roadmapKey(userId, roadmap._id), roadmap, CACHE_TTL_SECONDS);
  await cacheDel(listKey(userId));

  res.status(201).json({
    success: true,
    message: "Roadmap generated successfully.",
    data: roadmap,
    interviewCoin,
  });
});

export const getAllRoadmap = asyncHandler(async (req, res) => {
  const userId = requireUserId(req);

  const cached = await cacheGet(listKey(userId));

  if (cached) return res.status(200).json({ success: true, data: cached });

  const roadmaps = await Roadmap.find({ userId })
    .select(LIST_FIELDS)
    .sort({ createdAt: -1 })
    .limit(LIST_LIMIT)
    .lean();

  await cacheSet(listKey(userId), roadmaps, CACHE_TTL_SECONDS);

  res.status(200).json({ success: true, data: roadmaps });
});

export const getRoadmapbyId = asyncHandler(async (req, res) => {
  const userId = requireUserId(req);
  const { id } = req.params;

  // Ownership is established by the cache key itself, so a cache hit can only
  // ever be this user's own roadmap.
  const cached = await cacheGet(roadmapKey(userId, id));

  if (cached) {
    return res.status(200).json({ success: true, fromCache: true, data: cached });
  }

  const roadmap = await Roadmap.findOne({ _id: id, userId }).lean();

  if (!roadmap) throw notFound("Roadmap not found");

  await cacheSet(roadmapKey(userId, id), roadmap, CACHE_TTL_SECONDS);

  res.status(200).json({ success: true, fromCache: false, data: roadmap });
});

export const deleteRoadmap = asyncHandler(async (req, res) => {
  const userId = requireUserId(req);
  const { id } = req.params;

  const deleted = await Roadmap.findOneAndDelete({ _id: id, userId });

  if (!deleted) throw notFound("Roadmap not found");

  await cacheDel(roadmapKey(userId, id), listKey(userId));

  res.status(200).json({ success: true, message: "Roadmap deleted" });
});
