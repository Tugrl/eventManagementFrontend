export type ContactType = "CUSTOMER" | "SUPPLIER" | "ARTIST" | "EMPLOYEE" | "OTHER";
export type ContactMovementType = "RECEIVABLE" | "COLLECTION" | "PAYABLE" | "PAYMENT" | "ADJUSTMENT";

export interface Contact {
  id: number;
  name: string;
  contactType: ContactType;
  phone: string | null;
  email: string | null;
  taxNumber: string | null;
  notes: string | null;
  openingBalance: number;
  currentBalance: number;
  openReceivableAmount?: number;
  openPayableAmount?: number;
  lastMovementDate?: string | null;
}

export interface ContactRequest {
  name: string;
  contactType: ContactType;
  phone?: string | null;
  email?: string | null;
  taxNumber?: string | null;
  notes?: string | null;
  openingBalance?: number;
}

export interface ContactMovement {
  id: number;
  contactId: number;
  financialTransactionId: number | null;
  documentId?: number | null;
  settlementId?: number | null;
  movementDate: string;
  movementType: ContactMovementType;
  amount: number;
  balanceDelta: number;
  remainingDocumentAmount?: number | null;
  description: string | null;
}

export interface ContactMovementRequest {
  movementDate: string;
  movementType: ContactMovementType;
  amount: number;
  financialTransactionId?: number | null;
  accountId?: number | null;
  paymentMethodId?: number | null;
  categoryId?: number | null;
  revenueChannelId?: number | null;
  eventId?: number | null;
  documentId?: number | null;
  dueDate?: string | null;
  description?: string | null;
}
