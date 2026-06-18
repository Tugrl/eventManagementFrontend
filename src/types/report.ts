export type Dashboard = {
  totalEvents: number;
  upcomingEvents: number;
  completedEvents: number;
  totalReservations: number;
  totalPaidDeposits: number;
  totalEstimatedRevenue: number;
  totalEstimatedCost: number;
  totalEstimatedProfit: number;
  nearestEvents: {
    id: number;
    title: string;
    eventDate: string;
    venueName: string;
  }[];
};
