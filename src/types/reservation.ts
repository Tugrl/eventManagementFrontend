export type ReservationChannel = "PHONE" | "WHATSAPP" | "INSTAGRAM" | "WALK_IN" | "AUTOMATIC" | "OTHER";

export type ReservationItem = {
  id: number;
  customerName: string;
  eventId: number;
  eventTitle: string;
  eventDate: string;
  reservationCode: string;
  customerPhone: string;
  customerEmail?: string | null;
  guestCount: number;
  reservationChannel: ReservationChannel;
  tableNumber?: string | null;
  depositAmount: number;
  finalTicketPrice: number;
  totalTicketAmount: number;
  paidAmount: number;
  remainingAmount: number;
  depositStatus: "PENDING" | "PAID" | "PARTIALLY_PAID" | "REFUNDED";
  reservationStatus: "ACTIVE" | "CANCELLED" | "NO_SHOW" | "COMPLETED";
  notes?: string | null;
  createdAt: string;
};

export type ReservationRequest = {
  customerName: string;
  customerPhone: string;
  customerEmail?: string;
  guestCount: number;
  reservationChannel: ReservationChannel;
  tableNumber?: string;
  depositAmount?: number;
  notes?: string;
};

export type ReservationPayment = {
  id: number;
  reservationId: number;
  eventId: number;
  amount: number;
  paymentDate: string;
  paymentMethod: "BANK_TRANSFER" | "CASH" | "CREDIT_CARD" | "OTHER";
  bankReference?: string | null;
  description?: string | null;
  financialTransactionId?: number | null;
  createdAt: string;
};

export type ReservationPaymentRequest = {
  amount: number;
  paymentDate: string;
  paymentMethod: "BANK_TRANSFER" | "CASH" | "CREDIT_CARD" | "OTHER";
  bankReference?: string;
  description?: string;
};
