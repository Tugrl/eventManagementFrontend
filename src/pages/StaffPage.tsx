import { useEffect, useMemo, useState, type FormEvent, type ReactNode } from "react";
import { eventApi } from "../api/eventApi";
import { financeApi } from "../api/financeApi";
import { staffApi } from "../api/staffApi";
import type { ApiResponse } from "../types/api";
import { resolveApiError } from "../types/api";
import type { EventItem } from "../types/event";
import type { FinancialAccount, FinancialCategory, PaymentMethod } from "../types/finance";
import type { Employee, EmployeeRequest, EmployeeType, ServicePayout, ServicePayoutRequest } from "../types/staff";
import { formatMoney } from "../utils";

const today = () => new Date().toISOString().slice(0, 10);

const initialEmployee: EmployeeRequest = { fullName: "", roleName: "", employeeType: "FIXED", defaultDailyRate: 0, servicePoint: 0, phone: "", notes: "" };
const initialPayout: ServicePayoutRequest = { payoutDate: today(), totalServiceAmount: 0, eventId: null, notes: "", items: [] };

export function StaffPage() {
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [events, setEvents] = useState<EventItem[]>([]);
  const [payouts, setPayouts] = useState<ServicePayout[]>([]);
  const [accounts, setAccounts] = useState<FinancialAccount[]>([]);
  const [paymentMethods, setPaymentMethods] = useState<PaymentMethod[]>([]);
  const [expenseCategories, setExpenseCategories] = useState<FinancialCategory[]>([]);
  const [employeeForm, setEmployeeForm] = useState<EmployeeRequest>(initialEmployee);
  const [payoutForm, setPayoutForm] = useState<ServicePayoutRequest>(initialPayout);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [editingPayoutId, setEditingPayoutId] = useState<number | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const load = async () => {
    const [employeeRes, eventRes, payoutRes, accountRes, paymentRes, categoryRes] = await Promise.all([
      staffApi.employees(),
      eventApi.list(),
      staffApi.payouts(),
      financeApi.accounts(),
      financeApi.paymentMethods(),
      financeApi.categories("EXPENSE")
    ]);
    const employeeRows = (employeeRes.data as ApiResponse<Employee[]>).data;
    const accountRows = (accountRes.data as ApiResponse<FinancialAccount[]>).data;
    const paymentRows = (paymentRes.data as ApiResponse<PaymentMethod[]>).data;
    const categoryRows = (categoryRes.data as ApiResponse<FinancialCategory[]>).data;
    setEmployees(employeeRows);
    setEvents((eventRes.data as ApiResponse<EventItem[]>).data);
    setPayouts((payoutRes.data as ApiResponse<ServicePayout[]>).data);
    setAccounts(accountRows);
    setPaymentMethods(paymentRows);
    setExpenseCategories(categoryRows);
    setPayoutForm((prev) => ({
      ...prev,
      accountId: prev.accountId || accountRows[0]?.id || null,
      paymentMethodId: prev.paymentMethodId || paymentRows[0]?.id || null,
      categoryId: prev.categoryId || categoryRows[0]?.id || null,
      items: prev.items.filter((item) => employeeRows.some((employee) => employee.id === item.employeeId))
    }));
  };

  useEffect(() => {
    load().catch((err) => setError(resolveApiError(err)));
  }, []);

  const selectedEmployees = useMemo(
    () => payoutForm.items.map((item) => ({ ...item, employee: employees.find((employee) => employee.id === item.employeeId) })).filter((item) => item.employee),
    [employees, payoutForm.items]
  );
  const totalPoints = useMemo(() => payoutForm.items.reduce((sum, item) => sum + Number(item.points || 0), 0), [payoutForm.items]);
  const amountPerPoint = totalPoints > 0 ? Number(payoutForm.totalServiceAmount || 0) / totalPoints : 0;
  const fixedEmployees = employees.filter((employee) => employee.employeeType === "FIXED");
  const extraEmployees = employees.filter((employee) => employee.employeeType === "EXTRA");

  const saveEmployee = async (e: FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError("");
    try {
      const payload = {
        ...employeeForm,
        defaultDailyRate: Number(employeeForm.defaultDailyRate || 0),
        servicePoint: Number(employeeForm.servicePoint || 0),
        roleName: employeeForm.roleName || null,
        phone: employeeForm.phone || null,
        notes: employeeForm.notes || null
      };
      if (editingId) await staffApi.updateEmployee(editingId, payload);
      else await staffApi.createEmployee(payload);
      setEmployeeForm(initialEmployee);
      setEditingId(null);
      await load();
    } catch (err) {
      setError(resolveApiError(err));
    } finally {
      setLoading(false);
    }
  };

  const savePayout = async (e: FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError("");
    try {
      const payload = {
        ...payoutForm,
        totalServiceAmount: Number(payoutForm.totalServiceAmount || 0),
        eventId: payoutForm.eventId || null,
        accountId: payoutForm.accountId || null,
        paymentMethodId: payoutForm.paymentMethodId || null,
        categoryId: payoutForm.categoryId || null,
        notes: payoutForm.notes || null,
        items: payoutForm.items.filter((item) => Number(item.points || 0) > 0).map((item) => ({ employeeId: item.employeeId, points: Number(item.points || 0) }))
      };
      if (editingPayoutId) await staffApi.updatePayout(editingPayoutId, payload);
      else await staffApi.createPayout(payload);
      resetPayoutForm();
      await load();
    } catch (err) {
      setError(resolveApiError(err));
    } finally {
      setLoading(false);
    }
  };

  const editEmployee = (employee: Employee) => {
    setEditingId(employee.id);
    setEmployeeForm({
      fullName: employee.fullName,
      roleName: employee.roleName || "",
      employeeType: employee.employeeType,
      defaultDailyRate: employee.defaultDailyRate,
      servicePoint: employee.servicePoint,
      phone: employee.phone || "",
      notes: employee.notes || ""
    });
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const deleteEmployee = async (employee: Employee) => {
    if (!window.confirm(`${employee.fullName} silinsin mi?`)) return;
    setError("");
    try {
      await staffApi.deleteEmployee(employee.id);
      await load();
    } catch (err) {
      setError(resolveApiError(err));
    }
  };

  const toggleEmployeeForPayout = (employee: Employee) => {
    const exists = payoutForm.items.some((item) => item.employeeId === employee.id);
    setPayoutForm((prev) => ({
      ...prev,
      items: exists
        ? prev.items.filter((item) => item.employeeId !== employee.id)
        : [...prev.items, { employeeId: employee.id, points: employee.servicePoint }]
    }));
  };

  const updatePayoutPoint = (employeeId: number, points: number) => {
    setPayoutForm((prev) => ({
      ...prev,
      items: prev.items.map((item) => item.employeeId === employeeId ? { ...item, points } : item)
    }));
  };

  const resetPayoutForm = () => {
    setEditingPayoutId(null);
    setPayoutForm({
      ...initialPayout,
      accountId: accounts[0]?.id || null,
      paymentMethodId: paymentMethods[0]?.id || null,
      categoryId: expenseCategories[0]?.id || null,
      items: []
    });
  };

  const editPayout = (payout: ServicePayout) => {
    setEditingPayoutId(payout.id);
    setPayoutForm({
      payoutDate: payout.payoutDate,
      eventId: payout.eventId,
      accountId: accounts[0]?.id || null,
      paymentMethodId: paymentMethods[0]?.id || null,
      categoryId: expenseCategories[0]?.id || null,
      totalServiceAmount: payout.totalServiceAmount,
      notes: payout.notes || "",
      items: payout.items.map((item) => ({ employeeId: item.employeeId, points: item.points }))
    });
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const deletePayout = async (payout: ServicePayout) => {
    if (!window.confirm(`${payout.payoutDate} tarihli hakediş silinsin mi?`)) return;
    setError("");
    try {
      await staffApi.deletePayout(payout.id);
      if (editingPayoutId === payout.id) resetPayoutForm();
      await load();
    } catch (err) {
      setError(resolveApiError(err));
    }
  };

  return (
    <div className="page-stack">
      <div className="page-heading">
        <div>
          <div className="eyebrow">Personel</div>
          <h2 className="page-title">Personel ve servis hakedişi</h2>
          <p className="page-subtitle">Hakedişte yalnızca o işte çalışan personeli seçin. Sistem artık herkesi otomatik dahil etmez.</p>
        </div>
      </div>

      {error && <p className="error-box">{error}</p>}

      <section className="section-card">
        <div className="mb-4 flex items-center justify-between">
          <h3 className="text-xl font-black">{editingId ? "Personeli düzenle" : "Personel ekle"}</h3>
          {editingId && <button className="btn-secondary" onClick={() => { setEditingId(null); setEmployeeForm(initialEmployee); }}>Vazgeç</button>}
        </div>
        <form onSubmit={saveEmployee} className="form-grid">
          <Field label="Ad soyad"><input className="input-field" value={employeeForm.fullName} onChange={(e) => setEmployeeForm({ ...employeeForm, fullName: e.target.value })} required /></Field>
          <Field label="Rol"><input className="input-field" value={employeeForm.roleName ?? ""} onChange={(e) => setEmployeeForm({ ...employeeForm, roleName: e.target.value })} /></Field>
          <Field label="Tip"><select className="input-field" value={employeeForm.employeeType} onChange={(e) => setEmployeeForm({ ...employeeForm, employeeType: e.target.value as EmployeeType })}><option value="FIXED">Sabit</option><option value="EXTRA">Ek personel</option></select></Field>
          <Field label="Günlük ücret"><input className="input-field" type="number" step="0.01" value={employeeForm.defaultDailyRate ?? 0} onChange={(e) => setEmployeeForm({ ...employeeForm, defaultDailyRate: Number(e.target.value) })} /></Field>
          <Field label="Servis puanı"><input className="input-field" type="number" step="0.01" value={employeeForm.servicePoint ?? 0} onChange={(e) => setEmployeeForm({ ...employeeForm, servicePoint: Number(e.target.value) })} /></Field>
          <Field label="Telefon"><input className="input-field" value={employeeForm.phone ?? ""} onChange={(e) => setEmployeeForm({ ...employeeForm, phone: e.target.value })} /></Field>
          <label className="block xl:col-span-2"><span className="field-label">Not</span><input className="input-field" value={employeeForm.notes ?? ""} onChange={(e) => setEmployeeForm({ ...employeeForm, notes: e.target.value })} /></label>
          <button className="btn-primary xl:col-span-4" disabled={loading}>{editingId ? "Personeli kaydet" : "Personel ekle"}</button>
        </form>
      </section>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-[1fr_460px]">
        <section className="section-card">
          <h3 className="mb-4 text-xl font-black">Personel listesi</h3>
          {employees.length === 0 ? <div className="empty-state">Henüz personel yok.</div> : (
            <div className="data-table-wrap"><table className="data-table"><thead><tr><th>Ad</th><th>Tip</th><th>Rol</th><th>Puan</th><th>Ücret</th><th>İşlem</th></tr></thead><tbody>
              {employees.map((employee) => <tr key={employee.id}><td className="font-bold">{employee.fullName}</td><td>{employee.employeeType === "FIXED" ? "Sabit" : "Ek"}</td><td>{employee.roleName || "-"}</td><td>{employee.servicePoint}</td><td>{formatMoney(employee.defaultDailyRate)}</td><td><div className="flex gap-2"><button className="btn-secondary !px-3 !py-2" onClick={() => editEmployee(employee)}>Düzenle</button><button className="rounded-2xl bg-red-50 px-3 py-2 text-sm font-bold text-red-700" onClick={() => deleteEmployee(employee)}>Sil</button></div></td></tr>)}
            </tbody></table></div>
          )}
        </section>

        <section className="section-card">
          <h3 className="mb-4 text-xl font-black">Servis hakedişi</h3>
          {editingPayoutId && <div className="mb-4 flex items-center justify-between rounded-2xl bg-amber-50 p-3"><span className="text-sm font-bold text-amber-900">Hakediş düzenleniyor</span><button className="btn-secondary !px-3 !py-2" onClick={resetPayoutForm}>Vazgeç</button></div>}
          <form onSubmit={savePayout} className="space-y-4">
            <Field label="Tarih"><input className="input-field" type="date" value={payoutForm.payoutDate} onChange={(e) => setPayoutForm({ ...payoutForm, payoutDate: e.target.value })} /></Field>
            <Field label="Servis tutarı"><input className="input-field" type="number" step="0.01" value={payoutForm.totalServiceAmount} onChange={(e) => setPayoutForm({ ...payoutForm, totalServiceAmount: Number(e.target.value) })} required /></Field>
            <Field label="Etkinlik"><select className="input-field" value={payoutForm.eventId ?? ""} onChange={(e) => setPayoutForm({ ...payoutForm, eventId: Number(e.target.value) || null })}><option value="">Bağlama</option>{events.map((event) => <option key={event.id} value={event.id}>{event.title}</option>)}</select></Field>
            <Field label="Kasa / hesap"><select className="input-field" value={payoutForm.accountId ?? ""} onChange={(e) => setPayoutForm({ ...payoutForm, accountId: Number(e.target.value) || null })} required>{accounts.map((account) => <option key={account.id} value={account.id}>{account.name}</option>)}</select></Field>
            <Field label="Ödeme yöntemi"><select className="input-field" value={payoutForm.paymentMethodId ?? ""} onChange={(e) => setPayoutForm({ ...payoutForm, paymentMethodId: Number(e.target.value) || null })}>{paymentMethods.map((method) => <option key={method.id} value={method.id}>{method.name}</option>)}</select></Field>
            <Field label="Gider kategorisi"><select className="input-field" value={payoutForm.categoryId ?? ""} onChange={(e) => setPayoutForm({ ...payoutForm, categoryId: Number(e.target.value) || null })} required>{expenseCategories.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}</select></Field>

            <div className="space-y-3 rounded-2xl border border-stone-200 bg-stone-50 p-3">
              <div>
                <div className="field-label">Katılan sabit personel</div>
                <div className="mt-2 flex flex-wrap gap-2">
                  {fixedEmployees.map((employee) => (
                    <button key={employee.id} type="button" className={chipClass(payoutForm.items.some((item) => item.employeeId === employee.id))} onClick={() => toggleEmployeeForPayout(employee)}>
                      {employee.fullName}
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <div className="field-label">Katılan ek personel</div>
                <div className="mt-2 flex flex-wrap gap-2">
                  {extraEmployees.map((employee) => (
                    <button key={employee.id} type="button" className={chipClass(payoutForm.items.some((item) => item.employeeId === employee.id))} onClick={() => toggleEmployeeForPayout(employee)}>
                      {employee.fullName}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="rounded-2xl bg-stone-50 p-3"><div className="field-label">Puan başı</div><div className="text-lg font-black">{formatMoney(amountPerPoint)}</div></div>

            <div className="space-y-2">
              {selectedEmployees.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-stone-300 px-4 py-5 text-sm text-slate-500">Önce hakedişe katılan personeli seçin.</div>
              ) : (
                selectedEmployees.map(({ employeeId, points, employee }) => employee ? (
                  <label key={employeeId} className="grid grid-cols-[1fr_90px] items-center gap-2 rounded-2xl border border-stone-200 bg-white p-3">
                    <span className="text-sm font-bold">{employee.fullName}</span>
                    <input className="input-field !px-3 !py-2" type="number" step="0.01" value={points} onChange={(e) => updatePayoutPoint(employeeId, Number(e.target.value))} />
                  </label>
                ) : null)
              )}
            </div>
            <Field label="Not"><input className="input-field" value={payoutForm.notes ?? ""} onChange={(e) => setPayoutForm({ ...payoutForm, notes: e.target.value })} /></Field>
            <button className="btn-success w-full" disabled={loading || selectedEmployees.length === 0}>{editingPayoutId ? "Hakedişi güncelle" : "Hakedişi kaydet"}</button>
          </form>
        </section>
      </div>

      <section className="section-card">
        <h3 className="mb-4 text-xl font-black">Hakediş geçmişi</h3>
        {payouts.length === 0 ? <div className="empty-state">Hakediş kaydı yok.</div> : <div className="space-y-3">{payouts.map((payout) => <div key={payout.id} className="rounded-2xl border border-stone-200 bg-white p-4"><div className="flex justify-between gap-3"><div><div className="font-black">{payout.payoutDate}</div><div className="text-sm text-slate-500">Puan: {payout.totalPoints} / Puan başı: {formatMoney(payout.amountPerPoint)}</div></div><div className="text-right"><div className="font-black">{formatMoney(payout.totalServiceAmount)}</div><div className="mt-2 flex justify-end gap-2"><button className="btn-secondary !px-3 !py-2" onClick={() => editPayout(payout)}>Düzenle</button><button className="rounded-2xl bg-red-50 px-3 py-2 text-sm font-bold text-red-700" onClick={() => deletePayout(payout)}>Sil</button></div></div></div><div className="mt-3 grid grid-cols-1 gap-2 md:grid-cols-2 xl:grid-cols-3">{payout.items.map((item) => <div key={item.employeeId} className="rounded-xl bg-stone-50 px-3 py-2 text-sm"><span className="font-bold">{item.employeeName}</span> - {formatMoney(item.payoutAmount)}</div>)}</div></div>)}</div>}
      </section>
    </div>
  );
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return <label className="block"><span className="field-label">{label}</span>{children}</label>;
}

function chipClass(active: boolean) {
  return active
    ? "rounded-2xl bg-slate-950 px-3 py-2 text-sm font-bold text-white"
    : "rounded-2xl border border-stone-200 bg-white px-3 py-2 text-sm font-bold text-slate-700";
}
