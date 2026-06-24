export type EmployeeType = "FIXED" | "EXTRA";

export interface Employee {
  id: number;
  fullName: string;
  roleName: string | null;
  employeeType: EmployeeType;
  defaultDailyRate: number;
  servicePoint: number;
  phone: string | null;
  contactId?: number | null;
  contactName?: string | null;
  notes: string | null;
}

export interface EmployeeRequest {
  fullName: string;
  roleName?: string | null;
  employeeType: EmployeeType;
  defaultDailyRate?: number;
  servicePoint?: number;
  phone?: string | null;
  contactId?: number | null;
  notes?: string | null;
}

export interface EventStaffAssignmentItemRequest {
  employeeId: number;
  plannedDailyCost?: number | null;
  servicePoint?: number | null;
  notes?: string | null;
}

export interface EventStaffAssignmentRequest {
  items: EventStaffAssignmentItemRequest[];
}

export interface EventStaffAssignment {
  id: number;
  eventId: number;
  employeeId: number;
  employeeName: string;
  roleName: string | null;
  employeeType: EmployeeType;
  plannedDailyCost: number;
  servicePoint: number;
  notes: string | null;
}

export interface ServicePayoutItem {
  employeeId: number;
  employeeName: string;
  points: number;
  payoutAmount: number;
  contactId?: number | null;
  contactName?: string | null;
  contactMovementId?: number | null;
  financeDocumentId?: number | null;
  documentCreated?: boolean;
  paidAmount?: number | null;
  remainingAmount?: number | null;
  documentStatus?: string | null;
  paymentSettlementId?: number | null;
  paymentTransactionId?: number | null;
}

export interface ServicePayout {
  id: number | null;
  payoutDate: string;
  eventId: number | null;
  payoutSource: "MANUAL" | "EVENT_CLOSING";
  closingStatus: "DRAFT" | "FINALIZED" | "SKIPPED";
  paymentStatus: "UNPAID" | "PAID";
  totalServiceAmount: number;
  totalPoints: number;
  amountPerPoint: number;
  financialTransactionId: number | null;
  accountId: number | null;
  paymentMethodId: number | null;
  categoryId: number | null;
  paymentDate: string | null;
  notes: string | null;
  items: ServicePayoutItem[];
}

export interface ClosingServicePayoutRequest {
  totalServiceAmount: number;
  payoutDate: string;
  paymentStatus: "UNPAID" | "PAID";
  accountId?: number | null;
  paymentMethodId?: number | null;
  categoryId?: number | null;
  paymentDate?: string | null;
  notes?: string | null;
}

export interface ClosingServicePayoutPaymentRequest {
  accountId: number;
  paymentMethodId?: number | null;
  categoryId: number;
  paymentDate: string;
}
