import api from "../utils/axios";

export const getCurrentUser = async () => {
  try {
    const response = await api.get("/api/me");
    return response.data;
  } catch {
    // A 401 here is the normal "not signed in yet" case, not an error worth
    // surfacing, so the caller just sees "no user".
    return null;
  }
};

/**
 * Sign out. A POST, because a state-changing GET can be triggered by any link
 * or image on another site.
 *
 * Coins are no longer spent from the browser: every paid action is charged by
 * the server that performs it, and its response carries the new balance.
 */
export const logout = async () => {
  const response = await api.post("/api/auth/logout");
  return response.data;
};
