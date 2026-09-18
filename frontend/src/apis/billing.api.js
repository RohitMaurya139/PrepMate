import api from "../utils/axios";

/** Coin plans plus the server-side price of every AI action. */
export const getPlans = async () => {
  const response = await api.get("/api/billing/plans");
  return response.data;
};

/** The signed-in user's coin purchases, newest first (the last 50). */
export const getPaymentHistory = async () => {
  const response = await api.get("/api/billing/history");
  return response.data?.payments ?? [];
};
