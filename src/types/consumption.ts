export type ConsumptionPlan = {
  id: number;
  eventId: number;
  inventoryItemId: number | null;
  productName: string;
  category: string;
  estimatedConsumptionPerPerson: number;
  expectedGuestCount: number;
  wastePercentage: number;
  unitCost: number;
  requiredQuantity: number;
  totalCost: number;
  notes?: string | null;
  createdAt: string;
};

export type ConsumptionPlanRequest = {
  inventoryItemId: number;
  category: string;
  estimatedConsumptionPerPerson: number;
  expectedGuestCount?: number;
  wastePercentage: number;
  notes?: string;
};
