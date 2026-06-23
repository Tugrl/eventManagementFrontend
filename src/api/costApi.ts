import { api } from "./axios";
import type { CostRequest, EventCostRealizationCreateRequest, EventCostRealizationRequest, PostCostToFinanceRequest } from "../types/cost";

export const costApi = {
  categories: () => api.get("/api/cost-categories"),
  createCategory: (payload: { name: string; description?: string }) => api.post("/api/cost-categories", payload),
  updateCategory: (id: number, payload: { name: string; description?: string }) => api.put(`/api/cost-categories/${id}`, payload),
  deleteCategory: (id: number) => api.delete(`/api/cost-categories/${id}`),
  costs: (eventId: number) => api.get(`/api/events/${eventId}/costs`),
  createCost: (eventId: number, payload: CostRequest) => api.post(`/api/events/${eventId}/costs`, payload),
  updateCost: (id: number, payload: CostRequest) => api.put(`/api/event-costs/${id}`, payload),
  deleteCost: (id: number) => api.delete(`/api/event-costs/${id}`),
  postToFinance: (id: number, payload: PostCostToFinanceRequest) => api.post(`/api/event-costs/${id}/post-to-finance`, payload),
  summary: (eventId: number) => api.get(`/api/events/${eventId}/cost-summary`),
  closingCosts: (eventId: number) => api.get(`/api/events/${eventId}/closing-costs`),
  createClosingCost: (eventId: number, payload: EventCostRealizationCreateRequest) => api.post(`/api/events/${eventId}/closing-costs`, payload),
  updateClosingCost: (eventId: number, id: number, payload: EventCostRealizationRequest) => api.put(`/api/events/${eventId}/closing-costs/${id}`, payload),
  finalizeClosingCosts: (eventId: number) => api.post(`/api/events/${eventId}/closing-costs/finalize`)
};

