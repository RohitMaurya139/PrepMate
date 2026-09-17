import api from "../utils/axios";

/** The default resume. Returns null when the user simply has no resume yet (404). */
export const getResume = async () => {
  try {
    const response = await api.get("/api/resume/get-resume");
    return response.data;
  } catch (error) {
    if (error?.response?.status === 404) return null;
    throw error;
  }
};

/**
 * Upload and analyse a resume; it joins the library and becomes the default.
 * `targetRole` is optional: the report then judges skills against that role
 * instead of the role the resume fits best.
 */
export const uploadResume = async (file, { targetRole } = {}) => {
  const formData = new FormData();
  formData.append("resume", file);

  if (typeof targetRole === "string" && targetRole.trim()) {
    formData.append("targetRole", targetRole.trim());
  }

  const response = await api.post("/api/resume/upload", formData);
  return response.data;
};

/**
 * Re-score a resume analysed before the marking scheme, from its stored text.
 * Free and one-time: the service refuses once the resume has a report. Without
 * a `resumeId` the default resume is re-scored.
 */
export const upgradeReport = async ({ targetRole, resumeId } = {}) => {
  const body = {};

  if (typeof targetRole === "string" && targetRole.trim()) body.targetRole = targetRole.trim();
  if (resumeId) body.resumeId = resumeId;

  const response = await api.post("/api/resume/upgrade-report", body);
  return response.data;
};

/** Deletes the default resume and its saved reports. The Scorer deletes by id through the library instead. */
export const deleteResume = async () => {
  const response = await api.delete("/api/resume");
  return response.data;
};

/** Every resume in the library, default first. */
export const listResumes = async () => {
  const response = await api.get("/api/resume/library");
  return response.data;
};

/** Save a PDF to the library without analysing it. Free; the same text again returns its existing entry. */
export const addResumeToLibrary = async (file) => {
  const formData = new FormData();
  formData.append("resume", file);

  const response = await api.post("/api/resume/library", formData);
  return response.data;
};

/** One library resume with its full analysis. */
export const getLibraryResume = async (id) => {
  const response = await api.get(`/api/resume/library/${encodeURIComponent(id)}`);
  return response.data;
};

/**
 * Score a resume that was only added: paid, or free when this text was already
 * scored for that role. `targetRole` works as it does for an upload. Returns the new balance.
 */
export const analyseLibraryResume = async (id, { targetRole } = {}) => {
  const body = typeof targetRole === "string" && targetRole.trim() ? { targetRole: targetRole.trim() } : {};

  const response = await api.post(`/api/resume/library/${encodeURIComponent(id)}/analyse`, body);
  return response.data;
};

/** Use this resume for interviews, roadmaps and the builder import. */
export const setDefaultResume = async (id) => {
  const response = await api.put(`/api/resume/library/${encodeURIComponent(id)}/default`);
  return response.data;
};

/** Delete one resume; the response carries the default that remains, if any. */
export const deleteLibraryResume = async (id) => {
  const response = await api.delete(`/api/resume/library/${encodeURIComponent(id)}`);
  return response.data;
};
