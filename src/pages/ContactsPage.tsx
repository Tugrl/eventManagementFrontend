import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { contactApi } from "../api/contactApi";
import { financeApi } from "../api/financeApi";
import { eventApi } from "../api/eventApi";
import type { ApiResponse } from "../types/api";
import { resolveApiError } from "../types/api";
import type { Contact, ContactMovement, ContactMovementRequest, ContactMovementType, ContactRequest, ContactType } from "../types/contact";
import type { EventItem } from "../types/event";
import type { FinancialAccount, FinancialCategory, PaymentMethod, RevenueChannel } from "../types/finance";
import { formatMoney } from "../utils";

const today = () => new Date().toISOString().slice(0, 10);

const contactTypes: { value: ContactType; label: string }[] = [
  { value: "CUSTOMER", label: "Müşteri" },
  { value: "SUPPLIER", label: "Tedarikçi" },
  { value: "ARTIST", label: "Sanatçı" },
  { value: "EMPLOYEE", label: "Personel" },
  { value: "OTHER", label: "Diğer" }
];

const movementTypes: { value: ContactMovementType; label: string }[] = [
  { value: "RECEIVABLE", label: "Alacak oluştur" },
  { value: "COLLECTION", label: "Tahsilat" },
  { value: "PAYABLE", label: "Borç oluştur" },
  { value: "PAYMENT", label: "Ödeme" },
  { value: "ADJUSTMENT", label: "Düzeltme" }
];

const movementButtonOrder: ContactMovementType[] = ["COLLECTION", "PAYMENT", "RECEIVABLE", "PAYABLE", "ADJUSTMENT"];

const initialContact: ContactRequest = { name: "", contactType: "CUSTOMER", openingBalance: 0, phone: "", email: "", taxNumber: "", notes: "" };
const initialMovement: ContactMovementRequest = { movementDate: today(), movementType: "RECEIVABLE", amount: 0, description: "" };

export function ContactsPage() {
  const [contacts, setContacts] = useState<Contact[]>([]);
  const [selected, setSelected] = useState<Contact | null>(null);
  const [movements, setMovements] = useState<ContactMovement[]>([]);
  const [accounts, setAccounts] = useState<FinancialAccount[]>([]);
  const [paymentMethods, setPaymentMethods] = useState<PaymentMethod[]>([]);
  const [categories, setCategories] = useState<FinancialCategory[]>([]);
  const [channels, setChannels] = useState<RevenueChannel[]>([]);
  const [events, setEvents] = useState<EventItem[]>([]);
  const [contactForm, setContactForm] = useState<ContactRequest>(initialContact);
  const [movementForm, setMovementForm] = useState<ContactMovementRequest>(initialMovement);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const load = async () => {
    const [res, accountRes, paymentRes, categoryRes, channelRes, eventRes] = await Promise.all([
      contactApi.list(),
      financeApi.accounts(),
      financeApi.paymentMethods(),
      financeApi.categories(),
      financeApi.revenueChannels(),
      eventApi.list()
    ]);
    const rows = (res.data as ApiResponse<Contact[]>).data;
    setContacts(rows);
    const accountRows = (accountRes.data as ApiResponse<FinancialAccount[]>).data;
    const paymentRows = (paymentRes.data as ApiResponse<PaymentMethod[]>).data;
    const categoryRows = (categoryRes.data as ApiResponse<FinancialCategory[]>).data;
    const channelRows = (channelRes.data as ApiResponse<RevenueChannel[]>).data;
    setAccounts(accountRows);
    setPaymentMethods(paymentRows);
    setCategories(categoryRows);
    setChannels(channelRows);
    setEvents((eventRes.data as ApiResponse<EventItem[]>).data);
    setMovementForm((prev) => ({
      ...prev,
      accountId: prev.accountId ?? accountRows[0]?.id ?? null,
      paymentMethodId: prev.paymentMethodId ?? paymentRows.find((item) => item.methodType === "CASH")?.id ?? paymentRows[0]?.id ?? null,
      categoryId: prev.categoryId ?? categoryRows[0]?.id ?? null,
      revenueChannelId: prev.revenueChannelId ?? channelRows[0]?.id ?? null
    }));
    if (selected) {
      const refreshed = rows.find((row) => row.id === selected.id) || null;
      setSelected(refreshed);
      if (refreshed) await loadMovements(refreshed.id);
    }
  };

  const loadMovements = async (id: number) => {
    const res = await contactApi.movements(id);
    setMovements((res.data as ApiResponse<ContactMovement[]>).data);
  };

  useEffect(() => {
    load().catch((err) => setError(resolveApiError(err)));
  }, []);

  const saveContact = async (e: FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError("");
    try {
      const payload = {
        ...contactForm,
        openingBalance: Number(contactForm.openingBalance || 0),
        phone: contactForm.phone || null,
        email: contactForm.email || null,
        taxNumber: contactForm.taxNumber || null,
        notes: contactForm.notes || null
      };
      if (editingId) await contactApi.update(editingId, payload);
      else await contactApi.create(payload);
      setContactForm(initialContact);
      setEditingId(null);
      await load();
    } catch (err) {
      setError(resolveApiError(err));
    } finally {
      setLoading(false);
    }
  };

  const saveMovement = async (e: FormEvent) => {
    e.preventDefault();
    if (!selected) return;
    setLoading(true);
    setError("");
    try {
      await contactApi.createMovement(selected.id, {
        ...movementForm,
        amount: Number(movementForm.amount || 0),
        accountId: movementForm.accountId || null,
        paymentMethodId: movementForm.paymentMethodId || null,
        categoryId: movementForm.categoryId || null,
        revenueChannelId: movementForm.revenueChannelId || null,
        eventId: movementForm.eventId || null,
        description: movementForm.description || null
      });
      setMovementForm({
        ...initialMovement,
        accountId: accounts[0]?.id ?? null,
        paymentMethodId: paymentMethods.find((item) => item.methodType === "CASH")?.id ?? paymentMethods[0]?.id ?? null,
        categoryId: categories[0]?.id ?? null,
        revenueChannelId: channels[0]?.id ?? null
      });
      await load();
    } catch (err) {
      setError(resolveApiError(err));
    } finally {
      setLoading(false);
    }
  };

  const selectContact = async (contact: Contact) => {
    setSelected(contact);
    setError("");
    try {
      await loadMovements(contact.id);
    } catch (err) {
      setError(resolveApiError(err));
    }
  };

  const editContact = (contact: Contact) => {
    setEditingId(contact.id);
    setContactForm({
      name: contact.name,
      contactType: contact.contactType,
      openingBalance: contact.openingBalance,
      phone: contact.phone || "",
      email: contact.email || "",
      taxNumber: contact.taxNumber || "",
      notes: contact.notes || ""
    });
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const deleteContact = async (contact: Contact) => {
    if (!window.confirm(`${contact.name} silinsin mi?`)) return;
    setError("");
    try {
      await contactApi.delete(contact.id);
      if (selected?.id === contact.id) {
        setSelected(null);
        setMovements([]);
      }
      await load();
    } catch (err) {
      setError(resolveApiError(err));
    }
  };

  const deleteMovement = async (movement: ContactMovement) => {
    if (!selected) return;
    const reason = window.prompt(`${movementTypeLabel(movement.movementType)} hareketi silme nedeni`);
    if (!reason) return;
    setLoading(true);
    setError("");
    try {
      await contactApi.deleteMovement(selected.id, movement.id, reason);
      await load();
    } catch (err) {
      setError(resolveApiError(err));
    } finally {
      setLoading(false);
    }
  };

  const movementCreatesFinance = movementForm.movementType === "COLLECTION" || movementForm.movementType === "PAYMENT";
  const categoryType = movementForm.movementType === "COLLECTION" ? "INCOME" : "EXPENSE";
  const filteredCategories = categories.filter((category) => category.categoryType === categoryType);
  const setMovementType = (movementType: ContactMovementType) => {
    const nextCategoryType = movementType === "COLLECTION" ? "INCOME" : "EXPENSE";
    setMovementForm((prev) => ({
      ...prev,
      movementType,
      categoryId: categories.find((category) => category.categoryType === nextCategoryType)?.id ?? null,
      revenueChannelId: movementType === "COLLECTION" ? prev.revenueChannelId ?? channels[0]?.id ?? null : null
    }));
  };

  return (
    <div className="page-stack">
      <div className="page-heading">
        <div>
          <div className="eyebrow">Cari Hesaplar</div>
          <h2 className="page-title">Cari ve bakiye takibi</h2>
          <p className="page-subtitle">Müşteri, tedarikçi, sanatçı ve personel bakiyelerini takip edin. Pozitif bakiye alacak, negatif bakiye borç anlamına gelir.</p>
        </div>
      </div>

      {error && <p className="error-box">{error}</p>}

      <section className="section-card">
        <div className="mb-4 flex items-center justify-between gap-3">
          <div>
            <h3 className="text-xl font-black">{editingId ? "Cariyi düzenle" : "Cari ekle"}</h3>
            <p className="text-sm text-slate-500">Açılış bakiyesi pozitif alacak, negatif borç olarak kaydedilir.</p>
          </div>
          {editingId && <button className="btn-secondary" onClick={() => { setEditingId(null); setContactForm(initialContact); }}>Vazgeç</button>}
        </div>
        <form onSubmit={saveContact} className="form-grid">
          <Field label="Ad">
            <input className="input-field" value={contactForm.name} onChange={(e) => setContactForm({ ...contactForm, name: e.target.value })} required />
          </Field>
          <Field label="Tip">
            <select className="input-field" value={contactForm.contactType} onChange={(e) => setContactForm({ ...contactForm, contactType: e.target.value as ContactType })}>
              {contactTypes.map((type) => <option key={type.value} value={type.value}>{type.label}</option>)}
            </select>
          </Field>
          <Field label="Açılış bakiyesi">
            <input className="input-field" type="number" step="0.01" value={contactForm.openingBalance ?? 0} onChange={(e) => setContactForm({ ...contactForm, openingBalance: Number(e.target.value) })} />
          </Field>
          <Field label="Telefon">
            <input className="input-field" value={contactForm.phone ?? ""} onChange={(e) => setContactForm({ ...contactForm, phone: e.target.value })} />
          </Field>
          <Field label="E-posta">
            <input className="input-field" value={contactForm.email ?? ""} onChange={(e) => setContactForm({ ...contactForm, email: e.target.value })} />
          </Field>
          <Field label="Vergi no">
            <input className="input-field" value={contactForm.taxNumber ?? ""} onChange={(e) => setContactForm({ ...contactForm, taxNumber: e.target.value })} />
          </Field>
          <label className="block xl:col-span-2">
            <span className="field-label">Not</span>
            <input className="input-field" value={contactForm.notes ?? ""} onChange={(e) => setContactForm({ ...contactForm, notes: e.target.value })} />
          </label>
          <button disabled={loading} className="btn-primary xl:col-span-4">{editingId ? "Cariyi kaydet" : "Cari ekle"}</button>
        </form>
      </section>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-[1fr_420px]">
        <section className="section-card">
          <h3 className="mb-4 text-xl font-black">Cari listesi</h3>
          {contacts.length === 0 ? (
            <div className="empty-state">Henüz cari hesap yok.</div>
          ) : (
            <div className="data-table-wrap">
              <table className="data-table">
                <thead><tr><th>Ad</th><th>Tip</th><th>Bakiye</th><th>İşlem</th></tr></thead>
                <tbody>
                  {contacts.map((contact) => (
                    <tr key={contact.id}>
                      <td className="font-bold text-slate-950">{contact.name}</td>
                      <td>{contactTypeLabel(contact.contactType)}</td>
                      <td className="font-black">{formatMoney(contact.currentBalance)}</td>
                      <td><div className="flex flex-wrap gap-2"><button className="btn-secondary !px-3 !py-2" onClick={() => selectContact(contact)}>Hareketler</button><button className="btn-secondary !px-3 !py-2" onClick={() => editContact(contact)}>Düzenle</button><button className="rounded-2xl bg-red-50 px-3 py-2 text-sm font-bold text-red-700" onClick={() => deleteContact(contact)}>Sil</button></div></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <section className="section-card">
          <h3 className="mb-4 text-xl font-black">Cari hareket</h3>
          {!selected ? (
            <div className="empty-state">Hareket görmek veya eklemek için bir cari seçin.</div>
          ) : (
            <div className="space-y-4">
              <div className="rounded-2xl bg-stone-50 p-4">
                <div className="field-label">Seçili cari</div>
                <div className="text-lg font-black text-slate-950">{selected.name}</div>
                <div className="text-sm text-slate-600">Bakiye: {formatMoney(selected.currentBalance)}</div>
              </div>
              <form onSubmit={saveMovement} className="space-y-3">
                <Field label="Tarih">
                  <input className="input-field" type="date" value={movementForm.movementDate} onChange={(e) => setMovementForm({ ...movementForm, movementDate: e.target.value })} />
                </Field>
                <div>
                  <div className="field-label">Hareket tipi</div>
                  <div className="grid grid-cols-2 gap-2">
                    {movementButtonOrder.map((type) => (
                      <button
                        key={type}
                        type="button"
                        className={movementForm.movementType === type ? "rounded-2xl bg-slate-950 px-4 py-3 text-sm font-bold text-white" : "rounded-2xl bg-stone-100 px-4 py-3 text-sm font-bold text-slate-700 hover:bg-stone-200"}
                        onClick={() => setMovementType(type)}
                      >
                        {movementTypeLabel(type)}
                      </button>
                    ))}
                  </div>
                </div>
                <Field label="Tutar">
                  <input className="input-field" type="number" step="0.01" value={movementForm.amount} onChange={(e) => setMovementForm({ ...movementForm, amount: Number(e.target.value) })} required />
                </Field>
                {movementCreatesFinance && (
                  <>
                    <Field label="Hesap">
                      <select className="input-field" value={movementForm.accountId ?? ""} onChange={(e) => setMovementForm({ ...movementForm, accountId: Number(e.target.value) || null })}>
                        {accounts.map((account) => <option key={account.id} value={account.id}>{account.name}</option>)}
                      </select>
                    </Field>
                    <Field label="Ödeme yöntemi">
                      <select className="input-field" value={movementForm.paymentMethodId ?? ""} onChange={(e) => setMovementForm({ ...movementForm, paymentMethodId: Number(e.target.value) || null })}>
                        {paymentMethods.map((method) => <option key={method.id} value={method.id}>{method.name}</option>)}
                      </select>
                    </Field>
                    <Field label="Kategori">
                      <select className="input-field" value={movementForm.categoryId ?? ""} onChange={(e) => setMovementForm({ ...movementForm, categoryId: Number(e.target.value) || null })} required>
                        {filteredCategories.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}
                      </select>
                    </Field>
                    {movementForm.movementType === "COLLECTION" && (
                      <Field label="Gelir kanalı">
                        <select className="input-field" value={movementForm.revenueChannelId ?? ""} onChange={(e) => setMovementForm({ ...movementForm, revenueChannelId: Number(e.target.value) || null })}>
                          {channels.map((channel) => <option key={channel.id} value={channel.id}>{channel.name}</option>)}
                        </select>
                      </Field>
                    )}
                    <Field label="Etkinlik">
                      <select className="input-field" value={movementForm.eventId ?? ""} onChange={(e) => setMovementForm({ ...movementForm, eventId: Number(e.target.value) || null })}>
                        <option value="">Bağlama</option>
                        {events.map((event) => <option key={event.id} value={event.id}>{event.title}</option>)}
                      </select>
                    </Field>
                  </>
                )}
                <Field label="Açıklama">
                  <input className="input-field" value={movementForm.description ?? ""} onChange={(e) => setMovementForm({ ...movementForm, description: e.target.value })} />
                </Field>
                <button className="btn-primary w-full" disabled={loading}>Hareket ekle</button>
              </form>
              <div className="space-y-2">
                {movements.length === 0 ? <div className="empty-state">Hareket yok.</div> : movements.map((movement) => (
                  <div key={movement.id} className="rounded-2xl border border-stone-200 bg-white p-3">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <div className="flex items-center gap-2">
                          <div className="text-sm font-black text-slate-950">{movementTypeLabel(movement.movementType)}</div>
                          {movement.financialTransactionId != null && <span className="status-pill bg-emerald-100 text-emerald-800">Finansa işlendi</span>}
                        </div>
                        <div className="text-xs text-slate-500">{movement.movementDate} - {movement.description || "-"}</div>
                      </div>
                      <div className="text-right">
                        <div className="font-black">{formatMoney(movement.amount)}</div>
                        <div className="text-xs text-slate-500">Etki: {formatMoney(movement.balanceDelta)}</div>
                        <button className="mt-2 rounded-2xl bg-red-50 px-3 py-2 text-xs font-bold text-red-700 disabled:opacity-60" disabled={loading} onClick={() => deleteMovement(movement)}>Sil</button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}

function contactTypeLabel(value: ContactType) {
  return contactTypes.find((type) => type.value === value)?.label ?? value;
}

function movementTypeLabel(value: ContactMovementType) {
  return movementTypes.find((type) => type.value === value)?.label ?? value;
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return <label className="block"><span className="field-label">{label}</span>{children}</label>;
}
