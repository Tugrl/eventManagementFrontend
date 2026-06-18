import { api } from "./axios";
import type { LoginRequest } from "../types/auth";

export const authApi = {
  login: (payload: LoginRequest) => api.post("/api/auth/login", payload),
  logout: () => api.post("/api/auth/logout"),
  me: () => api.get("/api/auth/me"),
  operationsReportPreferences: () => api.get("/api/auth/me/operations-report-preferences"),
  updateOperationsReportPreferences: (payload: { daily: string[]; events: string[]; totals: string[] }) =>
    api.put("/api/auth/me/operations-report-preferences", payload),
  register: (payload: { fullName: string; email: string; password: string }) =>
    api.post("/api/auth/register", payload)
};
