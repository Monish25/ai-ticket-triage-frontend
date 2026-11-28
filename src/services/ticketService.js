import api from "./api";

// GET /tickets takes include_closed, triage_state and proposal_status; other filters run in the browser.
export const ticketService = {
  list: async (params = {}, signal) => (await api.get("/tickets", { params, signal })).data,
  get: async (hubspotId, signal) => (await api.get(`/tickets/${encodeURIComponent(hubspotId)}`, { signal })).data,
  retriage: async (hubspotId, note) =>
    (await api.post(`/tickets/${encodeURIComponent(hubspotId)}/retriage`, { note })).data,
  classify: async (hubspotId, payload) =>
    (await api.put(`/tickets/${encodeURIComponent(hubspotId)}/classification`, payload)).data,
};
