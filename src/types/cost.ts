export type CostItem = {
  id: number;
  name: string;
  eventId: number;
  costCategoryId: number;
  description?: string | null;
  calculationType: "FIXED" | "PER_PERSON" | "PER_STAFF" | "PER_UNIT" | "MANUAL";
  unitCost: number;
  quantity: number;
  totalCost: number;
  isEstimated: boolean;
  financialTransactionId: number | null;
  createdAt: string;
};

export type CostCategory = {
  id: number;
  name: string;
  description?: string | null;
  isDefault: boolean;
  isActive: boolean;
};

export type CostRequest = {
  costCategoryId: number;
  name: string;
  description?: string;
  calculationType: "FIXED" | "PER_PERSON" | "PER_STAFF" | "PER_UNIT" | "MANUAL";
  unitCost: number;
  quantity: number;
  totalCost?: number;
  isEstimated: boolean;
};

export type CostSummary = {
  eventId: number;
  totalEstimatedCost: number;
  fixedCostTotal: number;
  perPersonCostTotal: number;
  staffCostTotal: number;
  unitCostTotal: number;
  manualCostTotal: number;
};

export type PostCostToFinanceRequest = {
  accountId?: number | null;
  paymentMethodId?: number | null;
  categoryId: number;
  transactionDate: string;
  description?: string | null;
};

export type CostVerificationStatus = "PENDING" | "CONFIRMED" | "ADJUSTED" | "NOT_INCURRED";
export type CostPaymentStatus = "UNPAID" | "PAID" | "STOCK";

export type EventCostRealization = {
  id: number;
  eventId: number;
  eventCostId: number | null;
  inventoryItemId: number | null;
  inventoryReconciliationId: number | null;
  costCategoryId: number;
  name: string;
  estimatedUnitCost: number;
  estimatedQuantity: number;
  estimatedTotalCost: number;
  actualUnitCost: number;
  actualQuantity: number;
  actualTotalCost: number;
  verificationStatus: CostVerificationStatus;
  paymentStatus: CostPaymentStatus;
  accountId: number | null;
  paymentMethodId: number | null;
  financialCategoryId: number | null;
  contactId: number | null;
  transactionDate: string | null;
  financialTransactionId: number | null;
  notes: string | null;
  finalized: boolean;
};

export type EventCostRealizationRequest = {
  verificationStatus: CostVerificationStatus;
  paymentStatus: CostPaymentStatus;
  actualUnitCost: number;
  actualQuantity: number;
  accountId?: number | null;
  paymentMethodId?: number | null;
  financialCategoryId?: number | null;
  contactId?: number | null;
  transactionDate?: string | null;
  notes?: string | null;
};

export type EventCostRealizationCreateRequest = {
  costCategoryId: number;
  name: string;
  actualUnitCost: number;
  actualQuantity: number;
  notes?: string | null;
};
