import api from "../utils/axios";

/** Score a library resume against a pasted job description. Paid; returns the new balance. */
export const matchJobDescription = async ({ resumeId, jobDescription, jobTitle, company }) => {
  const response = await api.post("/api/resume/jd-match", { resumeId, jobDescription, jobTitle, company });
  return response.data;
};

/** Free keyword check of a resume against a job description. No model call. */
export const previewJobMatch = async ({ resumeId, jobDescription }) => {
  const response = await api.post("/api/resume/jd-match/preview", { resumeId, jobDescription });
  return response.data;
};

/** The ten most recent analyses. */
export const getJobMatches = async () => {
  const response = await api.get("/api/resume/jd-match");
  return response.data;
};

/** Ask for a better version of one resume section. Paid; returns the new balance. */
export const assistResumeSection = async ({ section, text, targetRole, context }) => {
  const response = await api.post("/api/resume/assist", { section, text, targetRole, context });
  return response.data;
};
