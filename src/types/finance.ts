export type AccountType = "CASH" | "CARD" | "BANK" | "OTHER";
export type PaymentMethodType = "CASH" | "CARD" | "BANK" | "CURRENT_ACCOUNT" | "OTHER";
export type FinancialCategoryType = "INCOME" | "EXPENSE";
export type FinancialScope = "COMPANY" | "EVENT" | "BOTH";
export type RevenueChannelType = "DIRECT_SALE" | "TICKET_PLATFORM" | "PARKING" | "SERVICE_FEE" | "EXTRA_SALE" | "CURRENT_ACCOUNT" | "OTHER";
export type FinancialTransactionType = "INCOME" | "EXPENSE";
export type FinancialTransactionStatus = "ACTIVE" | "VOIDED";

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
  description: string | null;
  isDefault: boolean;
}

export interface FinancialCategoryRequest {
  parentId?: number | null;
  name: string;
  categoryType: FinancialCategoryType;
  scope: FinancialScope;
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
  totalIncome: number;
  totalExpense: number;
  netProfit: number;
}
