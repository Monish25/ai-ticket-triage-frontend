import api from "./api";

// Work on a ticket: the agent's progress and close requests, and the Team
// Lead's review. Progress and an approved close write to HubSpot, so they may take a few seconds.
export const progressService = {
  get: async (ticketId, signal) => (await api.get(`/tickets/${encodeURIComponent(ticketId)}/progress`, { signal })).data,
  update: async (ticketId, payload) => (await api.post(`/tickets/${encodeURIComponent(ticketId)}/progress`, payload, { timeout: 60000 })).data,
  requestClose: async (ticketId, resolution) => (await api.post(`/tickets/${encodeURIComponent(ticketId)}/close-request`, { resolution })).data,
  closeRequests: async (signal) => (await api.get("/close-requests", { signal })).data,
  close: async (requestId, note = "") => (await api.post(`/close-requests/${requestId}/close`, { note }, { timeout: 60000 })).data,
  sendBack: async (requestId, reason) => (await api.post(`/close-requests/${requestId}/send-back`, { reason })).data,
};
