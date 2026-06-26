import { useEffect, useMemo, useState, type FormEvent, type ReactNode } from "react";
import { contactApi } from "../api/contactApi";
import { staffApi } from "../api/staffApi";
import { SelectBox, type SelectBoxOption } from "../components/ui/SelectBox";
import type { ApiResponse } from "../types/api";
import { resolveApiError } from "../types/api";
import type { Contact } from "../types/contact";
import type { Employee, EmployeeRequest, EmployeeType } from "../types/staff";
import { formatMoney } from "../utils";

const initialEmployee: EmployeeRequest = {
  fullName: "",
  roleName: "",
  employeeType: "FIXED",
  defaultDailyRate: 0,
  servicePoint: 0,
  phone: "",
  contactId: null,
  notes: "",
};

type StaffTab = "all" | "fixed" | "extra" | "withoutContact";

const staffTabs: Array<{ value: StaffTab; label: string; description: string }> = [
  {
    value: "all",
    label: "Tüm Personel",
    description: "Sabit ve ek ekip",
  },
  {
    value: "fixed",
    label: "Sabit Ekip",
    description: "Düzenli çalışanlar",
  },
  {
    value: "extra",
    label: "Ek Personel",
    description: "Etkinlik bazlı çalışanlar",
  },
  {
    value: "withoutContact",
    label: "Cari Eksik",
    description: "Cari bağlantısı olmayanlar",
  },
];

export function StaffPage() {
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [contacts, setContacts] = useState<Contact[]>([]);
  const [employeeForm, setEmployeeForm] = useState<EmployeeRequest>(initialEmployee);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [activeTab, setActiveTab] = useState<StaffTab>("all");
  const [search, setSearch] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const load = async () => {
    const [employeeRes, contactRes] = await Promise.all([
      staffApi.employees(),
      contactApi.list(),
    ]);

    setEmployees((employeeRes.data as ApiResponse<Employee[]>).data ?? []);
    setContacts((contactRes.data as ApiResponse<Contact[]>).data ?? []);
  };

  useEffect(() => {
    load().catch((err) => setError(resolveApiError(err)));
  }, []);

  const fixedEmployees = useMemo(
    () => employees.filter((employee) => employee.employeeType === "FIXED"),
    [employees]
  );

  const extraEmployees = useMemo(
    () => employees.filter((employee) => employee.employeeType === "EXTRA"),
    [employees]
  );

  const withoutContactEmployees = useMemo(
    () => employees.filter((employee) => !employee.contactId),
    [employees]
  );

  const fixedDailyCost = useMemo(
    () => fixedEmployees.reduce((sum, employee) => sum + Number(employee.defaultDailyRate || 0), 0),
    [fixedEmployees]
  );

  const extraDailyCost = useMemo(
    () => extraEmployees.reduce((sum, employee) => sum + Number(employee.defaultDailyRate || 0), 0),
    [extraEmployees]
  );

  const totalServicePoint = useMemo(
    () => employees.reduce((sum, employee) => sum + Number(employee.servicePoint || 0), 0),
    [employees]
  );

  const contactOptions = useMemo<SelectBoxOption<number>[]>(
    () =>
      contacts.map((contact) => ({
        value: contact.id,
        label: contact.name,
        description:
          [contactTypeLabel(contact.contactType), contact.phone, contact.email]
            .filter(Boolean)
            .join(" • ") || undefined,
      })),
    [contacts]
  );

  const filteredEmployees = useMemo(() => {
    const normalizedSearch = search.trim().toLocaleLowerCase("tr-TR");

    return employees
      .filter((employee) => {
        if (activeTab === "fixed") return employee.employeeType === "FIXED";
        if (activeTab === "extra") return employee.employeeType === "EXTRA";
        if (activeTab === "withoutContact") return !employee.contactId;
        return true;
      })
      .filter((employee) => {
        if (!normalizedSearch) return true;

        const searchText = [
          employee.fullName,
          employee.roleName,
          employee.phone,
          employee.contactName,
          employee.employeeType,
        ]
          .filter(Boolean)
          .join(" ")
          .toLocaleLowerCase("tr-TR");

        return searchText.includes(normalizedSearch);
      });
  }, [activeTab, employees, search]);

  const resetForm = () => {
    setEditingId(null);
    setEmployeeForm(initialEmployee);
  };

  const saveEmployee = async (event: FormEvent) => {
    event.preventDefault();

    setLoading(true);
    setError("");

    try {
      const payload: EmployeeRequest = {
        ...employeeForm,
        fullName: employeeForm.fullName.trim(),
        roleName: employeeForm.roleName?.trim() || null,
        employeeType: employeeForm.employeeType,
        defaultDailyRate: Number(employeeForm.defaultDailyRate || 0),
        servicePoint: Number(employeeForm.servicePoint || 0),
        phone: employeeForm.phone?.trim() || null,
        contactId: employeeForm.contactId ?? null,
        notes: employeeForm.notes?.trim() || null,
      };

      if (editingId) {
        await staffApi.updateEmployee(editingId, payload);
      } else {
        await staffApi.createEmployee(payload);
      }

      resetForm();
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
      notes: employee.notes || "",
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
    <div className="space-y-5">
      <section className="rounded-[2rem] bg-white p-6 shadow-sm">
        <div className="flex flex-col gap-5 lg:flex-row lg:items-start lg:justify-between">
          <div>
            <p className="text-xs font-black uppercase tracking-[0.3em] text-orange-500">Personel</p>
            <h1 className="mt-2 text-3xl font-black text-slate-950">Ekip ve Servis Hakedişi Hazırlığı</h1>
            <p className="mt-1 max-w-3xl text-sm font-semibold text-slate-500">
              Personelleri, günlük ücretleri, servis puanlarını ve cari bağlantılarını yönetin.
              Servis hakedişi ödemeleri etkinlik kapanışında belge modeliyle ilerler.
            </p>
          </div>

          <div className="rounded-3xl border border-orange-200 bg-orange-50 p-4 text-sm font-semibold text-orange-900 lg:w-80">
            <div className="font-black">Önemli not</div>
            <p className="mt-1">
              Buradan ödeme yapılmaz. Personel servis hakedişi, etkinlik kapanışında kesinleşir ve ilgili cari hesaba borç belgesi olarak yansır.
            </p>
          </div>
        </div>
      </section>

      {error && <p className="error-box">{error}</p>}

      <section className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        <Metric title="Sabit personel" value={fixedEmployees.length} hint="Düzenli çalışan sayısı" />
        <Metric title="Ek personel" value={extraEmployees.length} hint="Etkinlik bazlı çalışan sayısı" />
        <Metric title="Günlük ekip maliyeti" value={formatMoney(fixedDailyCost + extraDailyCost)} hint="Tanımlı günlük ücret toplamı" />
        <Metric title="Toplam servis puanı" value={totalServicePoint} hint="Hakediş dağıtımında kullanılır" />
      </section>

      <section className="grid gap-5 xl:grid-cols-[420px_1fr]">
        <div className="rounded-[2rem] bg-white p-6 shadow-sm">
          <div className="mb-5 flex items-start justify-between gap-3">
            <div>
              <h2 className="text-xl font-black text-slate-950">
                {editingId ? "Personeli Düzenle" : "Yeni Personel"}
              </h2>
              <p className="mt-1 text-sm font-semibold text-slate-500">
                Personelin görevini, günlük ücretini, servis puanını ve cari hesabını tanımlayın.
              </p>
            </div>

            {editingId && (
              <button type="button" className="btn-secondary !px-4 !py-2" onClick={resetForm}>
                Vazgeç
              </button>
            )}
          </div>

          <form onSubmit={saveEmployee} className="space-y-4">
            <Field label="Ad soyad">
              <input
                className="input-field"
                value={employeeForm.fullName}
                onChange={(event) => setEmployeeForm({ ...employeeForm, fullName: event.target.value })}
                placeholder="Örn. Mehmet Yılmaz"
                required
              />
            </Field>

            <Field label="Görev / rol">
              <input
                className="input-field"
                value={employeeForm.roleName ?? ""}
                onChange={(event) => setEmployeeForm({ ...employeeForm, roleName: event.target.value })}
                placeholder="Örn. Garson, teknik, mutfak"
              />
            </Field>

            <div className="grid gap-4 md:grid-cols-2">
              <Field label="Personel tipi">
                <select
                  className="input-field"
                  value={employeeForm.employeeType}
                  onChange={(event) =>
                    setEmployeeForm({
                      ...employeeForm,
                      employeeType: event.target.value as EmployeeType,
                    })
                  }
                >
                  <option value="FIXED">Sabit personel</option>
                  <option value="EXTRA">Ek personel</option>
                </select>
              </Field>

              <Field label="Telefon">
                <input
                  className="input-field"
                  value={employeeForm.phone ?? ""}
                  onChange={(event) => setEmployeeForm({ ...employeeForm, phone: event.target.value })}
                  placeholder="05xx..."
                />
              </Field>
            </div>

            <div className="grid gap-4 md:grid-cols-2">
              <Field label="Günlük ücret">
                <input
                  className="input-field"
                  type="number"
                  min="0"
                  step="0.01"
                  value={employeeForm.defaultDailyRate ?? 0}
                  onChange={(event) =>
                    setEmployeeForm({
                      ...employeeForm,
                      defaultDailyRate: Number(event.target.value),
                    })
                  }
                />
              </Field>

              <Field label="Servis puanı">
                <input
                  className="input-field"
                  type="number"
                  min="0"
                  step="0.01"
                  value={employeeForm.servicePoint ?? 0}
                  onChange={(event) =>
                    setEmployeeForm({
                      ...employeeForm,
                      servicePoint: Number(event.target.value),
                    })
                  }
                />
              </Field>
            </div>

            <div>
              {contacts.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-stone-300 bg-stone-50 px-4 py-4 text-sm font-semibold text-slate-500">
                  Henüz cari hesabı yok. Personeli şimdi kaydedip cari bağlantısını daha sonra ekleyebilirsiniz.
                </div>
              ) : (
                <div>
                  <SelectBox
                    label="Bağlı cari hesap"
                    value={employeeForm.contactId ?? ""}
                    options={contactOptions}
                    placeholder="Cari seçilmedi"
                    searchable
                    onChange={(value) =>
                      setEmployeeForm({
                        ...employeeForm,
                        contactId: value,
                      })
                    }
                  />

                  {employeeForm.contactId && (
                    <button
                      type="button"
                      className="mt-2 text-xs font-black text-red-600"
                      onClick={() => setEmployeeForm({ ...employeeForm, contactId: null })}
                    >
                      Cari bağlantısını kaldır
                    </button>
                  )}
                </div>
              )}
            </div>

            <Field label="Not">
              <textarea
                className="input-field min-h-24"
                value={employeeForm.notes ?? ""}
                onChange={(event) => setEmployeeForm({ ...employeeForm, notes: event.target.value })}
                placeholder="Personel ile ilgili kısa not..."
              />
            </Field>

            <button className="btn-primary w-full" disabled={loading}>
              {loading ? "Kaydediliyor..." : editingId ? "Personeli Kaydet" : "Personel Ekle"}
            </button>
          </form>
        </div>

        <div className="rounded-[2rem] bg-white p-6 shadow-sm">
          <div className="flex flex-col gap-4 xl:flex-row xl:items-start xl:justify-between">
            <div>
              <h2 className="text-xl font-black text-slate-950">Personel Listesi</h2>
              <p className="mt-1 text-sm font-semibold text-slate-500">
                Cari bağlantısı eksik olan personeller, servis hakedişi belge akışında sorun yaşamamak için eşleştirilmelidir.
              </p>
            </div>

            <div className="w-full xl:w-80">
              <input
                className="input-field"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Personel ara..."
              />
            </div>
          </div>

          <div className="mt-5 grid gap-2 md:grid-cols-2 xl:grid-cols-4">
            {staffTabs.map((tab) => (
              <button
                key={tab.value}
                type="button"
                onClick={() => setActiveTab(tab.value)}
                className={
                  activeTab === tab.value
                    ? "rounded-3xl bg-slate-950 p-4 text-left text-white"
                    : "rounded-3xl border border-stone-200 bg-white p-4 text-left text-slate-700 transition hover:bg-stone-50"
                }
              >
                <div className="text-sm font-black">{tab.label}</div>
                <div
                  className={
                    activeTab === tab.value
                      ? "mt-1 text-xs font-semibold text-slate-300"
                      : "mt-1 text-xs font-semibold text-slate-500"
                  }
                >
                  {tab.description}
                </div>
              </button>
            ))}
          </div>

          <div className="mt-5">
            {filteredEmployees.length === 0 ? (
              <EmptyState text="Bu filtreye uygun personel yok." />
            ) : (
              <div className="grid gap-3">
                {filteredEmployees.map((employee) => (
                  <EmployeeCard
                    key={employee.id}
                    employee={employee}
                    onEdit={() => editEmployee(employee)}
                    onDelete={() => void deleteEmployee(employee)}
                  />
                ))}
              </div>
            )}
          </div>
        </div>
      </section>

      <section className="grid gap-4 xl:grid-cols-3">
        <InfoPanel
          title="Cari bağlantısı"
          description="Personel servis hakedişi kesinleştiğinde, bağlı cari hesaba borç belgesi oluşturulur."
          value={`${employees.length - withoutContactEmployees.length}/${employees.length || 0}`}
          hint="Cari bağlantısı tamamlanan personel"
        />

        <InfoPanel
          title="Günlük ücret"
          description="Günlük ücret, etkinlik kurulumunda personel maliyet planına yansır."
          value={formatMoney(fixedDailyCost + extraDailyCost)}
          hint="Sabit + ek personel toplamı"
        />

        <InfoPanel
          title="Servis puanı"
          description="Servis havuzu, kapanışta seçili personelin servis puanlarına göre dağıtılır."
          value={totalServicePoint}
          hint="Tüm personel servis puanı toplamı"
        />
      </section>
    </div>
  );
}

function EmployeeCard({
  employee,
  onEdit,
  onDelete,
}: {
  employee: Employee;
  onEdit: () => void;
  onDelete: () => void;
}) {
  return (
    <div className="rounded-3xl border border-stone-200 bg-white p-4">
      <div className="flex flex-col gap-4 xl:flex-row xl:items-center xl:justify-between">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-base font-black text-slate-950">{employee.fullName}</h3>
            <span
              className={
                employee.employeeType === "FIXED"
                  ? "rounded-full bg-blue-50 px-3 py-1 text-xs font-black text-blue-700"
                  : "rounded-full bg-purple-50 px-3 py-1 text-xs font-black text-purple-700"
              }
            >
              {employee.employeeType === "FIXED" ? "Sabit" : "Ek personel"}
            </span>
            <span
              className={
                employee.contactId
                  ? "rounded-full bg-emerald-50 px-3 py-1 text-xs font-black text-emerald-700"
                  : "rounded-full bg-amber-50 px-3 py-1 text-xs font-black text-amber-700"
              }
            >
              {employee.contactName ? `Cari: ${employee.contactName}` : "Cari bağlantısı yok"}
            </span>
          </div>

          <div className="mt-2 flex flex-wrap gap-x-5 gap-y-1 text-sm font-semibold text-slate-500">
            <span>Rol: {employee.roleName || "-"}</span>
            <span>Telefon: {employee.phone || "-"}</span>
            <span>Günlük ücret: {formatMoney(employee.defaultDailyRate)}</span>
            <span>Servis puanı: {employee.servicePoint || 0}</span>
          </div>

          {employee.notes && (
            <p className="mt-2 text-sm font-semibold text-slate-500">{employee.notes}</p>
          )}
        </div>

        <div className="flex shrink-0 gap-2">
          <button type="button" className="btn-secondary !px-4 !py-2" onClick={onEdit}>
            Düzenle
          </button>
          <button
            type="button"
            className="rounded-2xl bg-red-50 px-4 py-2 text-sm font-black text-red-700 transition hover:bg-red-100"
            onClick={onDelete}
          >
            Sil
          </button>
        </div>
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

function Metric({
  title,
  value,
  hint,
}: {
  title: string;
  value: string | number;
  hint?: string;
}) {
  return (
    <div className="rounded-[2rem] bg-white p-5 shadow-sm">
      <div className="text-xs font-black uppercase tracking-[0.2em] text-slate-400">{title}</div>
      <div className="mt-3 text-2xl font-black text-slate-950">{value}</div>
      {hint && <div className="mt-1 text-sm font-semibold text-slate-500">{hint}</div>}
    </div>
  );
}

function InfoPanel({
  title,
  description,
  value,
  hint,
}: {
  title: string;
  description: string;
  value: string | number;
  hint: string;
}) {
  return (
    <div className="rounded-[2rem] bg-white p-5 shadow-sm">
      <div className="text-sm font-black text-slate-950">{title}</div>
      <p className="mt-1 min-h-10 text-sm font-semibold text-slate-500">{description}</p>
      <div className="mt-4 text-2xl font-black text-slate-950">{value}</div>
      <div className="mt-1 text-xs font-bold text-slate-400">{hint}</div>
    </div>
  );
}

function EmptyState({ text }: { text: string }) {
  return (
    <div className="rounded-3xl border border-dashed border-stone-300 bg-stone-50 p-8 text-center text-sm font-bold text-slate-500">
      {text}
    </div>
  );
}

function contactTypeLabel(type?: string | null) {
  switch (type) {
    case "CUSTOMER":
      return "Müşteri";
    case "SUPPLIER":
      return "Tedarikçi";
    case "ARTIST":
      return "Sanatçı";
    case "EMPLOYEE":
      return "Personel";
    case "OTHER":
      return "Diğer";
    default:
      return "";
  }
}