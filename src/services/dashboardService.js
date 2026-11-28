import api from "./api";

// GET /me/dashboard: the signed-in person's home figures, scoped like the review queue.
export const dashboardService = {
  get: async (signal) => (await api.get("/me/dashboard", { signal })).data,
};
