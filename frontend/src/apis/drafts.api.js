import api from "../utils/axios";

/** Saved resumes made in the builder. Free; the server keeps up to 10 per account. */

const path = (id) => `/api/resume/drafts/${encodeURIComponent(id)}`;

/** `{ data: [{ id, title, version, createdAt, updatedAt }], limit }`, most recently edited first. */
export const listDrafts = async () => (await api.get("/api/resume/drafts")).data;

export const createDraft = async ({ title, data } = {}) => (await api.post("/api/resume/drafts", { title, data })).data;

export const getDraft = async (id) => (await api.get(path(id))).data;

/** Rejected with 409 DRAFT_CONFLICT (and `currentVersion`) when `baseVersion` is no longer the latest. */
export const updateDraft = async (id, { title, data, baseVersion }) => (await api.put(path(id), { title, data, baseVersion })).data;

export const deleteDraft = async (id) => (await api.delete(path(id))).data;

export const duplicateDraft = async (id) => (await api.post(`${path(id)}/duplicate`)).data;
