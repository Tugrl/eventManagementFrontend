import { api } from "./axios";
import type { EventCreateRequest, EventItem, EventRevenueRequest } from "../types/event";

export const eventApi = {
  list: () => api.get("/api/events"),
  detail: (eventId: number) => api.get(`/api/events/${eventId}`),
  summary: (eventId: number) => api.get(`/api/events/${eventId}/summary`),
  revenues: (eventId: number) => api.get(`/api/events/${eventId}/revenues`),
  createRevenue: (eventId: number, payload: EventRevenueRequest) => api.post(`/api/events/${eventId}/revenues`, payload),
  create: (payload: EventCreateRequest) => api.post("/api/events", payload),
  update: (eventId: number, payload: EventCreateRequest) => api.put(`/api/events/${eventId}`, payload),
  updateStatus: (eventId: number, status: EventItem["status"]) => api.patch(`/api/events/${eventId}/status`, { status }),
  finalizeCosts: (eventId: number) => api.patch(`/api/events/${eventId}/finalize-costs`),
  finalizeConsumption: (eventId: number) => api.patch(`/api/events/${eventId}/finalize-consumption`),
  finalizePricing: (eventId: number) => api.patch(`/api/events/${eventId}/finalize-pricing`),
  remove: (eventId: number) => api.delete(`/api/events/${eventId}`)
};
