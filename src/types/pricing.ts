export type TicketPriceSuggestion = {
  id: number;
  eventId: number;
  totalEstimatedCost: number;
  targetProfitMargin: number;
  targetRevenue: number;
  expectedGuestCount: number;
  suggestedTicketPrice: number;
  createdAt: string;
};
