import axios from "axios";

const api = axios.create({
  baseURL: import.meta.env.VITE_BACKEND_URL,
  withCredentials: true,
  // Roadmap, resume analysis and interview turns all wait on an LLM, so the
  // default (no timeout) is replaced with something generous but finite.
  timeout: 120000,
});

/**
 * Called when an authenticated request comes back 401 because the session has
 * gone (expired cookie, signed out in another tab). App registers a handler
 * that clears the signed-in user, so protected routes send the visitor home
 * instead of every screen showing a raw "Session expired" error.
 */
let onSessionExpired = null;

export const setSessionExpiredHandler = (handler) => {
  onSessionExpired = handler;
};

/** A 401 from these is the normal signed-out answer, not an expired session. */
const AUTH_PROBES = ["/api/me", "/api/auth/login"];

api.interceptors.response.use(
  (response) => response,
  (error) => {
    const url = error?.config?.url ?? "";

    if (error?.response?.status === 401 && !AUTH_PROBES.some((probe) => url.startsWith(probe))) {
      onSessionExpired?.();
    }

    return Promise.reject(error);
  }
);

/**
 * Pull a human-readable message out of an axios failure.
 *
 * The API answers errors as { success:false, message }, so prefer that over
 * axios' own "Request failed with status code 500".
 */
export const errorMessage = (error, fallback = "Something went wrong. Please try again.") => {
  if (error?.response?.data?.message) return error.response.data.message;

  if (error?.code === "ECONNABORTED") return "That took too long. Please try again.";

  if (!error?.response) return "Cannot reach the server. Check your connection and try again.";

  return error.message || fallback;
};

/** True when the session has gone (expired cookie, signed out elsewhere). */
export const isAuthError = (error) => error?.response?.status === 401;

/** True when the AI provider is busy and the same request is worth retrying. */
export const isRateLimited = (error) => error?.response?.status === 429;

/** True when the action costs more interview coins than the user has. */
export const isInsufficientCoins = (error) => error?.response?.data?.code === "INSUFFICIENT_COINS";

/** True when the API refused the request with this error `code`. */
export const hasErrorCode = (error, code) => error?.response?.data?.code === code;

export default api;
