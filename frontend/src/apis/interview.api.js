import api from "../utils/axios";

/**
 * These used to swallow every failure and return null, so a server error became
 * a "Cannot read properties of null" crash several lines later, with nothing to
 * show the user. They now reject and let the caller decide what to display.
 */

export const startInterview = async (data) => {
  const response = await api.post("/api/interview/start", data);
  return response.data;
};

export const getInterview = async (id) => {
  const response = await api.get(`/api/interview/${id}`);
  return response.data;
};

export const submitAnswer = async (data) => {
  const response = await api.post("/api/interview/answer", data);
  return response.data;
};

export const getAllInterviews = async () => {
  const response = await api.get("/api/interview/all");
  return response.data;
};
