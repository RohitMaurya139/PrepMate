import api from "../utils/axios";

/**
 * The uploaded resume as structured builder entries. Free: the upload was
 * already paid for, and the result is cached for each uploaded version.
 */
export const importBuilderProfile = async ({ resumeId, signal } = {}) => {
  const response = await api.post("/api/resume/builder-import", resumeId ? { resumeId } : {}, { signal });
  return response.data;
};

/** 2-3 rewrites of one bullet: mode is "improve", "shorten" or "impact". Paid; returns the new balance. */
export const improveBullet = async ({ mode, text, targetRole, context }) => {
  const response = await api.post("/api/resume/assist/bullet", { mode, text, targetRole, context });
  return response.data;
};

/** A score out of 100 for a builder draft, with issues pointing at the parts to fix. Paid; returns the new balance. */
export const scoreDraft = async (draft) => {
  const response = await api.post("/api/resume/builder-score", { draft });
  return response.data;
};

/** Suggestions for tailoring a draft to one job description. Paid; returns the new balance. */
export const tailorDraft = async ({ draft, jobDescription, jobTitle, company }) => {
  const response = await api.post("/api/resume/tailor", { draft, jobDescription, jobTitle, company });
  return response.data;
};
