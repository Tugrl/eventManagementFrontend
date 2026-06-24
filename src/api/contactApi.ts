import { api } from "./axios";
import type { ContactMovementRequest, ContactRequest, ContactType } from "../types/contact";
import type { FinanceDocumentType, FinanceDocumentStatus } from "../types/finance";

export interface ContactDocumentFilters {
  documentType?: FinanceDocumentType;
  status?: FinanceDocumentStatus | `${FinanceDocumentStatus},${FinanceDocumentStatus}` | string;
  startDate?: string;
  endDate?: string;
}

export const contactApi = {
  list: (type?: ContactType) => api.get("/api/contacts", { params: type ? { type } : undefined }),
  create: (payload: ContactRequest) => api.post("/api/contacts", payload),
  update: (id: number, payload: ContactRequest) => api.put(`/api/contacts/${id}`, payload),
  delete: (id: number) => api.delete(`/api/contacts/${id}`),
  documents: (id: number, filters?: ContactDocumentFilters) => api.get(`/api/contacts/${id}/documents`, { params: filters }),
  movements: (id: number) => api.get(`/api/contacts/${id}/movements`),
  createMovement: (id: number, payload: ContactMovementRequest) => api.post(`/api/contacts/${id}/movements`, payload),
  deleteMovement: (id: number, movementId: number, reason: string) => api.delete(`/api/contacts/${id}/movements/${movementId}`, { params: { reason } })
};
