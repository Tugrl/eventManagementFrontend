import { api } from "./axios";
import type { EmployeeRequest, EmployeeType, ServicePayoutRequest } from "../types/staff";

export const staffApi = {
  employees: (type?: EmployeeType) => api.get("/api/staff/employees", { params: type ? { type } : undefined }),
  createEmployee: (payload: EmployeeRequest) => api.post("/api/staff/employees", payload),
  updateEmployee: (id: number, payload: EmployeeRequest) => api.put(`/api/staff/employees/${id}`, payload),
  deleteEmployee: (id: number) => api.delete(`/api/staff/employees/${id}`),
  payouts: (startDate?: string, endDate?: string) => api.get("/api/staff/service-payouts", { params: { startDate, endDate } }),
  createPayout: (payload: ServicePayoutRequest) => api.post("/api/staff/service-payouts", payload),
  updatePayout: (id: number, payload: ServicePayoutRequest) => api.put(`/api/staff/service-payouts/${id}`, payload),
  deletePayout: (id: number) => api.delete(`/api/staff/service-payouts/${id}`)
};
