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
