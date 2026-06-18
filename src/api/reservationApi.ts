import { api } from "./axios";
import type { ReservationPaymentRequest, ReservationRequest } from "../types/reservation";

export const reservationApi = {
  listAll: () => api.get("/api/reservations"),
  list: (eventId: number) => api.get(`/api/events/${eventId}/reservations`),
  detail: (reservationId: number) => api.get(`/api/reservations/${reservationId}`),
  create: (eventId: number, payload: ReservationRequest) => api.post(`/api/events/${eventId}/reservations`, payload),
  update: (reservationId: number, payload: ReservationRequest) => api.put(`/api/reservations/${reservationId}`, payload),
  cancel: (reservationId: number) => api.patch(`/api/reservations/${reservationId}/cancel`),
  payments: (reservationId: number) => api.get(`/api/reservations/${reservationId}/payments`),
  createPayment: (reservationId: number, payload: ReservationPaymentRequest) => api.post(`/api/reservations/${reservationId}/payments`, payload),
  deletePayment: (paymentId: number) => api.delete(`/api/reservation-payments/${paymentId}`)
};
