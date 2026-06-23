import { useEffect, useMemo, useState, type FormEvent, type ReactNode } from "react";
import { financeApi } from "../api/financeApi";
import type { ApiResponse } from "../types/api";
import { resolveApiError } from "../types/api";
import type {
  FinanceDocument,
  FinanceDocumentRequest,
  FinanceDocumentSettlementRequest,
  FinancialAccount,
  FinancialCategory,
  PaymentMethod
} from "../types/finance";
import { formatMoney, resolveCategoryRootName } from "../utils";

const today = () => new Date().toISOString().slice(0, 10);
const monthStart = () => new Date(new Date().getFullYear(), new Date().getMonth(), 1).toISOString().slice(0, 10);

type ExpenseFormState = FinanceDocumentRequest & {
  settleNow: boolean;
  settlementDate: string;
  settlementAccountId: number | null;
  settlementPaymentMethodId: number | null;
  settlementNotes: string;
};

const initialForm: ExpenseFormState = {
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
  settlementNotes: ""
};

const initialSettlement: FinanceDocumentSettlementRequest = {
  settlementDate: today(),
  amount: 0,
  accountId: 0,
  paymentMethodId: null,
  notes: ""
};

export function CompanyExpensesPage() {
  const [startDate, setStartDate] = useState(monthStart());
  const [endDate, setEndDate] = useState(today());
  const [documents, setDocuments] = useState<FinanceDocument[]>([]);
  const [accounts, setAccounts] = useState<FinancialAccount[]>([]);
  const [paymentMethods, setPaymentMethods] = useState<PaymentMethod[]>([]);
  const [categories, setCategories] = useState<FinancialCategory[]>([]);
  const [form, setForm] = useState<ExpenseFormState>(initialForm);
  const [selectedExpenseId, setSelectedExpenseId] = useState<number | null>(null);
  const [settlementForm, setSettlementForm] = useState<FinanceDocumentSettlementRequest>(initialSettlement);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const expenseCategories = useMemo(
    () => categories.filter((category) => category.categoryType === "EXPENSE" && category.scope !== "EVENT"),
    [categories]
  );
  const selectedExpense = useMemo(
    () => documents.find((row) => row.id === selectedExpenseId) ?? null,
    [documents, selectedExpenseId]
  );
  const totalCompanyExpense = useMemo(
    () => documents.reduce((sum, row) => sum + Number(row.totalAmount || 0), 0),
    [documents]
  );
  const openExpense = useMemo(
    () => documents.reduce((sum, row) => sum + Number(row.remainingAmount || 0), 0),
    [documents]
  );
  const rootSummaries = useMemo(() => {
    const totals = new Map<string, number>();
    documents.forEach((row) => {
      const rootName = resolveCategoryRootName(row.categoryId, categories);
      totals.set(rootName, (totals.get(rootName) ?? 0) + Number(row.totalAmount || 0));
    });
    return [...totals.entries()].map(([name, amount]) => ({ name, amount })).sort((a, b) => b.amount - a.amount);
  }, [categories, documents]);

  const load = async () => {
    setLoading(true);
    setError("");
    try {
      const [documentRes, accountRes, paymentRes, categoryRes] = await Promise.all([
        financeApi.documents(startDate, endDate, { documentType: "EXPENSE" }),
        financeApi.accounts(),
        financeApi.paymentMethods(),
        financeApi.categories("EXPENSE")
      ]);
      const documentRows = (documentRes.data as ApiResponse<FinanceDocument[]>).data;
      const accountRows = (accountRes.data as ApiResponse<FinancialAccount[]>).data;
      const paymentRows = (paymentRes.data as ApiResponse<PaymentMethod[]>).data;
      const categoryRows = (categoryRes.data as ApiResponse<FinancialCategory[]>).data;
      setDocuments(documentRows);
      setAccounts(accountRows);
      setPaymentMethods(paymentRows);
      setCategories(categoryRows);
      setForm((prev) => ({
        ...prev,
        categoryId: prev.categoryId || categoryRows.find((row) => row.scope !== "EVENT")?.id || 0,
        settlementAccountId: prev.settlementAccountId ?? accountRows[0]?.id ?? null,
        settlementPaymentMethodId: prev.settlementPaymentMethodId ?? paymentRows[0]?.id ?? null
      }));
      setSettlementForm((prev) => ({
        ...prev,
        accountId: prev.accountId || accountRows[0]?.id || 0,
        paymentMethodId: prev.paymentMethodId ?? paymentRows[0]?.id ?? null
      }));
    } catch (err) {
      setError(resolveApiError(err));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load().catch((err) => setError(resolveApiError(err)));
  }, []);

  useEffect(() => {
    if (!selectedExpense) return;
    setSettlementForm((prev) => ({
      ...prev,
      settlementDate: today(),
      amount: Number(selectedExpense.remainingAmount || 0),
      accountId: prev.accountId || accounts[0]?.id || 0,
      paymentMethodId: prev.paymentMethodId ?? paymentMethods[0]?.id ?? null,
      notes: prev.notes || ""
    }));
  }, [selectedExpense, accounts, paymentMethods]);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setLoading(true);
    setError("");
    try {
      const payload: FinanceDocumentRequest = {
        documentType: "EXPENSE",
        issueDate: form.issueDate,
        dueDate: form.dueDate || null,
        amount: Number(form.amount || 0),
        categoryId: form.categoryId,
        contactId: null,
        eventId: null,
        description: form.description || null
      };
      const response = await financeApi.createDocument(payload);
      const saved = (response.data as ApiResponse<FinanceDocument>).data;
      if (form.settleNow) {
        await financeApi.createSettlement(saved.id, {
          settlementDate: form.settlementDate,
          amount: Number(form.amount || 0),
          accountId: Number(form.settlementAccountId),
          paymentMethodId: form.settlementPaymentMethodId || null,
          notes: form.settlementNotes || null
        });
      }
      setForm({
        ...initialForm,
        issueDate: today(),
        categoryId: expenseCategories[0]?.id ?? 0,
        settlementDate: today(),
        settlementAccountId: accounts[0]?.id ?? null,
        settlementPaymentMethodId: paymentMethods[0]?.id ?? null
      });
      setSelectedExpenseId(saved.id);
      await load();
    } catch (err) {
      setError(resolveApiError(err));
    } finally {
      setLoading(false);
    }
  };

  const payExpense = async (event: FormEvent) => {
    event.preventDefault();
    if (!selectedExpense) return;
    setLoading(true);
    setError("");
    try {
      await financeApi.createSettlement(selectedExpense.id, {
        settlementDate: settlementForm.settlementDate,
        amount: Number(settlementForm.amount),
        accountId: Number(settlementForm.accountId),
        paymentMethodId: settlementForm.paymentMethodId || null,
        notes: settlementForm.notes || null
      });
      await load();
    } catch (err) {
      setError(resolveApiError(err));
    } finally {
      setLoading(false);
    }
  };

  const remove = async (row: FinanceDocument) => {
    const reason = window.prompt(`${row.description || "Gider belgesi"} iptal nedeni`);
    if (!reason) return;
    setLoading(true);
    setError("");
    try {
      await financeApi.voidDocument(row.id, reason);
      if (selectedExpenseId === row.id) {
        setSelectedExpenseId(null);
      }
      await load();
    } catch (err) {
      setError(resolveApiError(err));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="page-stack">
      <div className="page-heading">
        <div>
          <div className="eyebrow">Genel Giderler</div>
          <h2 className="page-title">Sirket gider belgeleri</h2>
          <p className="page-subtitle">Etkinlige bagli olmayan tum giderleri belge olarak acin, ister hemen odeyin ister bekleyen borc listesinde takip edin.</p>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <label>
            <span className="field-label">Baslangic</span>
            <input className="input-field" type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} />
          </label>
          <label>
            <span className="field-label">Bitis</span>
            <input className="input-field" type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} />
          </label>
          <button className="btn-secondary col-span-2" disabled={loading} onClick={() => void load()}>
            {loading ? "Yukleniyor..." : "Listeyi yenile"}
          </button>
        </div>
      </div>

      {error && <p className="error-box">{error}</p>}

      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <Metric title="Toplam gider belgesi" value={formatMoney(totalCompanyExpense)} />
        <Metric title="Acik borc" value={formatMoney(openExpense)} tone="expense" />
        <Metric title="Ana gider kalemi" value={rootSummaries[0]?.name ?? "-"} />
      </div>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-[420px_1fr]">
        <section className="section-card">
          <div className="mb-4">
            <h3 className="text-xl font-black">Gider belgesi ekle</h3>
            <p className="text-sm text-slate-500">Kira, fatura, satin alma ve diger genel giderleri once belge olarak kaydedin.</p>
          </div>
          <form onSubmit={submit} className="space-y-3">
            <Field label="Belge tarihi"><input className="input-field" type="date" value={form.issueDate} onChange={(e) => setForm({ ...form, issueDate: e.target.value })} required /></Field>
            <Field label="Vade tarihi"><input className="input-field" type="date" value={form.dueDate ?? ""} onChange={(e) => setForm({ ...form, dueDate: e.target.value || null })} /></Field>
            <Field label="Kategori"><select className="input-field" value={form.categoryId} onChange={(e) => setForm({ ...form, categoryId: Number(e.target.value) })} required>{expenseCategories.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}</select></Field>
            <Field label="Tutar"><input className="input-field" type="number" step="0.01" min="0.01" value={form.amount} onChange={(e) => setForm({ ...form, amount: Number(e.target.value) })} required /></Field>
            <Field label="Aciklama"><input className="input-field" value={form.description ?? ""} onChange={(e) => setForm({ ...form, description: e.target.value })} /></Field>
            <label className="flex items-center gap-3 rounded-2xl border border-stone-200 bg-stone-50 px-4 py-3 text-sm font-bold text-slate-700">
              <input type="checkbox" checked={form.settleNow} onChange={(e) => setForm({ ...form, settleNow: e.target.checked })} />
              Kayit aninda hemen odendi olarak isle
            </label>
            {form.settleNow ? (
              <div className="grid grid-cols-1 gap-3 rounded-3xl border border-red-200 bg-red-50/70 p-4">
                <Field label="Odeme tarihi"><input className="input-field" type="date" value={form.settlementDate} onChange={(e) => setForm({ ...form, settlementDate: e.target.value })} /></Field>
                <Field label="Hesap"><select className="input-field" value={form.settlementAccountId ?? ""} onChange={(e) => setForm({ ...form, settlementAccountId: Number(e.target.value) || null })}>{accounts.map((account) => <option key={account.id} value={account.id}>{account.name}</option>)}</select></Field>
                <Field label="Odeme yontemi"><select className="input-field" value={form.settlementPaymentMethodId ?? ""} onChange={(e) => setForm({ ...form, settlementPaymentMethodId: Number(e.target.value) || null })}>{paymentMethods.map((method) => <option key={method.id} value={method.id}>{method.name}</option>)}</select></Field>
                <Field label="Not"><input className="input-field" value={form.settlementNotes} onChange={(e) => setForm({ ...form, settlementNotes: e.target.value })} /></Field>
              </div>
            ) : null}
            <button className="btn-primary w-full" disabled={loading || expenseCategories.length === 0}>Gider belgesini kaydet</button>
          </form>
        </section>

        <section className="section-card">
          <div className="mb-4 flex items-center justify-between gap-3">
            <div>
              <h3 className="text-xl font-black">Gider listesi</h3>
              <p className="text-sm text-slate-500">Yalnizca etkinlige bagli olmayan gider belgeleri burada gorunur.</p>
            </div>
            <div className="text-sm font-bold text-slate-600">{formatMoney(totalCompanyExpense)}</div>
          </div>
          {documents.length === 0 ? (
            <div className="empty-state">Bu aralikta genel gider belgesi yok.</div>
          ) : (
            <div className="space-y-3">
              {documents.map((row) => (
                <div key={row.id} className={`rounded-3xl border p-4 ${selectedExpenseId === row.id ? "border-amber-300 bg-amber-50/60" : "border-stone-200 bg-white"}`}>
                  <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
                    <button type="button" className="min-w-0 text-left" onClick={() => setSelectedExpenseId(row.id)}>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="status-pill bg-red-100 text-red-800">Gider</span>
                        <span className={statusClass(row.status)}>{statusLabel(row.status)}</span>
                      </div>
                      <div className="mt-2 font-black text-slate-950">{expenseCategories.find((category) => category.id === row.categoryId)?.name || "Kategori yok"}</div>
                      <div className="mt-1 text-sm text-slate-500">{row.issueDate}{row.dueDate ? ` / Vade ${row.dueDate}` : ""}</div>
                      <div className="mt-2 text-sm text-slate-600">{row.description || "Aciklama yok"}</div>
                    </button>
                    <div className="space-y-2 text-right">
                      <div className="text-sm text-slate-500">Toplam: <span className="font-black text-slate-950">{formatMoney(row.totalAmount)}</span></div>
                      <div className="text-sm text-slate-500">Kapandi: <span className="font-black text-emerald-700">{formatMoney(row.settledAmount)}</span></div>
                      <div className="text-sm text-slate-500">Kalan: <span className="font-black text-red-700">{formatMoney(row.remainingAmount)}</span></div>
                      <div className="flex flex-wrap justify-end gap-2">
                        {row.status !== "SETTLED" && row.status !== "VOIDED" ? <button className="btn-secondary !px-3 !py-2" type="button" onClick={() => setSelectedExpenseId(row.id)}>Ode</button> : null}
                        {row.status !== "VOIDED" ? <button className="rounded-2xl border border-red-200 bg-red-50 px-3 py-2 text-sm font-bold text-red-700" type="button" onClick={() => remove(row)}>Iptal</button> : null}
                      </div>
                    </div>
                  </div>
                  {selectedExpenseId === row.id && row.remainingAmount > 0 && row.status !== "VOIDED" ? (
                    <form onSubmit={payExpense} className="mt-4 grid grid-cols-1 gap-3 rounded-3xl border border-emerald-200 bg-emerald-50/70 p-4 md:grid-cols-2 xl:grid-cols-4">
                      <Field label="Odeme tarihi"><input className="input-field" type="date" value={settlementForm.settlementDate} onChange={(e) => setSettlementForm({ ...settlementForm, settlementDate: e.target.value })} required /></Field>
                      <Field label="Tutar"><input className="input-field" type="number" min="0.01" max={row.remainingAmount} step="0.01" value={settlementForm.amount} onChange={(e) => setSettlementForm({ ...settlementForm, amount: Number(e.target.value) })} required /></Field>
                      <Field label="Hesap"><select className="input-field" value={settlementForm.accountId || ""} onChange={(e) => setSettlementForm({ ...settlementForm, accountId: Number(e.target.value) })}>{accounts.map((account) => <option key={account.id} value={account.id}>{account.name}</option>)}</select></Field>
                      <Field label="Odeme yontemi"><select className="input-field" value={settlementForm.paymentMethodId ?? ""} onChange={(e) => setSettlementForm({ ...settlementForm, paymentMethodId: Number(e.target.value) || null })}>{paymentMethods.map((method) => <option key={method.id} value={method.id}>{method.name}</option>)}</select></Field>
                      <label className="block md:col-span-2 xl:col-span-4"><span className="field-label">Not</span><input className="input-field" value={settlementForm.notes ?? ""} onChange={(e) => setSettlementForm({ ...settlementForm, notes: e.target.value })} /></label>
                      <button className="btn-success md:col-span-2 xl:col-span-4" disabled={loading || settlementForm.amount <= 0 || settlementForm.amount > row.remainingAmount}>Odemeyi kaydet</button>
                    </form>
                  ) : null}
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}

function Metric({ title, value, tone }: { title: string; value: string; tone?: "expense" }) {
  return <div className="metric-card"><div className="metric-label">{title}</div><div className={tone === "expense" ? "metric-value text-red-700" : "metric-value"}>{value}</div></div>;
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return <label className="block"><span className="field-label">{label}</span>{children}</label>;
}

function statusLabel(status: FinanceDocument["status"]) {
  if (status === "OPEN") return "Acik";
  if (status === "PARTIALLY_SETTLED") return "Kismi kapandi";
  if (status === "SETTLED") return "Kapandi";
  return "Iptal";
}

function statusClass(status: FinanceDocument["status"]) {
  if (status === "OPEN") return "status-pill bg-amber-100 text-amber-800";
  if (status === "PARTIALLY_SETTLED") return "status-pill bg-sky-100 text-sky-800";
  if (status === "SETTLED") return "status-pill bg-emerald-100 text-emerald-800";
  return "status-pill bg-slate-200 text-slate-700";
}
