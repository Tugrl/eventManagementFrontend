import { api } from "./axios";
import type { ConsumptionPlanRequest } from "../types/consumption";

export const consumptionApi = {
  list: (eventId: number) => api.get(`/api/events/${eventId}/consumption-plans`),
  create: (eventId: number, payload: ConsumptionPlanRequest) => api.post(`/api/events/${eventId}/consumption-plans`, payload),
  update: (id: number, payload: ConsumptionPlanRequest) => api.put(`/api/consumption-plans/${id}`, payload),
  remove: (id: number) => api.delete(`/api/consumption-plans/${id}`)
};
