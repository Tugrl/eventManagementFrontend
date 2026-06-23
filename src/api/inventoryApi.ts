import { api } from "./axios";
import type { EventInventoryReconciliationRequest, EventInventoryUsageRequest, InventoryItemRequest, InventoryMovementRequest } from "../types/inventory";

export const inventoryApi = {
  items: () => api.get("/api/inventory/items"),
  createItem: (payload: InventoryItemRequest) => api.post("/api/inventory/items", payload),
  updateItem: (id: number, payload: InventoryItemRequest) => api.put(`/api/inventory/items/${id}`, payload),
  deleteItem: (id: number) => api.delete(`/api/inventory/items/${id}`),
  movements: (startDate?: string, endDate?: string) => api.get("/api/inventory/movements", { params: { startDate, endDate } }),
  createMovement: (payload: InventoryMovementRequest) => api.post("/api/inventory/movements", payload),
  createUsage: (payload: EventInventoryUsageRequest) => api.post("/api/inventory/event-usages", payload),
  usageReport: (startDate?: string, endDate?: string) => api.get("/api/inventory/reports/usages", { params: { startDate, endDate } }),
  eventUsages: (eventId: number) => api.get(`/api/inventory/events/${eventId}/usages`),
  closingInventory: (eventId: number) => api.get(`/api/events/${eventId}/closing-inventory`),
  createClosingInventoryItem: (eventId: number, inventoryItemId: number) => api.post(`/api/events/${eventId}/closing-inventory`, { inventoryItemId }),
  updateClosingInventoryItem: (eventId: number, id: number, payload: EventInventoryReconciliationRequest) => api.put(`/api/events/${eventId}/closing-inventory/${id}`, payload),
  finalizeClosingInventory: (eventId: number) => api.post(`/api/events/${eventId}/closing-inventory/finalize`)
};
