import { api } from "./axios";
import type { AuthUser } from "../types/auth";

export type UserUpdateRequest = {
  role: AuthUser["role"];
  isActive: boolean;
};

export const userApi = {
  list: () => api.get("/api/users"),
  create: (payload: { fullName: string; email: string; password: string }) => api.post("/api/users", payload),
  update: (id: number, payload: UserUpdateRequest) => api.put(`/api/users/${id}`, payload),
  deactivate: (id: number) => api.delete(`/api/users/${id}`)
};
