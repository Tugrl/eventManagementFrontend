import { api } from "./axios";

export const pricingApi = {
  createSuggestion: (eventId: number) => api.post(`/api/events/${eventId}/ticket-price-suggestion`),
  listSuggestions: (eventId: number) => api.get(`/api/events/${eventId}/ticket-price-suggestions`),
  updateFinalTicketPrice: (eventId: number, finalTicketPrice: number) =>
    api.patch(`/api/events/${eventId}/final-ticket-price`, { finalTicketPrice })
};
