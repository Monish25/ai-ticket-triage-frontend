import api from "./api";

export const memberService = {
  list: async (signal) => (await api.get("/members", { signal })).data,
  create: async (payload) => (await api.post("/members", payload)).data,
  update: async (id, payload) => (await api.patch(`/members/${id}`, payload)).data,
  // PUT replaces the whole week: send only the enabled days.
  setShift: async (id, days) => (await api.put(`/members/${id}/shift`, { days })).data,
  addLeave: async (id, payload) => (await api.post(`/members/${id}/leave`, payload)).data,
  cancelLeave: async (leaveId) => { await api.delete(`/leave/${leaveId}`); },
};
