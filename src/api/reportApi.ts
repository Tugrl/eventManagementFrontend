import { api } from "./axios";

export const reportApi = {
  dashboard: () => api.get("/api/reports/dashboard"),
  closingReport: (eventId: number) => api.get(`/api/events/${eventId}/closing-report`),
  createClosingReport: (eventId: number, payload: unknown) =>
    api.post(`/api/events/${eventId}/closing-report`, payload),
  updateClosingReport: (eventId: number, payload: unknown) =>
    api.put(`/api/events/${eventId}/closing-report`, payload)
};
