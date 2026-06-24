import { useEffect, useMemo, useState, type FormEvent, type ReactNode } from "react";
import { contactApi } from "../api/contactApi";
import { inventoryApi } from "../api/inventoryApi";
import { staffApi } from "../api/staffApi";
import type { ApiResponse } from "../types/api";
import { resolveApiError } from "../types/api";
import type { Contact } from "../types/contact";
import type { InventoryItem } from "../types/inventory";
import type { Employee, EmployeeRequest, EmployeeType } from "../types/staff";
import { SelectBox, type SelectBoxOption } from "../components/ui/SelectBox";
import { formatMoney } from "../utils";

const initialEmployee: EmployeeRequest = {
  fullName: "",
  roleName: "",
  employeeType: "FIXED",
  defaultDailyRate: 0,
  servicePoint: 0,
  phone: "",
  contactId: null,
  notes: ""
};

export function StaffPage() {
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [inventoryItems, setInventoryItems] = useState<InventoryItem[]>([]);
  const [contacts, setContacts] = useState<Contact[]>([]);
  const [employeeForm, setEmployeeForm] = useState<EmployeeRequest>(initialEmployee);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const load = async () => {
    const [employeeRes, inventoryRes, contactRes] = await Promise.all([
      staffApi.employees(),
      inventoryApi.items(),
      contactApi.list()
    ]);
    setEmployees((employeeRes.data as ApiResponse<Employee[]>).data);
    setInventoryItems((inventoryRes.data as ApiResponse<InventoryItem[]>).data);
    setContacts((contactRes.data as ApiResponse<Contact[]>).data);
  };

  useEffect(() => {
    load().catch((err) => setError(resolveApiError(err)));
  }, []);

  const fixedEmployees = employees.filter((employee) => employee.employeeType === "FIXED");
  const extraEmployees = employees.filter((employee) => employee.employeeType === "EXTRA");
  const fixedDailyCost = useMemo(() => fixedEmployees.reduce((sum, employee) => sum + Number(employee.defaultDailyRate || 0), 0), [fixedEmployees]);
  const extraDailyCost = useMemo(() => extraEmployees.reduce((sum, employee) => sum + Number(employee.defaultDailyRate || 0), 0), [extraEmployees]);
  const criticalStockCount = inventoryItems.filter((item) => item.belowMinimum).length;
  const contactOptions = useMemo<SelectBoxOption<number>[]>(() => contacts.map((contact) => ({
    value: contact.id,
    label: contact.name,
    description: [contact.contactType, contact.phone, contact.email].filter(Boolean).join(" • ") || undefined
  })), [contacts]);

  const saveEmployee = async (event: FormEvent) => {
    event.preventDefault();
    setLoading(true);
    setError("");
    try {
        const payload = {
        ...employeeForm,
        defaultDailyRate: Number(employeeForm.defaultDailyRate || 0),
        servicePoint: Number(employeeForm.servicePoint || 0),
        roleName: employeeForm.roleName || null,
        phone: employeeForm.phone || null,
        contactId: employeeForm.contactId ?? null,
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

  const editEmployee = (employee: Employee) => {
    setEditingId(employee.id);
    setEmployeeForm({
      fullName: employee.fullName,
      roleName: employee.roleName || "",
      employeeType: employee.employeeType,
      defaultDailyRate: employee.defaultDailyRate,
      servicePoint: employee.servicePoint,
      phone: employee.phone || "",
      contactId: employee.contactId ?? null,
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

  return (
    <div className="page-stack">
      

      <div className="page-heading">
        <div>
          <div className="eyebrow">Personel</div>
          <h2 className="page-title">Personel yönetimi</h2>
          <p className="page-subtitle">Çalışanları, günlük ücretleri ve etkinlik servis dağıtımında kullanılacak puanları yönetin.</p>
        </div>
      </div>

      {error && <p className="error-box">{error}</p>}

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
        <Metric title="Sabit personel" value={fixedEmployees.length} />
        <Metric title="Ek personel" value={extraEmployees.length} />
        <Metric title="Sabit ekip günlük baz" value={formatMoney(fixedDailyCost)} />
        <Metric title="Ek ekip günlük baz" value={formatMoney(extraDailyCost)} />
      </div>

      <section className="section-card">
        <div className="mb-4">
          <h3 className="text-xl font-black">Personel akış özeti</h3>
          <p className="text-sm text-slate-500">Servis hakedişleri artık etkinlik kapanışında seçili ekibe otomatik dağıtılır.</p>
        </div>
        <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
          <SummaryCard title="Hazır sabit ekip" value={fixedEmployees.filter((employee) => Number(employee.defaultDailyRate || 0) > 0).length} hint="Günlük maliyeti tanımlı çalışan" />
          <SummaryCard title="Hazır ek ekip" value={extraEmployees.filter((employee) => Number(employee.defaultDailyRate || 0) > 0).length} hint="Günlük maliyeti tanımlı çalışan" />
          <SummaryCard title="Kritik stok" value={criticalStockCount} hint="Minimum seviyenin altındaki ürünler" />
        </div>
      </section>

      <section className="section-card">
        <div className="mb-4 flex items-center justify-between">
          <h3 className="text-xl font-black">{editingId ? "Personeli düzenle" : "Personel ekle"}</h3>
          {editingId && <button className="btn-secondary" onClick={() => { setEditingId(null); setEmployeeForm(initialEmployee); }}>Vazgeç</button>}
        </div>
        <form onSubmit={saveEmployee} className="form-grid">
          <Field label="Ad soyad"><input className="input-field" value={employeeForm.fullName} onChange={(event) => setEmployeeForm({ ...employeeForm, fullName: event.target.value })} required /></Field>
          <Field label="Rol"><input className="input-field" value={employeeForm.roleName ?? ""} onChange={(event) => setEmployeeForm({ ...employeeForm, roleName: event.target.value })} /></Field>
          <Field label="Tip"><select className="input-field" value={employeeForm.employeeType} onChange={(event) => setEmployeeForm({ ...employeeForm, employeeType: event.target.value as EmployeeType })}><option value="FIXED">Sabit</option><option value="EXTRA">Ek personel</option></select></Field>
          <Field label="Günlük ücret"><input className="input-field" type="number" min="0" step="0.01" value={employeeForm.defaultDailyRate ?? 0} onChange={(event) => setEmployeeForm({ ...employeeForm, defaultDailyRate: Number(event.target.value) })} /></Field>
          <Field label="Servis puanı"><input className="input-field" type="number" min="0" step="0.01" value={employeeForm.servicePoint ?? 0} onChange={(event) => setEmployeeForm({ ...employeeForm, servicePoint: Number(event.target.value) })} /></Field>
          <div className="xl:col-span-2">
            {contacts.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-stone-200 bg-stone-50 px-4 py-3 text-sm text-slate-500">
                Henüz cari hesabı yok. Personeli daha sonra cariyle eşleştirebilirsiniz.
              </div>
            ) : (
              <SelectBox
                label="Bağlı Cari Hesap"
                value={employeeForm.contactId ?? ""}
                options={contactOptions}
                placeholder="Cari seçilmedi"
                searchable
                onChange={(value) => setEmployeeForm({ ...employeeForm, contactId: value })}
              />
            )}
          </div>
          <Field label="Telefon"><input className="input-field" value={employeeForm.phone ?? ""} onChange={(event) => setEmployeeForm({ ...employeeForm, phone: event.target.value })} /></Field>
          <label className="block xl:col-span-2"><span className="field-label">Not</span><input className="input-field" value={employeeForm.notes ?? ""} onChange={(event) => setEmployeeForm({ ...employeeForm, notes: event.target.value })} /></label>
          <button className="btn-primary xl:col-span-4" disabled={loading}>{editingId ? "Personeli kaydet" : "Personel ekle"}</button>
        </form>
      </section>

      <section className="section-card">
        <h3 className="mb-4 text-xl font-black">Personel listesi</h3>
        {employees.length === 0 ? <div className="empty-state">Henüz personel yok.</div> : (
          <div className="data-table-wrap"><table className="data-table"><thead><tr><th>Ad</th><th>Tip</th><th>Rol</th><th>Servis puanı</th><th>Günlük ücret</th><th>Cari</th><th>İşlem</th></tr></thead><tbody>
            {employees.map((employee) => <tr key={employee.id}><td className="font-bold">{employee.fullName}</td><td>{employee.employeeType === "FIXED" ? "Sabit" : "Ek"}</td><td>{employee.roleName || "-"}</td><td>{employee.servicePoint}</td><td>{formatMoney(employee.defaultDailyRate)}</td><td><span className="inline-flex rounded-full bg-stone-100 px-3 py-1 text-xs font-bold text-slate-700">{employee.contactName ? `Bağlı cari: ${employee.contactName}` : "Cari bağlı değil"}</span></td><td><div className="flex gap-2"><button className="btn-secondary !px-3 !py-2" onClick={() => editEmployee(employee)}>Düzenle</button><button className="rounded-2xl bg-red-50 px-3 py-2 text-sm font-bold text-red-700" onClick={() => deleteEmployee(employee)}>Sil</button></div></td></tr>)}
          </tbody></table></div>
        )}
      </section>
    </div>
  );
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return <label className="block"><span className="field-label">{label}</span>{children}</label>;
}

function Metric({ title, value }: { title: string; value: string | number }) {
  return <div className="metric-card"><div className="metric-label">{title}</div><div className="metric-value">{value}</div></div>;
}

function SummaryCard({ title, value, hint }: { title: string; value: string | number; hint: string }) {
  return <div className="rounded-3xl border border-stone-200 bg-white p-4"><div className="font-black text-slate-950">{title}</div><div className="mt-2 text-2xl font-black text-slate-950">{value}</div><div className="mt-1 text-sm text-slate-500">{hint}</div></div>;
}
