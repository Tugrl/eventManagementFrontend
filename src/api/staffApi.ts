import { api } from "./axios";
import type { ClosingServicePayoutPaymentRequest, ClosingServicePayoutRequest, EmployeeRequest, EmployeeType, EventStaffAssignmentRequest } from "../types/staff";

export const staffApi = {
  employees: (type?: EmployeeType) => api.get("/api/staff/employees", { params: type ? { type } : undefined }),
  eventAssignments: (eventId: number) => api.get(`/api/staff/events/${eventId}/assignments`),
  saveEventAssignments: (eventId: number, payload: EventStaffAssignmentRequest) => api.put(`/api/staff/events/${eventId}/assignments`, payload),
  createEmployee: (payload: EmployeeRequest) => api.post("/api/staff/employees", payload),
  updateEmployee: (id: number, payload: EmployeeRequest) => api.put(`/api/staff/employees/${id}`, payload),
  deleteEmployee: (id: number) => api.delete(`/api/staff/employees/${id}`),
  payouts: (startDate?: string, endDate?: string) => api.get("/api/staff/service-payouts", { params: { startDate, endDate } }),
  closingPayout: (eventId: number) => api.get(`/api/events/${eventId}/closing-service-payout`),
  saveClosingPayout: (eventId: number, payload: ClosingServicePayoutRequest) => api.put(`/api/events/${eventId}/closing-service-payout`, payload),
  finalizeClosingPayout: (eventId: number) => api.post(`/api/events/${eventId}/closing-service-payout/finalize`),
  payClosingPayout: (eventId: number, payload: ClosingServicePayoutPaymentRequest) => api.post(`/api/events/${eventId}/closing-service-payout/pay`, payload)
};
