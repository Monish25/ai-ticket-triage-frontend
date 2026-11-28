import api from "./api";

// Routes: POST /scans (202), GET /scans (recent scans, newest first), GET /scans/latest (404
// before the first scan), GET /scans/{id}.
export const scanService = {
  start: async () => (await api.post("/scans")).data,
  list: async (limit = 20, signal) => (await api.get("/scans", { params: { limit }, signal })).data,
  get: async (id, signal) => (await api.get(`/scans/${id}`, { signal })).data,
  // Returns null when no scan has run yet instead of throwing on the documented 404.
  latest: async (signal) => {
    try {
      return (await api.get("/scans/latest", { signal })).data;
    } catch (error) {
      if (error.response?.status === 404) return null;
      throw error;
    }
  },
};
