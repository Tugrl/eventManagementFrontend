export type EmployeeType = "FIXED" | "EXTRA";

export interface Employee {
  id: number;
  fullName: string;
  roleName: string | null;
  employeeType: EmployeeType;
  defaultDailyRate: number;
  servicePoint: number;
  phone: string | null;
  notes: string | null;
}

export interface EmployeeRequest {
  fullName: string;
  roleName?: string | null;
  employeeType: EmployeeType;
  defaultDailyRate?: number;
  servicePoint?: number;
  phone?: string | null;
  notes?: string | null;
}

export interface ServicePayoutItemRequest {
  employeeId: number;
  points?: number;
}

export interface ServicePayoutRequest {
  payoutDate: string;
  eventId?: number | null;
  accountId?: number | null;
  paymentMethodId?: number | null;
  categoryId?: number | null;
  totalServiceAmount: number;
  notes?: string | null;
  items: ServicePayoutItemRequest[];
}

export interface ServicePayoutItem {
  employeeId: number;
  employeeName: string;
  points: number;
  payoutAmount: number;
}

export interface ServicePayout {
  id: number;
  payoutDate: string;
  eventId: number | null;
  totalServiceAmount: number;
  totalPoints: number;
  amountPerPoint: number;
  financialTransactionId: number | null;
  notes: string | null;
  items: ServicePayoutItem[];
}
