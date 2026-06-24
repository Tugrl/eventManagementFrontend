export type AccountType = "CASH" | "CARD" | "BANK" | "OTHER";
export type PaymentMethodType = "CASH" | "CARD" | "BANK" | "CURRENT_ACCOUNT" | "OTHER";
export type FinancialCategoryType = "INCOME" | "EXPENSE";
export type FinancialScope = "COMPANY" | "EVENT" | "BOTH";
export type OperationGroup =
  | "GENERAL_EXPENSE"
  | "FIXED_STAFF"
  | "EXTRA_STAFF"
  | "INVENTORY_CONSUMPTION"
  | "INVENTORY_WASTE"
  | "CURRENT_ACCOUNT"
  | "RESERVATION_DEPOSIT"
  | "RESERVATION_BALANCE"
  | "EVENT_REVENUE"
  | "EVENT_EXPENSE"
  | "OTHER";
export type OperationSource =
  | "MANUAL"
  | "FINANCE_DOCUMENT_SETTLEMENT"
  | "RESERVATION_PAYMENT"
  | "EVENT_REVENUE"
  | "COMPANY_EXPENSE"
  | "EVENT_CLOSING_COST"
  | "STAFF_PAYOUT"
  | "INVENTORY_USAGE"
  | "INVENTORY_WASTE"
  | "CONTACT_COLLECTION"
  | "CONTACT_PAYMENT"
  | "SYSTEM_ADJUSTMENT";
export type OperationContext = "COMPANY" | "EVENT" | "BUSINESS_DAY" | "CONTACT" | "RESERVATION";
export type RevenueChannelType = "DIRECT_SALE" | "TICKET_PLATFORM" | "PARKING" | "SERVICE_FEE" | "EXTRA_SALE" | "CURRENT_ACCOUNT" | "OTHER";
export type FinancialTransactionType = "INCOME" | "EXPENSE";
export type FinancialTransactionStatus = "ACTIVE" | "VOIDED";
export type FinanceDocumentType = "INCOME" | "EXPENSE";
export type FinanceDocumentStatus = "OPEN" | "PARTIALLY_SETTLED" | "SETTLED" | "VOIDED";

export interface FinancialAccount {
  id: number;
  name: string;
  accountType: AccountType;
  openingBalance: number;
  currentBalance: number;
  isDefault: boolean;
}

export interface FinancialAccountRequest {
  name: string;
  accountType: AccountType;
  openingBalance: number;
  isDefault?: boolean;
}

export interface PaymentMethod {
  id: number;
  name: string;
  methodType: PaymentMethodType;
  isDefault: boolean;
}

export interface FinancialCategory {
  id: number;
  parentId: number | null;
  name: string;
  categoryType: FinancialCategoryType;
  scope: FinancialScope;
  operationGroup: OperationGroup;
  description: string | null;
  isDefault: boolean;
}

export interface FinancialCategoryRequest {
  parentId?: number | null;
  name: string;
  categoryType: FinancialCategoryType;
  scope: FinancialScope;
  operationGroup: OperationGroup;
  description?: string | null;
}

export interface RevenueChannel {
  id: number;
  name: string;
  channelType: RevenueChannelType;
  sortOrder: number;
  isDefault: boolean;
}

export interface RevenueChannelRequest {
  name: string;
  channelType: RevenueChannelType;
  sortOrder?: number;
}

export interface FinancialTransaction {
  id: number;
  eventId: number | null;
  accountId: number;
  accountName: string | null;
  paymentMethodId: number | null;
  paymentMethodName: string | null;
  categoryId: number;
  categoryName: string | null;
  revenueChannelId: number | null;
  revenueChannelName: string | null;
  contactId: number | null;
  transactionType: FinancialTransactionType;
  transactionDate: string;
  amount: number;
  guestCount: number | null;
  description: string | null;
  operationSource: OperationSource;
  operationContext: OperationContext;
  referenceId: number | null;
  status: FinancialTransactionStatus;
  createdAt: string;
}

export interface FinancialTransactionRequest {
  eventId?: number | null;
  accountId?: number | null;
  paymentMethodId?: number | null;
  categoryId: number;
  revenueChannelId?: number | null;
  contactId?: number | null;
  transactionType: FinancialTransactionType;
  transactionDate: string;
  amount: number;
  guestCount?: number | null;
  description?: string | null;
  operationSource?: OperationSource | null;
  operationContext?: OperationContext | null;
  referenceId?: number | null;
}

export interface FinancialTransactionFilters {
  transactionType?: FinancialTransactionType;
  accountId?: number;
  categoryId?: number;
  eventId?: number;
  contactId?: number;
  operationSource?: OperationSource;
  status?: FinancialTransactionStatus;
}

export interface FinanceDocumentSettlement {
  id: number;
  documentId: number;
  financialTransactionId: number | null;
  financialTransactionStatus: FinancialTransactionStatus;
  settlementDate: string;
  amount: number;
  accountId: number;
  paymentMethodId: number | null;
  notes: string | null;
  createdAt: string;
}

export interface FinanceDocument {
  id: number;
  documentType: FinanceDocumentType;
  documentScope: FinancialScope;
  categoryId: number;
  contactId: number | null;
  eventId: number | null;
  issueDate: string;
  dueDate: string | null;
  totalAmount: number;
  settledAmount: number;
  remainingAmount: number;
  description: string | null;
  status: FinanceDocumentStatus;
  operationGroup: OperationGroup;
  operationContext: OperationContext;
  lastSettlementDate: string | null;
  createdAt: string;
  settlements: FinanceDocumentSettlement[];
}

export interface FinanceDocumentRequest {
  documentType: FinanceDocumentType;
  categoryId: number;
  contactId?: number | null;
  eventId?: number | null;
  issueDate: string;
  dueDate?: string | null;
  amount: number;
  description?: string | null;
}

export interface FinanceDocumentSettlementRequest {
  settlementDate: string;
  amount: number;
  accountId: number;
  paymentMethodId?: number | null;
  notes?: string | null;
}

export interface FinanceDocumentFilters {
  documentType?: FinanceDocumentType;
  status?: FinanceDocumentStatus;
  categoryId?: number;
  contactId?: number;
}

export interface FinanceDashboardSummary {
  paidIncome: number;
  paidExpense: number;
  openReceivables: number;
  openPayables: number;
  cashBalance: number;
  bankBalance: number;
  cardBalance: number;
}

export interface DailyCashSummary {
  reportDate: string;
  totalIncome: number;
  totalExpense: number;
  cashIncome: number;
  cardIncome: number;
  bankIncome: number;
  currentAccountIncome: number;
  cashExpense: number;
  netTotal: number;
  closed: boolean;
}

export interface DailyCashCloseRequest {
  reportDate: string;
  openingCash: number;
  managementCashIn?: number;
  actualCash: number;
  managementCashOut?: number;
  notes?: string | null;
}

export interface DailyCashReport {
  id: number;
  reportDate: string;
  openingCash: number;
  managementCashIn: number;
  cashIncome: number;
  cardIncome: number;
  bankIncome: number;
  currentAccountIncome: number;
  cashExpense: number;
  totalIncome: number;
  totalExpense: number;
  expectedCash: number;
  actualCash: number;
  cashDifference: number;
  managementCashOut: number;
  notes: string | null;
  status: "CLOSED" | "REOPENED";
}

export interface EventProfitSummary {
  eventId: number;
  totalIncome: number;
  totalExpense: number;
  netProfit: number;
}

export interface FinanceOverviewReport {
  startDate: string;
  endDate: string;
  totalIncome: number;
  totalExpense: number;
  netTotal: number;
  cashDifference: number;
}

export interface CategoryReportRow {
  categoryId: number;
  categoryName: string;
  income: number;
  expense: number;
  netTotal: number;
}

export interface RevenueChannelReportRow {
  revenueChannelId: number;
  revenueChannelName: string;
  amount: number;
  guestCount: number;
}

export interface EventProfitReportRow {
  eventId: number;
  eventTitle: string;
  eventDate: string;
  eventStartTime?: string | null;
  eventEndTime?: string | null;
  venueName?: string | null;
  expectedGuestCount?: number | null;
  reservationCount?: number | null;
  pendingDepositCount?: number | null;
  pendingDepositAmount?: number | null;
  actualGuestCount?: number | null;
  coverCount?: number | null;
  eventStatus?: string | null;
  closingStatus?: string | null;
  totalIncome: number;
  totalExpense: number;
  netProfit: number;
}
