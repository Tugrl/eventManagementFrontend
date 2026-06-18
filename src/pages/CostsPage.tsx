import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { Link, useParams } from "react-router-dom";
import { costApi } from "../api/costApi";
import { eventApi } from "../api/eventApi";
import { financeApi } from "../api/financeApi";
import type { ApiResponse } from "../types/api";
import { resolveApiError } from "../types/api";
import type { CostCategory, CostItem, CostRequest, CostSummary, PostCostToFinanceRequest } from "../types/cost";
import type { FinancialAccount, FinancialCategory, PaymentMethod } from "../types/finance";
import { formatMoney, statusLabel } from "../utils";

const today = () => new Date().toISOString().slice(0, 10);

const initialForm: CostRequest = {
  costCategoryId: 0,
  name: "",
  description: "",
  calculationType: "FIXED",
  unitCost: 0,
  quantity: 1,
  totalCost: 0,
  isEstimated: true
};

const initialFinanceForm: PostCostToFinanceRequest = {
  accountId: null,
  paymentMethodId: null,
  categoryId: 0,
  transactionDate: today(),
  description: ""
};

const toForm = (c: CostItem): CostRequest => ({
  costCategoryId: c.costCategoryId,
  name: c.name,
  description: c.description || "",
  calculationType: c.calculationType,
  unitCost: c.unitCost,
  quantity: c.quantity,
  totalCost: c.totalCost,
  isEstimated: c.isEstimated
});

export function CostsPage() {
  const { eventId } = useParams();
  const id = Number(eventId);
  const [categories, setCategories] = useState<CostCategory[]>([]);
  const [costs, setCosts] = useState<CostItem[]>([]);
  const [summary, setSummary] = useState<CostSummary | null>(null);
  const [accounts, setAccounts] = useState<FinancialAccount[]>([]);
  const [paymentMethods, setPaymentMethods] = useState<PaymentMethod[]>([]);
  const [expenseCategories, setExpenseCategories] = useState<FinancialCategory[]>([]);
  const [form, setForm] = useState<CostRequest>(initialForm);
  const [financeForm, setFinanceForm] = useState<PostCostToFinanceRequest>(initialFinanceForm);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [postingId, setPostingId] = useState<number | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const load = async () => {
    const [catRes, costRes, summaryRes, accountRes, paymentRes, financeCategoryRes] = await Promise.all([
      costApi.categories(),
      costApi.costs(id),
      costApi.summary(id),
      financeApi.accounts(),
      financeApi.paymentMethods(),
      financeApi.categories("EXPENSE")
    ]);
    const catRows = (catRes.data as ApiResponse<CostCategory[]>).data;
    const costRows = (costRes.data as ApiResponse<CostItem[]>).data;
    const accountRows = (accountRes.data as ApiResponse<FinancialAccount[]>).data;
    const paymentRows = (paymentRes.data as ApiResponse<PaymentMethod[]>).data;
    const financeCategoryRows = (financeCategoryRes.data as ApiResponse<FinancialCategory[]>).data;

    setCategories(catRows);
    setCosts(costRows);
    setSummary((summaryRes.data as ApiResponse<CostSummary>).data);
    setAccounts(accountRows);
    setPaymentMethods(paymentRows);
    setExpenseCategories(financeCategoryRows);

    if (catRows.length && !form.costCategoryId) {
      setForm((prev) => ({ ...prev, costCategoryId: catRows[0].id }));
    }
    setFinanceForm((prev) => ({
      ...prev,
      accountId: prev.accountId ?? accountRows[0]?.id ?? null,
      paymentMethodId: prev.paymentMethodId ?? paymentRows[0]?.id ?? null,
      categoryId: prev.categoryId || financeCategoryRows[0]?.id || 0
    }));
  };

  useEffect(() => {
    load().catch((err) => setError(resolveApiError(err)));
  }, [id]);

  const reset = () => {
    setEditingId(null);
    setForm({ ...initialForm, costCategoryId: categories[0]?.id ?? 0 });
  };

  const cancelPosting = () => {
    setPostingId(null);
    setFinanceForm({
      ...initialFinanceForm,
      accountId: accounts[0]?.id ?? null,
      paymentMethodId: paymentMethods[0]?.id ?? null,
      categoryId: expenseCategories[0]?.id ?? 0
    });
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError("");
    try {
      if (editingId) {
        await costApi.updateCost(editingId, form);
      } else {
        const created = await costApi.createCost(id, form);
        const createdCost = (created.data as ApiResponse<CostItem>).data;
        if (!form.isEstimated) {
          await costApi.postToFinance(createdCost.id, {
            ...financeForm,
            accountId: financeForm.accountId || null,
            paymentMethodId: financeForm.paymentMethodId || null,
            categoryId: Number(financeForm.categoryId || 0),
            description: financeForm.description || `Etkinlik maliyeti - ${form.name}`
          });
        }
      }
      reset();
      await load();
    } catch (err) {
      setError(resolveApiError(err));
    } finally {
      setLoading(false);
    }
  };

  const remove = async (row: CostItem) => {
    if (!window.confirm(`${row.name} silinsin mi?`)) return;
    setLoading(true);
    setError("");
    try {
      await costApi.deleteCost(row.id);
      if (postingId === row.id) cancelPosting();
      await load();
    } catch (err) {
      setError(resolveApiError(err));
    } finally {
      setLoading(false);
    }
  };

  const finalizeCosts = async () => {
    setLoading(true);
    setError("");
    try {
      await eventApi.finalizeCosts(id);
      await load();
    } catch (err) {
      setError(resolveApiError(err));
    } finally {
      setLoading(false);
    }
  };

  const startPosting = (row: CostItem) => {
    setPostingId(row.id);
    setFinanceForm({
      accountId: accounts[0]?.id ?? null,
      paymentMethodId: paymentMethods[0]?.id ?? null,
      categoryId: expenseCategories[0]?.id ?? 0,
      transactionDate: today(),
      description: `Etkinlik maliyeti - ${row.name}`
    });
  };

  const submitPosting = async (e: FormEvent) => {
    e.preventDefault();
    if (!postingId) return;
    setLoading(true);
    setError("");
    try {
      await costApi.postToFinance(postingId, {
        ...financeForm,
        accountId: financeForm.accountId || null,
        paymentMethodId: financeForm.paymentMethodId || null,
        categoryId: Number(financeForm.categoryId || 0),
        description: financeForm.description || null
      });
      cancelPosting();
      await load();
    } catch (err) {
      setError(resolveApiError(err));
    } finally {
      setLoading(false);
    }
  };

  const preview =
    form.calculationType === "MANUAL"
      ? Number(form.totalCost || 0)
      : Number(form.unitCost || 0) * Number(form.quantity || 0);

  return (
    <div className="page-stack">
      <div className="page-heading">
        <div>
          <div className="eyebrow">Maliyet Yönetimi</div>
          <h2 className="page-title">Tahmini gider kalemleri</h2>
          <p className="page-subtitle">Maliyetleri ekleyin, düzenleyin ve gerçekleşenleri finans giderine aktarın.</p>
        </div>
        <Link to={`/events/${id}`} className="btn-secondary">Etkinlik detayına dön</Link>
      </div>

      {error && <p className="error-box">{error}</p>}

      {summary && (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3 xl:grid-cols-5">
          <Metric title="Toplam" value={formatMoney(summary.totalEstimatedCost)} />
          <Metric title="Sabit" value={formatMoney(summary.fixedCostTotal)} />
          <Metric title="Kişi başı" value={formatMoney(summary.perPersonCostTotal)} />
          <Metric title="Personel" value={formatMoney(summary.staffCostTotal)} />
          <Metric title="Manuel" value={formatMoney(summary.manualCostTotal)} />
        </div>
      )}

      <section className="section-card">
        <div className="mb-4 flex items-center justify-between">
          <h3 className="text-xl font-black">{editingId ? "Maliyeti düzenle" : "Maliyet ekle"}</h3>
          {editingId && <button className="btn-secondary" onClick={reset}>Vazgeç</button>}
        </div>
        <form onSubmit={submit} className="form-grid">
          <Field label="Kategori">
            <select className="input-field" value={form.costCategoryId} onChange={(e) => setForm({ ...form, costCategoryId: Number(e.target.value) })} required>
              {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </Field>
          <Field label="Maliyet adı"><input className="input-field" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required /></Field>
          <Field label="Hesaplama tipi">
            <select className="input-field" value={form.calculationType} onChange={(e) => setForm({ ...form, calculationType: e.target.value as CostRequest["calculationType"] })}>
              <option value="FIXED">Sabit maliyet</option>
              <option value="PER_PERSON">Kişi başı</option>
              <option value="PER_STAFF">Personel başı</option>
              <option value="PER_UNIT">Birim bazlı</option>
              <option value="MANUAL">Manuel toplam</option>
            </select>
          </Field>
          <Field label="Birim maliyet"><input className="input-field" type="number" value={form.unitCost} onChange={(e) => setForm({ ...form, unitCost: Number(e.target.value) })} required /></Field>
          <Field label="Adet / kişi"><input className="input-field" type="number" value={form.quantity} onChange={(e) => setForm({ ...form, quantity: Number(e.target.value) })} required /></Field>
          <Field label="Manuel toplam"><input className="input-field" type="number" value={form.totalCost ?? 0} onChange={(e) => setForm({ ...form, totalCost: Number(e.target.value) })} /></Field>
          <Field label="Açıklama"><input className="input-field" value={form.description ?? ""} onChange={(e) => setForm({ ...form, description: e.target.value })} /></Field>
          <Field label="Durum">
            <select className="input-field" value={String(form.isEstimated)} onChange={(e) => setForm({ ...form, isEstimated: e.target.value === "true" })}>
              <option value="true">Tahmini</option>
              <option value="false">Gerçekleşen</option>
            </select>
          </Field>
          {!form.isEstimated && (
            <>
              <Field label="Hesap">
                <select className="input-field" value={financeForm.accountId ?? ""} onChange={(e) => setFinanceForm({ ...financeForm, accountId: Number(e.target.value) || null })}>
                  {accounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
                </select>
              </Field>
              <Field label="Ödeme yöntemi">
                <select className="input-field" value={financeForm.paymentMethodId ?? ""} onChange={(e) => setFinanceForm({ ...financeForm, paymentMethodId: Number(e.target.value) || null })}>
                  {paymentMethods.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
                </select>
              </Field>
              <Field label="Gider kategorisi">
                <select className="input-field" value={financeForm.categoryId} onChange={(e) => setFinanceForm({ ...financeForm, categoryId: Number(e.target.value) })} required>
                  {expenseCategories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
              </Field>
              <Field label="İşlem tarihi">
                <input className="input-field" type="date" value={financeForm.transactionDate} onChange={(e) => setFinanceForm({ ...financeForm, transactionDate: e.target.value })} required />
              </Field>
              <label className="block xl:col-span-2">
                <span className="field-label">Finans açıklaması</span>
                <input className="input-field" value={financeForm.description ?? ""} onChange={(e) => setFinanceForm({ ...financeForm, description: e.target.value })} />
              </label>
            </>
          )}
          <div className="rounded-2xl bg-amber-50 px-4 py-3">
            <div className="field-label">Ön izleme</div>
            <div className="font-black text-amber-900">{formatMoney(preview)}</div>
          </div>
          <button className="btn-primary xl:col-span-4" disabled={loading}>{editingId ? "Kaydet" : "Maliyet ekle"}</button>
        </form>
      </section>

      {postingId && (
        <section className="section-card">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h3 className="text-xl font-black">Finans gideri oluştur</h3>
              <p className="text-sm text-slate-500">Seçilen maliyet satırı finans raporuna gider olarak aktarılır.</p>
            </div>
            <button className="btn-secondary" onClick={cancelPosting}>Vazgeç</button>
          </div>
          <form onSubmit={submitPosting} className="form-grid">
            <Field label="Gider kategorisi">
              <select className="input-field" value={financeForm.categoryId} onChange={(e) => setFinanceForm({ ...financeForm, categoryId: Number(e.target.value) })} required>
                {expenseCategories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </Field>
            <Field label="Hesap">
              <select className="input-field" value={financeForm.accountId ?? ""} onChange={(e) => setFinanceForm({ ...financeForm, accountId: Number(e.target.value) || null })}>
                {accounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
              </select>
            </Field>
            <Field label="Ödeme yöntemi">
              <select className="input-field" value={financeForm.paymentMethodId ?? ""} onChange={(e) => setFinanceForm({ ...financeForm, paymentMethodId: Number(e.target.value) || null })}>
                {paymentMethods.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
              </select>
            </Field>
            <Field label="İşlem tarihi"><input className="input-field" type="date" value={financeForm.transactionDate} onChange={(e) => setFinanceForm({ ...financeForm, transactionDate: e.target.value })} required /></Field>
            <Field label="Açıklama"><input className="input-field" value={financeForm.description ?? ""} onChange={(e) => setFinanceForm({ ...financeForm, description: e.target.value })} /></Field>
            <button className="btn-success xl:col-span-4" disabled={loading}>Finansa aktar</button>
          </form>
        </section>
      )}

      <section className="section-card">
        <div className="mb-4 flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
          <div>
            <h3 className="text-xl font-black">Maliyet listesi</h3>
            <p className="text-sm text-slate-500">Gerçekleşen kalemleri finans giderine manuel aktarın. Aktarılan kayıtlar kilitlenir.</p>
          </div>
          <button className="btn-success" onClick={finalizeCosts} disabled={loading || costs.length === 0}>Maliyetleri finalize et</button>
        </div>
        {costs.length === 0 ? (
          <div className="empty-state">Henüz maliyet kalemi yok.</div>
        ) : (
          <div className="space-y-3">
            {costs.map((c) => {
              const categoryName = categories.find((x) => x.id === c.costCategoryId)?.name ?? "-";
              const posted = c.financialTransactionId != null;
              return (
                <div key={c.id} className="rounded-lg border border-stone-200 bg-white p-4">
                  <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-black text-slate-950">{c.name}</span>
                        <span className={posted ? "status-pill bg-emerald-100 text-emerald-800" : c.isEstimated ? "status-pill bg-amber-100 text-amber-800" : "status-pill bg-slate-100 text-slate-800"}>
                          {posted ? "Finansa aktarıldı" : c.isEstimated ? "Tahmini" : "Gerçekleşen"}
                        </span>
                      </div>
                      <div className="mt-2 grid grid-cols-2 gap-3 text-sm lg:grid-cols-5">
                        <Value label="Kategori" value={categoryName} />
                        <Value label="Tip" value={statusLabel(c.calculationType)} />
                        <Value label="Birim" value={formatMoney(c.unitCost)} />
                        <Value label="Adet" value={c.quantity} />
                        <Value label="Toplam" value={formatMoney(c.totalCost)} strong />
                      </div>
                      {c.description && <div className="mt-2 text-sm text-slate-500">{c.description}</div>}
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <button className="btn-secondary !px-3 !py-2" disabled={loading || posted} onClick={() => { setEditingId(c.id); setForm(toForm(c)); window.scrollTo({ top: 0, behavior: "smooth" }); }}>Düzenle</button>
                      <button className="rounded-2xl bg-red-50 px-3 py-2 text-sm font-bold text-red-700 disabled:opacity-60" disabled={loading || posted} onClick={() => remove(c)}>Sil</button>
                      <button className="btn-success !px-3 !py-2" disabled={loading || posted || c.isEstimated} onClick={() => startPosting(c)}>
                        {posted ? "Aktarıldı" : "Finansa aktar"}
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}

function Metric({ title, value }: { title: string; value: string | number }) {
  return <div className="metric-card"><div className="metric-label">{title}</div><div className="metric-value">{value}</div></div>;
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
