import api from "./api";

// Routes: PATCH /proposals/{id}, POST /proposals/decision, POST /proposals/apply.
export const proposalService = {
  edit: async (id, payload) => (await api.patch(`/proposals/${id}`, payload)).data,
  decide: async (ids, decision) => (await api.post("/proposals/decision", { ids, decision })).data,
  // Applying makes three HubSpot calls per proposal, one after another, so a full scan's worth
  // can take a minute or more: this call waits up to 3 minutes instead of the usual 30 seconds.
  apply: async () => (await api.post("/proposals/apply", null, { timeout: 180000 })).data,
};
