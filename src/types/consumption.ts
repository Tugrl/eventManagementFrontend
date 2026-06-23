import type { InventoryUnit } from "./inventory";

export type ConsumptionPlan = {
  id: number;
  eventId: number;
  inventoryItemId: number | null;
  productName: string;
  category: string;
  estimatedConsumptionPerPerson: number;
  inputUnit: InventoryUnit;
  stockUnit: InventoryUnit | null;
  expectedGuestCount: number;
  wastePercentage: number;
  unitCost: number;
  convertedUnitQuantity: number;
  requiredQuantity: number;
  totalCost: number;
  notes?: string | null;
  createdAt: string;
};

export type ConsumptionPlanRequest = {
  inventoryItemId: number;
  category: string;
  estimatedConsumptionPerPerson: number;
  inputUnit: InventoryUnit;
  expectedGuestCount?: number;
  wastePercentage: number;
  notes?: string;
};
