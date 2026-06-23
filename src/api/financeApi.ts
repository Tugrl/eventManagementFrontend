import { api } from "./axios";
import type {
  DailyCashCloseRequest,
  FinanceDocumentFilters,
  FinanceDocumentRequest,
  FinanceDocumentSettlementRequest,
  FinancialAccountRequest,
  FinancialCategoryRequest,
  FinancialCategoryType,
  FinancialTransactionFilters,
  FinancialTransactionRequest,
  RevenueChannelRequest
} from "../types/finance";

export const financeApi = {
  accounts: () => api.get("/api/finance/accounts"),
  createAccount: (payload: FinancialAccountRequest) => api.post("/api/finance/accounts", payload),
  updateAccount: (id: number, payload: FinancialAccountRequest) => api.put(`/api/finance/accounts/${id}`, payload),
  deleteAccount: (id: number) => api.delete(`/api/finance/accounts/${id}`),
  paymentMethods: () => api.get("/api/finance/payment-methods"),
  categories: (type?: FinancialCategoryType) => api.get("/api/finance/categories", { params: type ? { type } : undefined }),
  createCategory: (payload: FinancialCategoryRequest) => api.post("/api/finance/categories", payload),
  updateCategory: (id: number, payload: FinancialCategoryRequest) => api.put(`/api/finance/categories/${id}`, payload),
  deleteCategory: (id: number) => api.delete(`/api/finance/categories/${id}`),
  revenueChannels: () => api.get("/api/finance/revenue-channels"),
  createRevenueChannel: (payload: RevenueChannelRequest) => api.post("/api/finance/revenue-channels", payload),
  updateRevenueChannel: (id: number, payload: RevenueChannelRequest) => api.put(`/api/finance/revenue-channels/${id}`, payload),
  deleteRevenueChannel: (id: number) => api.delete(`/api/finance/revenue-channels/${id}`),
  transactions: (startDate?: string, endDate?: string, filters: FinancialTransactionFilters = {}) =>
    api.get("/api/finance/transactions", { params: { startDate, endDate, ...filters } }),
  documents: (startDate?: string, endDate?: string, filters: FinanceDocumentFilters = {}) =>
    api.get("/api/finance/documents", { params: { startDate, endDate, ...filters } }),
  documentDetail: (id: number) => api.get(`/api/finance/documents/${id}`),
  createDocument: (payload: FinanceDocumentRequest) => api.post("/api/finance/documents", payload),
  updateDocument: (id: number, payload: FinanceDocumentRequest) => api.put(`/api/finance/documents/${id}`, payload),
  createSettlement: (id: number, payload: FinanceDocumentSettlementRequest) => api.post(`/api/finance/documents/${id}/settlements`, payload),
  voidDocument: (id: number, reason: string) => api.post(`/api/finance/documents/${id}/void`, { reason }),
  dashboardSummary: () => api.get("/api/finance/dashboard-summary"),
  createTransaction: (payload: FinancialTransactionRequest) => api.post("/api/finance/transactions", payload),
  voidTransaction: (id: number, reason: string) => api.post(`/api/finance/transactions/${id}/void`, { reason }),
  dailySummary: (date?: string) => api.get("/api/finance/daily-cash/summary", { params: date ? { date } : undefined }),
  closeDailyCash: (payload: DailyCashCloseRequest) => api.post("/api/finance/daily-cash/close", payload),
  reopenDailyCash: (id: number) => api.post(`/api/finance/daily-cash/reports/${id}/reopen`),
  cashReports: (startDate?: string, endDate?: string) => api.get("/api/finance/daily-cash/reports", { params: { startDate, endDate } }),
  eventProfit: (eventId: number) => api.get(`/api/finance/events/${eventId}/profit-summary`),
  overviewReport: (startDate?: string, endDate?: string) => api.get("/api/finance/reports/overview", { params: { startDate, endDate } }),
  categoryReport: (startDate?: string, endDate?: string) => api.get("/api/finance/reports/categories", { params: { startDate, endDate } }),
  revenueChannelReport: (startDate?: string, endDate?: string) => api.get("/api/finance/reports/revenue-channels", { params: { startDate, endDate } }),
  eventProfitReport: (startDate?: string, endDate?: string) => api.get("/api/finance/reports/events", { params: { startDate, endDate } })
};
