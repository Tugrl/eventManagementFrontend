export type InventoryUnit = "BOTTLE" | "MILLILITER" | "GRAM" | "PIECE" | "LITER" | "KILOGRAM";
export type InventoryMovementType = "IN" | "OUT" | "ADJUSTMENT";

export interface InventoryItem {
  id: number;
  name: string;
  category: string | null;
  unit: InventoryUnit;
  unitCost: number;
  currentQuantity: number;
  minimumQuantity: number;
  bottleVolumeMl: number | null;
  belowMinimum: boolean;
}

export interface InventoryItemRequest {
  name: string;
  category?: string | null;
  unit: InventoryUnit;
  unitCost: number;
  currentQuantity: number;
  minimumQuantity: number;
  bottleVolumeMl?: number | null;
}

export interface InventoryMovementRequest {
  inventoryItemId: number;
  eventId?: number | null;
  movementType: InventoryMovementType;
  movementDate: string;
  quantity: number;
  unitCost?: number | null;
  notes?: string | null;
}

export interface InventoryMovement {
  id: number;
  inventoryItemId: number;
  itemName: string | null;
  unit: InventoryUnit | null;
  eventId: number | null;
  movementType: InventoryMovementType;
  movementDate: string;
  quantity: number;
  unitCost: number;
  totalAmount: number;
  notes: string | null;
}

export interface EventInventoryUsageRequest {
  eventId: number;
  inventoryItemId: number;
  usageDate: string;
  actualGuestCount: number;
  consumptionQuantity: number;
  wasteQuantity: number;
  accountId?: number | null;
  paymentMethodId?: number | null;
  categoryId: number;
  notes?: string | null;
}

export interface EventInventoryUsage {
  id: number;
  eventId: number;
  inventoryItemId: number;
  itemName: string | null;
  category: string | null;
  unit: InventoryUnit | null;
  usageDate: string;
  actualGuestCount: number;
  consumptionQuantity: number;
  wasteQuantity: number;
  unitCost: number;
  totalConsumptionCost: number;
  totalWasteCost: number;
  consumptionPerPerson: number;
  wastePerPerson: number;
  financialTransactionId: number | null;
  notes: string | null;
}

export type InventoryReconciliationStatus = "PENDING" | "VERIFIED";

export interface EventInventoryReconciliation {
  id: number;
  eventId: number;
  inventoryItemId: number;
  itemName: string;
  stockUnit: InventoryUnit;
  inputUnit: InventoryUnit;
  plannedQuantity: number;
  actualConsumptionInput: number;
  manualWasteInput: number;
  actualConsumptionStock: number;
  totalWasteStock: number;
  automaticWasteMl: number;
  deductedQuantity: number;
  previouslyProcessedQuantity: number;
  unitCost: number;
  totalCost: number;
  actualGuestCount: number;
  usageDate: string;
  status: InventoryReconciliationStatus;
  finalized: boolean;
  inventoryMovementId: number | null;
  notes: string | null;
}

export interface EventInventoryReconciliationRequest {
  inputUnit: InventoryUnit;
  actualConsumption: number;
  manualWaste: number;
  actualGuestCount: number;
  usageDate: string;
  status: InventoryReconciliationStatus;
  notes?: string | null;
}
