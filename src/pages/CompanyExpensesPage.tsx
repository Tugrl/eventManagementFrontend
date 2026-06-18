import { useEffect, useMemo, useState, type FormEvent, type ReactNode } from "react";
import { financeApi } from "../api/financeApi";
import type { ApiResponse } from "../types/api";
import { resolveApiError } from "../types/api";
import type {
  FinancialAccount,
  FinancialCategory,
  FinancialTransaction,
  FinancialTransactionRequest,
  PaymentMethod
} from "../types/finance";
import { formatMoney } from "../utils";

const today = () => new Date().toISOString().slice(0, 10);
const monthStart = () => new Date(new Date().getFullYear(), new Date().getMonth(), 1).toISOString().slice(0, 10);

const initialForm: FinancialTransactionRequest = {
  transactionType: "EXPENSE",
  transactionDate: today(),
  amount: 0,
  categoryId: 0,
  accountId: null,
  paymentMethodId: null,
  revenueChannelId: null,
  eventId: null,
  guestCount: null,
  description: ""
};

export function CompanyExpensesPage() {
  const [startDate, setStartDate] = useState(monthStart());
  const [endDate, setEndDate] = useState(today());
  const [transactions, setTransactions] = useState<FinancialTransaction[]>([]);
  const [accounts, setAccounts] = useState<FinancialAccount[]>([]);
  const [paymentMethods, setPaymentMethods] = useState<PaymentMethod[]>([]);
  const [categories, setCategories] = useState<FinancialCategory[]>([]);
  const [form, setForm] = useState<FinancialTransactionRequest>(initialForm);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const expenseCategories = useMemo(
    () => categories.filter((category) => category.categoryType === "EXPENSE" && category.scope !== "EVENT"),
    [categories]
  );

  const companyExpenses = useMemo(
    () => transactions.filter((row) => row.transactionType === "EXPENSE" && row.eventId == null),
    [transactions]
  );

  const load = async () => {
    setLoading(true);
    setError("");
    try {
      const [transactionRes, accountRes, paymentRes, categoryRes] = await Promise.all([
        financeApi.transactions(startDate, endDate),
        financeApi.accounts(),
        financeApi.paymentMethods(),
        financeApi.categories("EXPENSE")
      ]);
      const transactionRows = (transactionRes.data as ApiResponse<FinancialTransaction[]>).data;
      const accountRows = (accountRes.data as ApiResponse<FinancialAccount[]>).data;
      const paymentRows = (paymentRes.data as ApiResponse<PaymentMethod[]>).data;
      const categoryRows = (categoryRes.data as ApiResponse<FinancialCategory[]>).data;

      setTransactions(transactionRows);
      setAccounts(accountRows);
      setPaymentMethods(paymentRows);
      setCategories(categoryRows);
      setForm((prev) => ({
        ...prev,
        categoryId: prev.categoryId || categoryRows.find((row) => row.scope !== "EVENT")?.id || 0,
        accountId: prev.accountId ?? accountRows[0]?.id ?? null,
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

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError("");
    try {
      await financeApi.createTransaction({
        ...form,
        transactionType: "EXPENSE",
        eventId: null,
        revenueChannelId: null,
        guestCount: null,
        amount: Number(form.amount || 0),
        accountId: form.accountId || null,
        paymentMethodId: form.paymentMethodId || null,
        description: form.description || null
      });
      setForm({
        ...initialForm,
        transactionDate: today(),
        categoryId: expenseCategories[0]?.id ?? 0,
        accountId: accounts[0]?.id ?? null,
        paymentMethodId: paymentMethods[0]?.id ?? null
      });
      await load();
    } catch (err) {
      setError(resolveApiError(err));
    } finally {
      setLoading(false);
    }
  };

  const remove = async (row: FinancialTransaction) => {
    const reason = window.prompt(`${row.description || row.categoryName || "Gider"} silme nedeni`);
    if (!reason) return;
    setLoading(true);
    setError("");
    try {
      await financeApi.voidTransaction(row.id, reason);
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
          <h2 className="page-title">Şirket gider akışı</h2>
          <p className="page-subtitle">Etkinliğe bağlı olmayan tüm şirket giderlerini tek ekrandan yönetin.</p>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <label>
            <span className="field-label">Başlangıç</span>
            <input className="input-field" type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} />
          </label>
          <label>
            <span className="field-label">Bitiş</span>
            <input className="input-field" type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} />
          </label>
          <button className="btn-secondary col-span-2" disabled={loading} onClick={() => void load()}>
            {loading ? "Yükleniyor..." : "Listeyi yenile"}
          </button>
        </div>
      </div>

      {error && <p className="error-box">{error}</p>}

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-[420px_1fr]">
        <section className="section-card">
          <div className="mb-4">
            <h3 className="text-xl font-black">Gider ekle</h3>
            <p className="text-sm text-slate-500">Kira, fatura, bakım, satın alma ve diğer şirket giderlerini buradan girin.</p>
          </div>
          <form onSubmit={submit} className="space-y-3">
            <Field label="Tarih">
              <input className="input-field" type="date" value={form.transactionDate} onChange={(e) => setForm({ ...form, transactionDate: e.target.value })} required />
            </Field>
            <Field label="Kategori">
              <select className="input-field" value={form.categoryId} onChange={(e) => setForm({ ...form, categoryId: Number(e.target.value) })} required>
                {expenseCategories.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}
              </select>
            </Field>
            <Field label="Hesap">
              <select className="input-field" value={form.accountId ?? ""} onChange={(e) => setForm({ ...form, accountId: Number(e.target.value) || null })}>
                {accounts.map((account) => <option key={account.id} value={account.id}>{account.name}</option>)}
              </select>
            </Field>
            <Field label="Ödeme yöntemi">
              <select className="input-field" value={form.paymentMethodId ?? ""} onChange={(e) => setForm({ ...form, paymentMethodId: Number(e.target.value) || null })}>
                {paymentMethods.map((method) => <option key={method.id} value={method.id}>{method.name}</option>)}
              </select>
            </Field>
            <Field label="Tutar">
              <input className="input-field" type="number" step="0.01" value={form.amount} onChange={(e) => setForm({ ...form, amount: Number(e.target.value) })} required />
            </Field>
            <Field label="Açıklama">
              <input className="input-field" value={form.description ?? ""} onChange={(e) => setForm({ ...form, description: e.target.value })} />
            </Field>
            <button className="btn-primary w-full" disabled={loading || expenseCategories.length === 0}>Gider kaydet</button>
          </form>
        </section>

        <section className="section-card">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h3 className="text-xl font-black">Gider listesi</h3>
              <p className="text-sm text-slate-500">Yalnızca etkinliğe bağlı olmayan gider hareketleri gösterilir.</p>
            </div>
            <div className="text-sm font-bold text-slate-600">{formatMoney(companyExpenses.reduce((sum, row) => sum + Number(row.amount || 0), 0))}</div>
          </div>
          {companyExpenses.length === 0 ? (
            <div className="empty-state">Bu aralıkta şirket gideri yok.</div>
          ) : (
            <div className="space-y-3">
              {companyExpenses.map((row) => (
                <div key={row.id} className="rounded-lg border border-stone-200 bg-white p-4">
                  <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-black text-slate-950">{row.categoryName || "Kategori yok"}</span>
                        <span className="status-pill bg-red-100 text-red-800">Şirket gideri</span>
                      </div>
                      <div className="mt-2 grid grid-cols-2 gap-3 text-sm lg:grid-cols-4">
                        <Value label="Tarih" value={row.transactionDate} />
                        <Value label="Hesap" value={row.accountName || "-"} />
                        <Value label="Ödeme" value={row.paymentMethodName || "-"} />
                        <Value label="Tutar" value={formatMoney(row.amount)} strong />
                      </div>
                      <div className="mt-2 text-sm text-slate-500">{row.description || "-"}</div>
                    </div>
                    <button className="rounded-2xl bg-red-50 px-3 py-2 text-sm font-bold text-red-700 disabled:opacity-60" disabled={loading} onClick={() => remove(row)}>
                      Sil
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return <label className="block"><span className="field-label">{label}</span>{children}</label>;
}

function Value({ label, value, strong = false }: { label: string; value: string | number; strong?: boolean }) {
  return (
    <div>
      <div className="text-xs font-bold uppercase text-slate-500">{label}</div>
      <div className={strong ? "font-black text-slate-950" : "font-bold text-slate-800"}>{value}</div>
    </div>
  );
}
