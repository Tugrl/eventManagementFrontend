import { useEffect, useMemo, useState, type FormEvent, type ReactNode } from "react";
import { contactApi } from "../api/contactApi";
import { eventApi } from "../api/eventApi";
import { financeApi } from "../api/financeApi";
import type { ApiResponse } from "../types/api";
import { resolveApiError } from "../types/api";
import type { Contact } from "../types/contact";
import type { EventItem } from "../types/event";
import type {
  FinanceDashboardSummary,
  FinanceDocument,
  FinanceDocumentFilters,
  FinanceDocumentRequest,
  FinanceDocumentSettlementRequest,
  FinanceDocumentStatus,
  FinanceDocumentType,
  FinancialAccount,
  FinancialCategory,
  FinancialTransaction,
  FinancialTransactionFilters,
  FinancialTransactionStatus,
  FinancialTransactionType,
  OperationSource,
  PaymentMethod,
  RevenueChannel,
} from "../types/finance";
import { formatMoney, pillClass } from "../utils";

const isoDate = (date: Date) => date.toISOString().slice(0, 10);
const today = () => isoDate(new Date());
const monthStart = () => {
  const date = new Date();
  date.setDate(1);
  return isoDate(date);
};

type FinanceTab = "transactions" | "receivables" | "payables" | "voided";

type DocumentFormState = FinanceDocumentRequest & {
  settleNow: boolean;
  settlementDate: string;
  settlementAccountId: number | null;
  settlementPaymentMethodId: number | null;
  settlementNotes: string;
};

const initialDocumentForm: DocumentFormState = {
  documentType: "EXPENSE",
  issueDate: today(),
  dueDate: null,
  amount: 0,
  categoryId: 0,
  contactId: null,
  eventId: null,
  description: "",
  settleNow: false,
  settlementDate: today(),
  settlementAccountId: null,
  settlementPaymentMethodId: null,
  settlementNotes: "",
};

const initialSettlementForm: FinanceDocumentSettlementRequest = {
  settlementDate: today(),
  amount: 0,
  accountId: 0,
  paymentMethodId: null,
  notes: "",
};

const financeTabs: Array<{ value: FinanceTab; label: string; description: string }> = [
  {
    value: "transactions",
    label: "Kasa/Banka Hareketleri",
    description: "Hesaba yansıyan gelir ve giderler",
  },
  {
    value: "receivables",
    label: "Açık Alacaklar",
    description: "Tahsil edilecek gelir belgeleri",
  },
  {
    value: "payables",
    label: "Açık Borçlar",
    description: "Ödenecek gider belgeleri",
  },
  {
    value: "voided",
    label: "İptal Edilenler",
    description: "İptal edilmiş kayıtlar",
  },
];

export function FinanceTransactionsPage() {
  const [activeTab, setActiveTab] = useState<FinanceTab>("transactions");
  const [editingDocumentId, setEditingDocumentId] = useState<number | null>(null);
  const [selectedDocumentId, setSelectedDocumentId] = useState<number | null>(null);
  const [startDate, setStartDate] = useState(monthStart());
  const [endDate, setEndDate] = useState(today());
  const [documentFilters, setDocumentFilters] = useState<FinanceDocumentFilters>({});
  const [transactionFilters, setTransactionFilters] = useState<FinancialTransactionFilters>({ status: "ACTIVE" });
  const [documents, setDocuments] = useState<FinanceDocument[]>([]);
  const [transactions, setTransactions] = useState<FinancialTransaction[]>([]);
  const [accounts, setAccounts] = useState<FinancialAccount[]>([]);
  const [categories, setCategories] = useState<FinancialCategory[]>([]);
  const [methods, setMethods] = useState<PaymentMethod[]>([]);
  const [channels, setChannels] = useState<RevenueChannel[]>([]);
  const [events, setEvents] = useState<EventItem[]>([]);
  const [contacts, setContacts] = useState<Contact[]>([]);
  const [dashboardSummary, setDashboardSummary] = useState<FinanceDashboardSummary | null>(null);
  const [documentForm, setDocumentForm] = useState<DocumentFormState>(initialDocumentForm);
  const [settlementForm, setSettlementForm] = useState<FinanceDocumentSettlementRequest>(initialSettlementForm);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const totalBalance = accounts.reduce((sum, row) => sum + Number(row.currentBalance || 0), 0);
  const periodIncome = transactions
    .filter((row) => row.status === "ACTIVE" && row.transactionType === "INCOME")
    .reduce((sum, row) => sum + Number(row.amount || 0), 0);
  const periodExpense = transactions
    .filter((row) => row.status === "ACTIVE" && row.transactionType === "EXPENSE")
    .reduce((sum, row) => sum + Number(row.amount || 0), 0);

  const companyCategories = useMemo(() => categories.filter((row) => row.scope !== "EVENT"), [categories]);
  const documentCategories = useMemo(
    () => companyCategories.filter((row) => row.categoryType === documentForm.documentType),
    [companyCategories, documentForm.documentType]
  );
  const openReceivableDocuments = useMemo(
    () =>
      documents.filter(
        (row) => row.documentType === "INCOME" && (row.status === "OPEN" || row.status === "PARTIALLY_SETTLED")
      ),
    [documents]
  );
  const openPayableDocuments = useMemo(
    () =>
      documents.filter(
        (row) => row.documentType === "EXPENSE" && (row.status === "OPEN" || row.status === "PARTIALLY_SETTLED")
      ),
    [documents]
  );
  const voidedDocuments = useMemo(() => documents.filter((row) => row.status === "VOIDED"), [documents]);
  const voidedTransactions = useMemo(() => transactions.filter((row) => row.status === "VOIDED"), [transactions]);

  const selectedDocument = useMemo(
    () => documents.find((row) => row.id === selectedDocumentId) ?? null,
    [documents, selectedDocumentId]
  );
  const eventMap = useMemo(() => new Map(events.map((row) => [row.id, row.title])), [events]);
  const contactMap = useMemo(() => new Map(contacts.map((row) => [row.id, row.name])), [contacts]);
  const categoryMap = useMemo(() => new Map(categories.map((row) => [row.id, row.name])), [categories]);

  const loadTransactions = async (nextFilters = transactionFilters, nextStart = startDate, nextEnd = endDate) => {
    const response = await financeApi.transactions(nextStart, nextEnd, nextFilters);
    setTransactions((response.data as ApiResponse<FinancialTransaction[]>).data);
  };

  const loadDocuments = async (nextFilters = documentFilters, nextStart = startDate, nextEnd = endDate) => {
    const response = await financeApi.documents(nextStart, nextEnd, nextFilters);
    setDocuments((response.data as ApiResponse<FinanceDocument[]>).data);
  };

  const loadAll = async () => {
    const [accountRes, categoryRes, methodRes, channelRes, eventRes, contactRes, dashboardRes] = await Promise.all([
      financeApi.accounts(),
      financeApi.categories(),
      financeApi.paymentMethods(),
      financeApi.revenueChannels(),
      eventApi.list(),
      contactApi.list(),
      financeApi.dashboardSummary(),
    ]);

    const accountRows = (accountRes.data as ApiResponse<FinancialAccount[]>).data;
    const categoryRows = (categoryRes.data as ApiResponse<FinancialCategory[]>).data;
    const methodRows = (methodRes.data as ApiResponse<PaymentMethod[]>).data;
    const channelRows = (channelRes.data as ApiResponse<RevenueChannel[]>).data;
    const eventRows = (eventRes.data as ApiResponse<EventItem[]>).data;
    const contactRows = (contactRes.data as ApiResponse<Contact[]>).data;
    const summary = (dashboardRes.data as ApiResponse<FinanceDashboardSummary>).data;

    setAccounts(accountRows);
    setCategories(categoryRows);
    setMethods(methodRows);
    setChannels(channelRows);
    setEvents(eventRows);
    setContacts(contactRows);
    setDashboardSummary(summary);

    setDocumentForm((prev) => ({
      ...prev,
      categoryId:
        prev.categoryId || categoryRows.find((row) => row.scope !== "EVENT" && row.categoryType === prev.documentType)?.id || 0,
      settlementAccountId: prev.settlementAccountId ?? accountRows[0]?.id ?? null,
      settlementPaymentMethodId: prev.settlementPaymentMethodId ?? methodRows[0]?.id ?? null,
    }));
    setSettlementForm((prev) => ({
      ...prev,
      accountId: prev.accountId || accountRows[0]?.id || 0,
      paymentMethodId: prev.paymentMethodId ?? methodRows[0]?.id ?? null,
    }));

    await Promise.all([loadDocuments(), loadTransactions()]);
  };

  useEffect(() => {
    loadAll().catch((err) => setError(resolveApiError(err)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (documentCategories.length === 0) return;
    if (!documentCategories.some((row) => row.id === documentForm.categoryId)) {
      setDocumentForm((prev) => ({ ...prev, categoryId: documentCategories[0].id }));
    }
  }, [documentCategories, documentForm.categoryId]);

  useEffect(() => {
    if (!selectedDocument) return;
    setSettlementForm((prev) => ({
      ...prev,
      settlementDate: prev.settlementDate || today(),
      amount: Number(selectedDocument.remainingAmount || 0),
      accountId: prev.accountId || accounts[0]?.id || 0,
      paymentMethodId: prev.paymentMethodId ?? methods[0]?.id ?? null,
      notes: prev.notes || "",
    }));
  }, [selectedDocument, accounts, methods]);

  const refreshFinancialState = async () => {
    await Promise.all([
      loadDocuments(),
      loadTransactions(),
      financeApi.accounts().then((res) => setAccounts((res.data as ApiResponse<FinancialAccount[]>).data)),
      financeApi.dashboardSummary().then((res) => setDashboardSummary((res.data as ApiResponse<FinanceDashboardSummary>).data)),
    ]);
  };

  const resetDocumentForm = () => {
    setEditingDocumentId(null);
    setDocumentForm({
      ...initialDocumentForm,
      issueDate: today(),
      categoryId:
        companyCategories.find((row) => row.categoryType === "EXPENSE")?.id ?? companyCategories[0]?.id ?? 0,
      settlementDate: today(),
      settlementAccountId: accounts[0]?.id ?? null,
      settlementPaymentMethodId: methods[0]?.id ?? null,
    });
  };

  const submitDocument = async (event: FormEvent) => {
    event.preventDefault();
    setLoading(true);
    setError("");

    try {
      const payload: FinanceDocumentRequest = {
        documentType: documentForm.documentType,
        categoryId: Number(documentForm.categoryId),
        contactId: documentForm.contactId || null,
        eventId: null,
        issueDate: documentForm.issueDate,
        dueDate: documentForm.dueDate || null,
        amount: Number(documentForm.amount),
        description: documentForm.description || null,
      };

      const response = editingDocumentId
        ? await financeApi.updateDocument(editingDocumentId, payload)
        : await financeApi.createDocument(payload);
      const saved = (response.data as ApiResponse<FinanceDocument>).data;

      if (documentForm.settleNow) {
        await financeApi.createSettlement(saved.id, {
          settlementDate: documentForm.settlementDate,
          amount: Number(documentForm.amount),
          accountId: Number(documentForm.settlementAccountId),
          paymentMethodId: documentForm.settlementPaymentMethodId || null,
          notes: documentForm.settlementNotes || null,
        });
      }

      resetDocumentForm();
      await refreshFinancialState();
      setSelectedDocumentId(saved.id);
      setActiveTab(saved.documentType === "INCOME" ? "receivables" : "payables");
    } catch (err) {
      setError(resolveApiError(err));
    } finally {
      setLoading(false);
    }
  };

  const startEditDocument = (document: FinanceDocument) => {
    setEditingDocumentId(document.id);
    setActiveTab(document.documentType === "INCOME" ? "receivables" : "payables");
    setDocumentForm({
      documentType: document.documentType,
      categoryId: document.categoryId,
      contactId: document.contactId,
      eventId: null,
      issueDate: document.issueDate,
      dueDate: document.dueDate,
      amount: Number(document.totalAmount),
      description: document.description ?? "",
      settleNow: false,
      settlementDate: today(),
      settlementAccountId: accounts[0]?.id ?? null,
      settlementPaymentMethodId: methods[0]?.id ?? null,
      settlementNotes: "",
    });
  };

  const saveSettlement = async (event: FormEvent) => {
    event.preventDefault();
    if (!selectedDocument) return;

    setLoading(true);
    setError("");

    try {
      await financeApi.createSettlement(selectedDocument.id, {
        settlementDate: settlementForm.settlementDate,
        amount: Number(settlementForm.amount),
        accountId: Number(settlementForm.accountId),
        paymentMethodId: settlementForm.paymentMethodId || null,
        notes: settlementForm.notes || null,
      });
      setSettlementForm({
        settlementDate: today(),
        amount: 0,
        accountId: accounts[0]?.id ?? 0,
        paymentMethodId: methods[0]?.id ?? null,
        notes: "",
      });
      await refreshFinancialState();
    } catch (err) {
      setError(resolveApiError(err));
    } finally {
      setLoading(false);
    }
  };

  const voidDocument = async (document: FinanceDocument) => {
    const reason = window.prompt(`${document.id} numaralı belge için iptal nedeni`);
    if (!reason) return;

    setError("");

    try {
      await financeApi.voidDocument(document.id, reason);
      if (selectedDocumentId === document.id) {
        setSelectedDocumentId(null);
      }
      await refreshFinancialState();
    } catch (err) {
      setError(resolveApiError(err));
    }
  };



  const applyDocumentFilters = async (event: FormEvent) => {
    event.preventDefault();
    setLoading(true);
    setError("");

    try {
      await loadDocuments();
    } catch (err) {
      setError(resolveApiError(err));
    } finally {
      setLoading(false);
    }
  };

  const applyTransactionFilters = async (event: FormEvent) => {
    event.preventDefault();
    setLoading(true);
    setError("");

    try {
      await loadTransactions();
    } catch (err) {
      setError(resolveApiError(err));
    } finally {
      setLoading(false);
    }
  };

  const voidTransaction = async (row: FinancialTransaction) => {
    const reason = window.prompt(`${row.description || row.categoryName || "Hareket"} için iptal nedeni`);
    if (!reason) return;

    setError("");

    try {
      await financeApi.voidTransaction(row.id, reason);
      await refreshFinancialState();
    } catch (err) {
      setError(resolveApiError(err));
    }
  };

  const openQuickDocumentForm = (documentType: FinanceDocumentType) => {
    setActiveTab(documentType === "INCOME" ? "receivables" : "payables");
    setEditingDocumentId(null);
    setDocumentForm((prev) => ({
      ...prev,
      documentType,
      categoryId:
        companyCategories.find((row) => row.categoryType === documentType)?.id ?? companyCategories[0]?.id ?? 0,
      issueDate: today(),
      amount: 0,
      description: "",
      settleNow: false,
    }));
  };



  const activeDocuments =
    activeTab === "receivables" ? openReceivableDocuments : activeTab === "payables" ? openPayableDocuments : voidedDocuments;

  return (
    <div className="page-stack">
      <section className="rounded-[2rem] border border-stone-200 bg-white p-6 shadow-sm">
        <div className="flex flex-col gap-5 xl:flex-row xl:items-start xl:justify-between">
          <div>
            <div className="eyebrow">Kasa & Banka</div>
            <h2 className="page-title">Finans hareketleri</h2>
            <p className="page-subtitle max-w-3xl">
              Gelir ve giderleri önce belge olarak oluşturun; tahsilat veya ödeme yapıldığında kasa/banka hareketi otomatik oluşur.
            </p>
          </div>

          <div className="grid w-full gap-2 sm:grid-cols-2 xl:w-auto xl:grid-cols-4">
            <button type="button" className="btn-success" onClick={() => openQuickDocumentForm("INCOME")}>
              Gelir oluştur
            </button>
            <button
              type="button"
              className="rounded-2xl bg-red-600 px-4 py-3 text-sm font-black text-white shadow-sm"
              onClick={() => openQuickDocumentForm("EXPENSE")}
            >
              Gider oluştur
            </button>
            <button type="button" className="btn-secondary" onClick={() => openQuickDocumentForm("INCOME")}>
              Alacak oluştur
            </button>
            <button type="button" className="btn-secondary" onClick={() => openQuickDocumentForm("EXPENSE")}>
              Borç oluştur
            </button>
          </div>
        </div>

        <div className="mt-6 grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
          <Metric title="Toplam hesap bakiyesi" value={formatMoney(totalBalance)} />
          <Metric title="Açık alacak" value={formatMoney(Number(dashboardSummary?.openReceivables || 0))} tone="income" />
          <Metric title="Açık borç" value={formatMoney(Number(dashboardSummary?.openPayables || 0))} tone="expense" />
          <Metric title="Dönem net hareket" value={formatMoney(periodIncome - periodExpense)} />
        </div>
      </section>

      {error && <p className="error-box">{error}</p>}

      <section className="section-card">
        <div className="mb-5 flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
          <div>
            <h3 className="text-xl font-black">Finans takibi</h3>
            <p className="text-sm font-semibold text-slate-500">
              Günlük kullanıcı için hareketler, açık alacaklar ve açık borçlar ayrı bölümlerde gösterilir.
            </p>
          </div>
          <button className="btn-secondary" type="button" onClick={() => void refreshFinancialState()} disabled={loading}>
            Yenile
          </button>
        </div>

        <div className="mb-5 grid grid-cols-1 gap-2 md:grid-cols-2 xl:grid-cols-4">
          {financeTabs.map((tab) => (
            <button
              key={tab.value}
              type="button"
              onClick={() => setActiveTab(tab.value)}
              className={
                activeTab === tab.value
                  ? "rounded-3xl bg-slate-950 p-4 text-left text-white shadow-sm"
                  : "rounded-3xl border border-stone-200 bg-white p-4 text-left text-slate-700 transition hover:bg-stone-50"
              }
            >
              <div className="text-sm font-black">{tab.label}</div>
              <div className={activeTab === tab.value ? "mt-1 text-xs font-semibold text-slate-300" : "mt-1 text-xs font-semibold text-slate-500"}>
                {tab.description}
              </div>
            </button>
          ))}
        </div>

        {activeTab === "transactions" ? (
          <section className="rounded-3xl border border-stone-200 bg-white p-5">
            <div className="mb-4 flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
              <div>
                <h4 className="text-lg font-black">Kasa/Banka hareketleri</h4>
                <p className="text-sm font-semibold text-slate-500">
                  Bu liste yalnızca belge tahsilatı/ödemesi, rezervasyon kaporası ve sistem tarafından oluşan gerçek para hareketlerini gösterir.
                  Manuel gelir/gider kaydı bu ekrandan oluşturulmaz. Yeni kayıtlar önce belge olarak açılır, tahsilat veya ödeme yapıldığında hareket oluşur.
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <button type="button" className="btn-success" onClick={() => openQuickDocumentForm("INCOME")}>
                  Gelir oluştur
                </button>
                <button
                  type="button"
                  className="rounded-2xl bg-red-600 px-4 py-3 text-sm font-black text-white shadow-sm"
                  onClick={() => openQuickDocumentForm("EXPENSE")}
                >
                  Gider oluştur
                </button>
              </div>
            </div>

            <TransactionFilters
              startDate={startDate}
              endDate={endDate}
              setStartDate={setStartDate}
              setEndDate={setEndDate}
              transactionFilters={transactionFilters}
              setTransactionFilters={setTransactionFilters}
              accounts={accounts}
              categories={categories}
              events={events}
              loading={loading}
              onSubmit={applyTransactionFilters}
            />

            <TransactionTable
              transactions={transactions.filter((row) => row.status !== "VOIDED")}
              eventMap={eventMap}
              contactMap={contactMap}
              onVoid={voidTransaction}
            />
          </section>
        ) : (
          <div className="grid grid-cols-1 gap-4 xl:grid-cols-[420px_1fr]">
            <DocumentFormPanel
              documentForm={documentForm}
              setDocumentForm={setDocumentForm}
              editingDocumentId={editingDocumentId}
              resetDocumentForm={resetDocumentForm}
              documentCategories={documentCategories}
              companyCategories={companyCategories}
              contacts={contacts}
              accounts={accounts}
              methods={methods}
              loading={loading}
              onSubmit={submitDocument}
            />

            <section className="min-w-0 space-y-4">
              <div className="rounded-3xl border border-stone-200 bg-white p-5">
                <div className="mb-4 flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
                  <div>
                    <h4 className="text-lg font-black">{documentListTitle(activeTab)}</h4>
                    <p className="text-sm font-semibold text-slate-500">{documentListDescription(activeTab)}</p>
                  </div>
                  <button className="btn-secondary" onClick={() => void loadDocuments()} disabled={loading}>
                    Yenile
                  </button>
                </div>

                <DocumentFilters
                  startDate={startDate}
                  endDate={endDate}
                  setStartDate={setStartDate}
                  setEndDate={setEndDate}
                  documentFilters={documentFilters}
                  setDocumentFilters={setDocumentFilters}
                  activeTab={activeTab}
                  companyCategories={companyCategories}
                  contacts={contacts}
                  loading={loading}
                  onSubmit={applyDocumentFilters}
                />

                <DocumentList
                  documents={activeDocuments}
                  selectedDocumentId={selectedDocumentId}
                  setSelectedDocumentId={setSelectedDocumentId}
                  categoryMap={categoryMap}
                  contactMap={contactMap}
                  startEditDocument={startEditDocument}
                  voidDocument={voidDocument}
                />
              </div>

              {selectedDocument && selectedDocument.status !== "VOIDED" && selectedDocument.remainingAmount > 0 ? (
                <SettlementPanel
                  selectedDocument={selectedDocument}
                  settlementForm={settlementForm}
                  setSettlementForm={setSettlementForm}
                  accounts={accounts}
                  methods={methods}
                  loading={loading}
                  onSubmit={saveSettlement}
                />
              ) : null}
            </section>
          </div>
        )}

        {activeTab === "voided" ? (
          <section className="mt-4 rounded-3xl border border-slate-200 bg-slate-50 p-5">
            <h4 className="text-lg font-black text-slate-950">İptal edilen finans hareketleri</h4>
            <p className="mb-4 text-sm font-semibold text-slate-500">Bu bölüm yalnızca kontrol amaçlıdır.</p>
            <TransactionTable
              transactions={voidedTransactions}
              eventMap={eventMap}
              contactMap={contactMap}
              onVoid={voidTransaction}
              readonly
            />
          </section>
        ) : null}
      </section>
    </div>
  );
}

function DocumentFormPanel({
  documentForm,
  setDocumentForm,
  editingDocumentId,
  resetDocumentForm,
  documentCategories,
  companyCategories,
  contacts,
  accounts,
  methods,
  loading,
  onSubmit,
}: {
  documentForm: DocumentFormState;
  setDocumentForm: (form: DocumentFormState) => void;
  editingDocumentId: number | null;
  resetDocumentForm: () => void;
  documentCategories: FinancialCategory[];
  companyCategories: FinancialCategory[];
  contacts: Contact[];
  accounts: FinancialAccount[];
  methods: PaymentMethod[];
  loading: boolean;
  onSubmit: (event: FormEvent) => void;
}) {
  return (
    <section className="rounded-3xl border border-stone-200 bg-white p-5">
      <div className="mb-4 flex items-center justify-between gap-3">
        <div>
          <h4 className="text-lg font-black">{editingDocumentId ? "Belgeyi düzenle" : "Yeni belge oluştur"}</h4>
          <p className="text-sm font-semibold text-slate-500">Para hareketi olmadan önce oluşan alacak ve borçları kaydedin.</p>
        </div>
        {editingDocumentId ? (
          <button className="btn-secondary" type="button" onClick={resetDocumentForm}>
            İptal
          </button>
        ) : null}
      </div>

      <div className="mb-4 grid grid-cols-2 gap-2 rounded-2xl bg-stone-100 p-1">
        <button
          type="button"
          className={documentForm.documentType === "INCOME" ? "btn-success" : "btn-secondary"}
          onClick={() =>
            setDocumentForm({
              ...documentForm,
              documentType: "INCOME",
              categoryId: companyCategories.find((row) => row.categoryType === "INCOME")?.id ?? 0,
            })
          }
        >
          Alacak
        </button>
        <button
          type="button"
          className={documentForm.documentType === "EXPENSE" ? "rounded-2xl bg-red-600 px-4 py-3 text-sm font-black text-white" : "btn-secondary"}
          onClick={() =>
            setDocumentForm({
              ...documentForm,
              documentType: "EXPENSE",
              categoryId: companyCategories.find((row) => row.categoryType === "EXPENSE")?.id ?? 0,
            })
          }
        >
          Borç
        </button>
      </div>

      <form onSubmit={onSubmit} className="space-y-3">
        <Field label="Belge tarihi">
          <input
            className="input-field"
            type="date"
            value={documentForm.issueDate}
            onChange={(e) => setDocumentForm({ ...documentForm, issueDate: e.target.value })}
            required
          />
        </Field>
        <Field label="Vade tarihi">
          <input
            className="input-field"
            type="date"
            value={documentForm.dueDate ?? ""}
            onChange={(e) => setDocumentForm({ ...documentForm, dueDate: e.target.value || null })}
          />
        </Field>
        <Field label="Kategori">
          <select
            className="input-field"
            value={documentForm.categoryId}
            onChange={(e) => setDocumentForm({ ...documentForm, categoryId: Number(e.target.value) })}
          >
            {documentCategories.map((row) => (
              <option key={row.id} value={row.id}>
                {row.name}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Cari">
          <select
            className="input-field"
            value={documentForm.contactId ?? ""}
            onChange={(e) => setDocumentForm({ ...documentForm, contactId: Number(e.target.value) || null })}
          >
            <option value="">Cari yok</option>
            {contacts.map((row) => (
              <option key={row.id} value={row.id}>
                {row.name}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Tutar">
          <input
            className="input-field"
            type="number"
            min="0.01"
            step="0.01"
            value={documentForm.amount}
            onChange={(e) => setDocumentForm({ ...documentForm, amount: Number(e.target.value) })}
            required
          />
        </Field>
        <Field label="Açıklama">
          <input
            className="input-field"
            value={documentForm.description ?? ""}
            onChange={(e) => setDocumentForm({ ...documentForm, description: e.target.value })}
          />
        </Field>
        <label className="flex items-center gap-3 rounded-2xl border border-stone-200 bg-stone-50 px-4 py-3 text-sm font-bold text-slate-700">
          <input
            type="checkbox"
            checked={documentForm.settleNow}
            onChange={(e) => setDocumentForm({ ...documentForm, settleNow: e.target.checked })}
          />
          Kayıt anında hemen {documentForm.documentType === "INCOME" ? "tahsil edildi" : "ödendi"} olarak işle
        </label>
        {documentForm.settleNow ? (
          <div className="grid grid-cols-1 gap-3 rounded-3xl border border-emerald-200 bg-emerald-50/70 p-4">
            <Field label="Tahsilat / ödeme tarihi">
              <input
                className="input-field"
                type="date"
                value={documentForm.settlementDate}
                onChange={(e) => setDocumentForm({ ...documentForm, settlementDate: e.target.value })}
                required
              />
            </Field>
            <Field label="Hesap">
              <select
                className="input-field"
                value={documentForm.settlementAccountId ?? ""}
                onChange={(e) => setDocumentForm({ ...documentForm, settlementAccountId: Number(e.target.value) || null })}
              >
                {accounts.map((row) => (
                  <option key={row.id} value={row.id}>
                    {row.name}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Ödeme yöntemi">
              <select
                className="input-field"
                value={documentForm.settlementPaymentMethodId ?? ""}
                onChange={(e) => setDocumentForm({ ...documentForm, settlementPaymentMethodId: Number(e.target.value) || null })}
              >
                {methods.map((row) => (
                  <option key={row.id} value={row.id}>
                    {row.name}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Not">
              <input
                className="input-field"
                value={documentForm.settlementNotes}
                onChange={(e) => setDocumentForm({ ...documentForm, settlementNotes: e.target.value })}
              />
            </Field>
          </div>
        ) : null}
        <button className="btn-primary w-full" disabled={loading || !documentForm.categoryId}>
          {loading ? "Kaydediliyor..." : editingDocumentId ? "Belgeyi güncelle" : "Belgeyi kaydet"}
        </button>
      </form>
    </section>
  );
}

function DocumentFilters({
  startDate,
  endDate,
  setStartDate,
  setEndDate,
  documentFilters,
  setDocumentFilters,
  activeTab,
  companyCategories,
  contacts,
  loading,
  onSubmit,
}: {
  startDate: string;
  endDate: string;
  setStartDate: (value: string) => void;
  setEndDate: (value: string) => void;
  documentFilters: FinanceDocumentFilters;
  setDocumentFilters: (filters: FinanceDocumentFilters) => void;
  activeTab: FinanceTab;
  companyCategories: FinancialCategory[];
  contacts: Contact[];
  loading: boolean;
  onSubmit: (event: FormEvent) => void;
}) {
  return (
    <form onSubmit={onSubmit} className="mb-5 grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-4">
      <Field label="Başlangıç">
        <input className="input-field" type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} />
      </Field>
      <Field label="Bitiş">
        <input className="input-field" type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} />
      </Field>
      <FilterSelect
        label="Tip"
        value={documentFilters.documentType ?? documentTypeForTab(activeTab) ?? ""}
        onChange={(value) => setDocumentFilters({ ...documentFilters, documentType: value ? (value as FinanceDocumentType) : undefined })}
        options={[
          { value: "INCOME", label: "Alacak" },
          { value: "EXPENSE", label: "Borç" },
        ]}
      />
      <FilterSelect
        label="Durum"
        value={documentFilters.status ?? statusForTab(activeTab) ?? ""}
        onChange={(value) => setDocumentFilters({ ...documentFilters, status: value ? (value as FinanceDocumentStatus) : undefined })}
        options={[
          { value: "OPEN", label: "Açık" },
          { value: "PARTIALLY_SETTLED", label: "Kısmi kapandı" },
          { value: "SETTLED", label: "Kapandı" },
          { value: "VOIDED", label: "İptal" },
        ]}
      />
      <FilterSelect
        label="Kategori"
        value={documentFilters.categoryId ?? ""}
        onChange={(value) => setDocumentFilters({ ...documentFilters, categoryId: value ? Number(value) : undefined })}
        options={companyCategories.map((row) => ({ value: row.id, label: row.name }))}
      />
      <FilterSelect
        label="Cari"
        value={documentFilters.contactId ?? ""}
        onChange={(value) => setDocumentFilters({ ...documentFilters, contactId: value ? Number(value) : undefined })}
        options={contacts.map((row) => ({ value: row.id, label: row.name }))}
      />
      <button className="btn-secondary md:col-span-2 xl:col-span-4" disabled={loading}>
        Filtreleri uygula
      </button>
    </form>
  );
}

function TransactionFilters({
  startDate,
  endDate,
  setStartDate,
  setEndDate,
  transactionFilters,
  setTransactionFilters,
  accounts,
  categories,
  events,
  loading,
  onSubmit,
}: {
  startDate: string;
  endDate: string;
  setStartDate: (value: string) => void;
  setEndDate: (value: string) => void;
  transactionFilters: FinancialTransactionFilters;
  setTransactionFilters: (filters: FinancialTransactionFilters) => void;
  accounts: FinancialAccount[];
  categories: FinancialCategory[];
  events: EventItem[];
  loading: boolean;
  onSubmit: (event: FormEvent) => void;
}) {
  return (
    <form onSubmit={onSubmit} className="mb-5 grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-4">
      <Field label="Başlangıç">
        <input className="input-field" type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} />
      </Field>
      <Field label="Bitiş">
        <input className="input-field" type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} />
      </Field>
      <FilterSelect
        label="Tip"
        value={transactionFilters.transactionType ?? ""}
        onChange={(value) => setTransactionFilters({ ...transactionFilters, transactionType: value ? (value as FinancialTransactionType) : undefined })}
        options={[
          { value: "INCOME", label: "Gelir" },
          { value: "EXPENSE", label: "Gider" },
        ]}
      />
      <FilterSelect
        label="Durum"
        value={transactionFilters.status ?? "ACTIVE"}
        onChange={(value) => setTransactionFilters({ ...transactionFilters, status: value as FinancialTransactionStatus })}
        options={[
          { value: "ACTIVE", label: "Aktif" },
          { value: "VOIDED", label: "İptal" },
        ]}
        includeAll={false}
      />
      <FilterSelect
        label="Hesap"
        value={transactionFilters.accountId ?? ""}
        onChange={(value) => setTransactionFilters({ ...transactionFilters, accountId: value ? Number(value) : undefined })}
        options={accounts.map((row) => ({ value: row.id, label: row.name }))}
      />
      <FilterSelect
        label="Kategori"
        value={transactionFilters.categoryId ?? ""}
        onChange={(value) => setTransactionFilters({ ...transactionFilters, categoryId: value ? Number(value) : undefined })}
        options={categories.map((row) => ({ value: row.id, label: row.name }))}
      />
      <FilterSelect
        label="Etkinlik"
        value={transactionFilters.eventId ?? ""}
        onChange={(value) => setTransactionFilters({ ...transactionFilters, eventId: value ? Number(value) : undefined })}
        options={events.map((row) => ({ value: row.id, label: row.title }))}
      />
      <FilterSelect
        label="Kaynak"
        value={transactionFilters.operationSource ?? ""}
        onChange={(value) => setTransactionFilters({ ...transactionFilters, operationSource: value ? (value as OperationSource) : undefined })}
        options={sourceOptions}
      />
      <button className="btn-secondary md:col-span-2 xl:col-span-4" disabled={loading}>
        Filtreleri uygula
      </button>
    </form>
  );
}

function DocumentList({
  documents,
  selectedDocumentId,
  setSelectedDocumentId,
  categoryMap,
  contactMap,
  startEditDocument,
  voidDocument,
}: {
  documents: FinanceDocument[];
  selectedDocumentId: number | null;
  setSelectedDocumentId: (id: number) => void;
  categoryMap: Map<number, string>;
  contactMap: Map<number, string>;
  startEditDocument: (document: FinanceDocument) => void;
  voidDocument: (document: FinanceDocument) => void;
}) {
  if (documents.length === 0) return <div className="empty-state">Bu bölümde kayıt yok.</div>;

  return (
    <div className="space-y-3">
      {documents.map((document) => (
        <article
          key={document.id}
          className={`rounded-3xl border p-4 transition ${
            selectedDocumentId === document.id ? "border-amber-300 bg-amber-50/60" : "border-stone-200 bg-white"
          }`}
        >
          <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
            <button type="button" className="min-w-0 text-left" onClick={() => setSelectedDocumentId(document.id)}>
              <div className="flex flex-wrap items-center gap-2">
                <span className={document.documentType === "INCOME" ? "status-pill bg-emerald-100 text-emerald-800" : "status-pill bg-red-100 text-red-800"}>
                  {document.documentType === "INCOME" ? "Alacak" : "Borç"}
                </span>
                <span className={documentStatusClass(document.status)}>{documentStatusLabel(document.status)}</span>
              </div>
              <div className="mt-2 text-lg font-black text-slate-950">
                {categoryMap.get(document.categoryId) || `Kategori #${document.categoryId}`}
              </div>
              <div className="mt-1 text-sm text-slate-500">
                {document.issueDate}
                {document.dueDate ? ` / Vade ${document.dueDate}` : ""}
                {document.contactId ? ` / ${contactMap.get(document.contactId) || `Cari #${document.contactId}`}` : ""}
              </div>
              <div className="mt-2 text-sm text-slate-600">{document.description || "Açıklama yok"}</div>
            </button>

            <div className="shrink-0 space-y-2 text-right">
              <div className="text-sm text-slate-500">
                Toplam: <span className="font-black text-slate-950">{formatMoney(document.totalAmount)}</span>
              </div>
              <div className="text-sm text-slate-500">
                Kapanan: <span className="font-black text-emerald-700">{formatMoney(document.settledAmount)}</span>
              </div>
              <div className="text-sm text-slate-500">
                Kalan: <span className="font-black text-red-700">{formatMoney(document.remainingAmount)}</span>
              </div>
              <div className="flex flex-wrap justify-end gap-2 pt-1">
                {document.status !== "VOIDED" && document.status !== "SETTLED" ? (
                  <button className="btn-secondary !px-3 !py-2" type="button" onClick={() => setSelectedDocumentId(document.id)}>
                    {document.documentType === "INCOME" ? "Tahsil et" : "Öde"}
                  </button>
                ) : null}
                {document.status !== "VOIDED" ? (
                  <button className="btn-secondary !px-3 !py-2" type="button" onClick={() => startEditDocument(document)}>
                    Düzenle
                  </button>
                ) : null}
                {document.status !== "VOIDED" ? (
                  <button
                    className="rounded-2xl border border-red-200 bg-red-50 px-3 py-2 text-sm font-bold text-red-700"
                    type="button"
                    onClick={() => voidDocument(document)}
                  >
                    İptal
                  </button>
                ) : null}
              </div>
            </div>
          </div>

          {selectedDocumentId === document.id && document.settlements.length > 0 ? (
            <div className="mt-4 rounded-2xl border border-stone-200 bg-stone-50 p-4">
              <div className="mb-3 text-sm font-black text-slate-700">Belge hareket geçmişi</div>
              <div className="space-y-2">
                {document.settlements.map((settlement) => (
                  <div
                    key={settlement.id}
                    className="flex flex-col gap-1 rounded-2xl bg-white px-3 py-2 text-sm text-slate-600 md:flex-row md:items-center md:justify-between"
                  >
                    <div>
                      {settlement.settlementDate} / {formatMoney(settlement.amount)}
                    </div>
                    <div>{settlement.financialTransactionStatus === "ACTIVE" ? "Hesaba işlendi" : "İptal edilmiş hareket"}</div>
                  </div>
                ))}
              </div>
            </div>
          ) : null}
        </article>
      ))}
    </div>
  );
}

function SettlementPanel({
  selectedDocument,
  settlementForm,
  setSettlementForm,
  accounts,
  methods,
  loading,
  onSubmit,
}: {
  selectedDocument: FinanceDocument;
  settlementForm: FinanceDocumentSettlementRequest;
  setSettlementForm: (form: FinanceDocumentSettlementRequest) => void;
  accounts: FinancialAccount[];
  methods: PaymentMethod[];
  loading: boolean;
  onSubmit: (event: FormEvent) => void;
}) {
  return (
    <section className="rounded-3xl border border-emerald-200 bg-emerald-50/70 p-5">
      <div className="mb-4">
        <h4 className="text-lg font-black">{selectedDocument.documentType === "INCOME" ? "Tahsilat gir" : "Ödeme gir"}</h4>
        <p className="text-sm font-semibold text-slate-600">
          Belge #{selectedDocument.id} için kalan {formatMoney(selectedDocument.remainingAmount)} tutarı kapatın.
        </p>
      </div>
      <form onSubmit={onSubmit} className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-4">
        <Field label="Tarih">
          <input
            className="input-field"
            type="date"
            value={settlementForm.settlementDate}
            onChange={(e) => setSettlementForm({ ...settlementForm, settlementDate: e.target.value })}
            required
          />
        </Field>
        <Field label="Tutar">
          <input
            className="input-field"
            type="number"
            min="0.01"
            max={selectedDocument.remainingAmount}
            step="0.01"
            value={settlementForm.amount}
            onChange={(e) => setSettlementForm({ ...settlementForm, amount: Number(e.target.value) })}
            required
          />
        </Field>
        <Field label="Hesap">
          <select
            className="input-field"
            value={settlementForm.accountId || ""}
            onChange={(e) => setSettlementForm({ ...settlementForm, accountId: Number(e.target.value) })}
          >
            {accounts.map((row) => (
              <option key={row.id} value={row.id}>
                {row.name}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Ödeme yöntemi">
          <select
            className="input-field"
            value={settlementForm.paymentMethodId ?? ""}
            onChange={(e) => setSettlementForm({ ...settlementForm, paymentMethodId: Number(e.target.value) || null })}
          >
            {methods.map((row) => (
              <option key={row.id} value={row.id}>
                {row.name}
              </option>
            ))}
          </select>
        </Field>
        <label className="block md:col-span-2 xl:col-span-4">
          <span className="field-label">Not</span>
          <input
            className="input-field"
            value={settlementForm.notes ?? ""}
            onChange={(e) => setSettlementForm({ ...settlementForm, notes: e.target.value })}
          />
        </label>
        <button
          className="btn-success md:col-span-2 xl:col-span-4"
          disabled={loading || settlementForm.amount <= 0 || settlementForm.amount > selectedDocument.remainingAmount}
        >
          {selectedDocument.documentType === "INCOME" ? "Tahsilatı kaydet" : "Ödemeyi kaydet"}
        </button>
      </form>
    </section>
  );
}

function TransactionTable({
  transactions,
  eventMap,
  contactMap,
  onVoid,
  readonly = false,
}: {
  transactions: FinancialTransaction[];
  eventMap: Map<number, string>;
  contactMap: Map<number, string>;
  onVoid: (row: FinancialTransaction) => void;
  readonly?: boolean;
}) {
  if (transactions.length === 0) return <div className="empty-state">Bu filtrelere uygun finans hareketi yok.</div>;

  return (
    <div className="data-table-wrap">
      <table className="data-table">
        <thead>
          <tr>
            <th>Tarih</th>
            <th>Hareket</th>
            <th>Bağlantı</th>
            <th>Hesap</th>
            <th>Tutar</th>
            <th>İşlem</th>
          </tr>
        </thead>
        <tbody>
          {transactions.map((row) => (
            <tr key={row.id} className={row.status === "VOIDED" ? "opacity-55" : ""}>
              <td>{row.transactionDate}</td>
              <td>
                <div className="flex items-center gap-2">
                  <span className={row.transactionType === "INCOME" ? "status-pill bg-emerald-100 text-emerald-800" : "status-pill bg-red-100 text-red-800"}>
                    {row.transactionType === "INCOME" ? "Gelir" : "Gider"}
                  </span>
                  <span className="text-xs text-slate-500">{sourceLabel(row.operationSource)}</span>
                </div>
                <div className="mt-1 font-bold text-slate-950">{row.categoryName || "-"}</div>
                <div className="text-xs text-slate-500">{row.description || "-"}</div>
              </td>
              <td>
                <div>{row.eventId ? eventMap.get(row.eventId) || `Etkinlik #${row.eventId}` : "Genel işletme"}</div>
                <div className="text-xs text-slate-500">{row.contactId ? contactMap.get(row.contactId) || `Cari #${row.contactId}` : "Cari yok"}</div>
              </td>
              <td>
                <div>{row.accountName || "-"}</div>
                <div className="text-xs text-slate-500">{row.paymentMethodName || "-"}</div>
              </td>
              <td className={row.transactionType === "INCOME" ? "font-black text-emerald-700" : "font-black text-red-700"}>
                {row.transactionType === "INCOME" ? "+" : "-"}
                {formatMoney(row.amount)}
              </td>
              <td>
                {row.status === "ACTIVE" && !readonly ? (
                  <button className="btn-secondary !px-3 !py-2" onClick={() => onVoid(row)}>
                    İptal
                  </button>
                ) : (
                  <span className={pillClass("CANCELLED")}>İptal</span>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

const sourceOptions: Array<{ value: OperationSource; label: string }> = [
  { value: "MANUAL", label: "Manuel" },
  { value: "FINANCE_DOCUMENT_SETTLEMENT", label: "Belge tahsilat / ödeme" },
  { value: "RESERVATION_PAYMENT", label: "Rezervasyon ödemesi" },
  { value: "EVENT_REVENUE", label: "Etkinlik geliri" },
  { value: "COMPANY_EXPENSE", label: "İşletme gideri" },
  { value: "EVENT_CLOSING_COST", label: "Etkinlik kapanış gideri" },
  { value: "STAFF_PAYOUT", label: "Personel ödemesi" },
  { value: "INVENTORY_USAGE", label: "Stok tüketimi" },
  { value: "INVENTORY_WASTE", label: "Stok firesi" },
  { value: "CONTACT_COLLECTION", label: "Cari tahsilat" },
  { value: "CONTACT_PAYMENT", label: "Cari ödeme" },
  { value: "SYSTEM_ADJUSTMENT", label: "Sistem düzeltmesi" },
];

function FilterSelect({
  label,
  value,
  onChange,
  options,
  includeAll = true,
}: {
  label: string;
  value: string | number;
  onChange: (value: string) => void;
  options: Array<{ value: string | number; label: string }>;
  includeAll?: boolean;
}) {
  return (
    <Field label={label}>
      <select className="input-field" value={value} onChange={(e) => onChange(e.target.value)}>
        {includeAll && <option value="">Hepsi</option>}
        {options.map((row) => (
          <option key={row.value} value={row.value}>
            {row.label}
          </option>
        ))}
      </select>
    </Field>
  );
}

function Metric({ title, value, tone }: { title: string; value: string; tone?: "income" | "expense" }) {
  return (
    <div className="metric-card">
      <div className="metric-label">{title}</div>
      <div className={tone === "income" ? "metric-value text-emerald-700" : tone === "expense" ? "metric-value text-red-700" : "metric-value"}>
        {value}
      </div>
    </div>
  );
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="block">
      <span className="field-label">{label}</span>
      {children}
    </label>
  );
}

function sourceLabel(source: OperationSource) {
  return sourceOptions.find((row) => row.value === source)?.label ?? source;
}

function documentStatusLabel(status: FinanceDocumentStatus) {
  if (status === "OPEN") return "Açık";
  if (status === "PARTIALLY_SETTLED") return "Kısmi kapandı";
  if (status === "SETTLED") return "Kapandı";
  return "İptal";
}

function documentStatusClass(status: FinanceDocumentStatus) {
  if (status === "OPEN") return "status-pill bg-amber-100 text-amber-800";
  if (status === "PARTIALLY_SETTLED") return "status-pill bg-sky-100 text-sky-800";
  if (status === "SETTLED") return "status-pill bg-emerald-100 text-emerald-800";
  return "status-pill bg-slate-200 text-slate-700";
}

function documentTypeForTab(tab: FinanceTab): FinanceDocumentType | undefined {
  if (tab === "receivables") return "INCOME";
  if (tab === "payables") return "EXPENSE";
  return undefined;
}

function statusForTab(tab: FinanceTab): FinanceDocumentStatus | undefined {
  if (tab === "voided") return "VOIDED";
  return undefined;
}

function documentListTitle(tab: FinanceTab) {
  if (tab === "receivables") return "Açık alacaklar";
  if (tab === "payables") return "Açık borçlar";
  if (tab === "voided") return "İptal edilen belgeler";
  return "Belgeler";
}

function documentListDescription(tab: FinanceTab) {
  if (tab === "receivables") return "Tahsil edilecek açık gelir belgeleri.";
  if (tab === "payables") return "Ödenecek açık gider belgeleri.";
  if (tab === "voided") return "İptal edilmiş alacak ve borç belgeleri.";
  return "Açık, kısmi kapanmış ve tamamlanmış belge akışı.";
}
