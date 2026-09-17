// Saved resumes for the builder: free, private to each account, versioned so a
// save from an old tab can't silently overwrite a newer one, and at most
// MAX_DRAFTS per account.

import mongoose from "mongoose";

import { asyncHandler, badRequest, conflict, notFound, requireUserId } from "../../../shared/http/http.js";
import { sanitiseDraft } from "../lib/draft-spec.js";
import ResumeDraft from "../models/resumeDraft.model.js";

export const MAX_DRAFTS = 10;

const TITLE_CHARS = 80;

const titleFrom = (value, fallback) => {
  const title = typeof value === "string" ? value.replace(/\s+/g, " ").trim().slice(0, TITLE_CHARS) : "";
  return title || fallback;
};

const draftIdFrom = (req) => {
  const { id } = req.params;

  if (!mongoose.isValidObjectId(id)) throw badRequest("That resume id is not valid.");

  return id;
};

const toSummary = (draft) => ({
  id: String(draft._id),
  title: draft.title,
  version: draft.version,
  createdAt: draft.createdAt,
  updatedAt: draft.updatedAt,
});

const toDraft = (draft) => ({ ...toSummary(draft), data: draft.data });

/**
 * Insert, then count: two creates racing past a check-then-insert could both
 * exceed the limit. A create that finds the account over the limit removes
 * its own document again.
 */
const insertWithinLimit = async (userId, fields) => {
  const created = await ResumeDraft.create({ userId, ...fields });

  if ((await ResumeDraft.countDocuments({ userId })) > MAX_DRAFTS) {
    await ResumeDraft.deleteOne({ _id: created._id });
    throw conflict(`You can keep up to ${MAX_DRAFTS} resumes. Delete one to make room.`, "DRAFT_LIMIT");
  }

  return created.toObject();
};

/** GET /drafts: the account's resumes, most recently edited first, without their content. */
export const listDrafts = asyncHandler(async (req, res) => {
  const userId = requireUserId(req);

  const drafts = await ResumeDraft.find({ userId })
    .select("title version createdAt updatedAt")
    .sort({ updatedAt: -1 })
    .lean();

  res.status(200).json({ success: true, data: drafts.map(toSummary), limit: MAX_DRAFTS });
});

/** POST /drafts { title?, data? } */
export const createDraft = asyncHandler(async (req, res) => {
  const userId = requireUserId(req);
  const data = sanitiseDraft(req.body?.data ?? {});

  const created = await insertWithinLimit(userId, { title: titleFrom(req.body?.title, "My resume"), data });

  res.status(201).json({ success: true, data: toDraft(created) });
});

/** GET /drafts/:id */
export const getDraft = asyncHandler(async (req, res) => {
  const userId = requireUserId(req);
  const id = draftIdFrom(req);

  const draft = await ResumeDraft.findOne({ _id: id, userId }).lean();

  if (!draft) throw notFound("Resume not found");

  res.status(200).json({ success: true, data: toDraft(draft) });
});

/**
 * PUT /drafts/:id { title?, data?, baseVersion }
 *
 * Saves only when `baseVersion` is still the latest version. Otherwise 409
 * DRAFT_CONFLICT with `currentVersion`, and the saved copy is left as it was.
 */
export const updateDraft = asyncHandler(async (req, res) => {
  const userId = requireUserId(req);
  const id = draftIdFrom(req);
  const baseVersion = req.body?.baseVersion;

  if (!Number.isInteger(baseVersion) || baseVersion < 1) {
    throw badRequest("Send baseVersion: the version of the resume you last loaded.");
  }

  const changes = {};

  if (req.body?.title !== undefined) changes.title = titleFrom(req.body.title, "Untitled resume");
  if (req.body?.data !== undefined) changes.data = sanitiseDraft(req.body.data);

  if (!Object.keys(changes).length) throw badRequest("There is nothing to save.");

  const saved = await ResumeDraft.findOneAndUpdate(
    { _id: id, userId, version: baseVersion },
    { $set: changes, $inc: { version: 1 } },
    { returnDocument: "after", projection: { title: 1, version: 1, updatedAt: 1 } }
  ).lean();

  if (saved) {
    return res.status(200).json({
      success: true,
      data: { id, title: saved.title, version: saved.version, updatedAt: saved.updatedAt },
    });
  }

  const current = await ResumeDraft.findOne({ _id: id, userId }).select("version").lean();

  if (!current) throw notFound("Resume not found");

  // Sent here rather than thrown: the error handler passes on only a message
  // and a code, and the builder needs the current version to offer a reload.
  return res.status(409).json({
    success: false,
    code: "DRAFT_CONFLICT",
    message: "This resume was changed in another tab or on another device.",
    currentVersion: current.version,
  });
});

/** DELETE /drafts/:id */
export const deleteDraft = asyncHandler(async (req, res) => {
  const userId = requireUserId(req);
  const id = draftIdFrom(req);

  const { deletedCount } = await ResumeDraft.deleteOne({ _id: id, userId });

  if (!deletedCount) throw notFound("Resume not found");

  res.status(200).json({ success: true, message: "Resume deleted" });
});

/** POST /drafts/:id/duplicate */
export const duplicateDraft = asyncHandler(async (req, res) => {
  const userId = requireUserId(req);
  const id = draftIdFrom(req);

  const source = await ResumeDraft.findOne({ _id: id, userId }).lean();

  if (!source) throw notFound("Resume not found");

  const created = await insertWithinLimit(userId, {
    title: titleFrom(`${source.title} (copy)`, "My resume (copy)"),
    data: sanitiseDraft(source.data),
  });

  res.status(201).json({ success: true, data: toDraft(created) });
});
