import api from "./api";

// POST /admin/demo-reset, Administrator only. The word RESET is the backend's own
// check that the person confirmed. The reset talks to HubSpot, so it gets longer than the usual 30 s.
export const demoService = {
  reset: async () => (await api.post("/admin/demo-reset", { confirm: "RESET" }, { timeout: 120000 })).data,
};
