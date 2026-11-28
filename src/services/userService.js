import api from "./api";

export const userService = {
  list: async (signal) => (await api.get("/users", { signal })).data,
  create: async (payload) => (await api.post("/users", payload)).data,
  update: async (id, payload) => (await api.patch(`/users/${id}`, payload)).data,
};
