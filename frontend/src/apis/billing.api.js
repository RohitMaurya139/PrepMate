import api from "../utils/axios";

/** Coin plans plus the server-side price of every AI action. */
export const getPlans = async () => {
  const response = await api.get("/api/billing/plans");
  return response.data;
};
