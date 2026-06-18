import { useEffect, useMemo, useState, type FormEvent, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { contactApi } from "../api/contactApi";
import { eventApi } from "../api/eventApi";
import type { EventCreateRequest, EventItem, EventRevenueModel } from "../types/event";
import type { ApiResponse } from "../types/api";
import { resolveApiError } from "../types/api";
import type { Contact } from "../types/contact";
import { formatMoney, pillClass, statusLabel } from "../utils";

const revenueModels: { value: EventRevenueModel; label: string; hint: string }[] = [
  { value: "CLOSED_ORGANIZATION", label: "Kapalı organizasyon", hint: "Düğün, nişan, kurumsal yemek" },
  { value: "TICKETED_EVENT", label: "Biletli etkinlik", hint: "Tiyatro, konser, stand-up" },
  { value: "HYBRID", label: "Karma etkinlik", hint: "Sabit bedel + bilet/sponsor" }
];

const initialForm: EventCreateRequest = {
  title: "",
  description: "",
  eventDate: "",
  startTime: "",
  endTime: "",
  venueName: "Dada Salon",
  maxCapacity: 120,
  expectedGuestCount: 90,
  targetProfitMargin: 30,
  revenueModel: "CLOSED_ORGANIZATION",
  primaryContactId: null,
  agreedRevenue: 0,
  complimentaryGuestCount: 0,
  sponsorRevenueTarget: 0,
  depositRequired: true,
  minimumDepositAmount: 500
};

const toForm = (event: EventItem): EventCreateRequest => ({
  title: event.title,
  description: event.description || "",
  eventDate: event.eventDate,
  startTime: event.startTime || "",
  endTime: event.endTime || "",
  venueName: event.venueName,
  maxCapacity: event.maxCapacity,
  expectedGuestCount: event.expectedGuestCount,
  targetProfitMargin: event.targetProfitMargin,
  revenueModel: event.revenueModel,
  primaryContactId: event.primaryContactId ?? null,
  agreedRevenue: event.agreedRevenue ?? 0,
  complimentaryGuestCount: event.complimentaryGuestCount ?? 0,
  sponsorRevenueTarget: event.sponsorRevenueTarget ?? 0,
  depositRequired: event.depositRequired,
  minimumDepositAmount: event.minimumDepositAmount ?? 0
});

export function EventsPage() {
  const [items, setItems] = useState<EventItem[]>([]);
  const [contacts, setContacts] = useState<Contact[]>([]);
  const [form, setForm] = useState<EventCreateRequest>(initialForm);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const load = async () => {
    const [eventRes, contactRes] = await Promise.all([eventApi.list(), contactApi.list()]);
    setItems((eventRes.data as ApiResponse<EventItem[]>).data);
    setContacts((contactRes.data as ApiResponse<Contact[]>).data);
  };
  useEffect(() => { load().catch((err) => setError(resolveApiError(err))); }, []);

  const submit = async (e: FormEvent) => {
    e.preventDefault(); setLoading(true); setError("");
    try {
      const payload = {
        ...form,
        startTime: form.startTime || null,
        endTime: form.endTime || null,
        primaryContactId: form.primaryContactId || null,
        agreedRevenue: form.revenueModel !== "TICKETED_EVENT" ? Number(form.agreedRevenue || 0) : 0,
        complimentaryGuestCount: form.revenueModel !== "CLOSED_ORGANIZATION" ? Number(form.complimentaryGuestCount || 0) : 0,
        sponsorRevenueTarget: form.revenueModel !== "CLOSED_ORGANIZATION" ? Number(form.sponsorRevenueTarget || 0) : 0,
        minimumDepositAmount: form.depositRequired ? Number(form.minimumDepositAmount || 0) : null
      };
      if (editingId) await eventApi.update(editingId, payload); else await eventApi.create(payload);
      setForm(initialForm); setEditingId(null); await load();
    } catch (err) { setError(resolveApiError(err)); } finally { setLoading(false); }
  };

  const startEdit = (event: EventItem) => { setEditingId(event.id); setForm(toForm(event)); window.scrollTo({ top: 0, behavior: "smooth" }); };
  const updateStatus = async (event: EventItem, status: EventItem["status"]) => { setError(""); try { await eventApi.updateStatus(event.id, status); await load(); } catch (err) { setError(resolveApiError(err)); } };
  const remove = async (event: EventItem) => { if (!window.confirm(`${event.title} arşivlensin mi?`)) return; setError(""); try { await eventApi.remove(event.id); await load(); } catch (err) { setError(resolveApiError(err)); } };

  const totals = useMemo(() => ({ events: items.length, capacity: items.reduce((s, i) => s + Number(i.maxCapacity || 0), 0), expected: items.reduce((s, i) => s + Number(i.expectedGuestCount || 0), 0) }), [items]);

  return <div className="page-stack">
    <div className="page-heading"><div><div className="eyebrow">Etkinlik Yönetimi</div><h2 className="page-title">Etkinlik planları</h2><p className="page-subtitle">İlk aşamada yalnızca operasyon ve hedef kar oranını girin. Bilet önerisi maliyetlerden sonra üretilir.</p></div></div>
    <div className="grid grid-cols-1 gap-4 md:grid-cols-3"><Metric title="Etkinlik" value={totals.events} /><Metric title="Toplam kapasite" value={totals.capacity} /><Metric title="Beklenen kişi" value={totals.expected} /></div>
    <section className="section-card"><div className="mb-4 flex items-center justify-between"><h3 className="text-xl font-black">{editingId ? "Etkinliği düzenle" : "Yeni etkinlik"}</h3>{editingId && <button className="btn-secondary" onClick={() => { setEditingId(null); setForm(initialForm); }}>Vazgeç</button>}</div><form onSubmit={submit} className="form-grid">
      <Field label="Etkinlik adı"><input className="input-field" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} required /></Field>
      <Field label="Tarih"><input className="input-field" type="date" value={form.eventDate} onChange={(e) => setForm({ ...form, eventDate: e.target.value })} required /></Field>
      <Field label="Başlangıç"><input className="input-field" type="time" value={form.startTime ?? ""} onChange={(e) => setForm({ ...form, startTime: e.target.value })} /></Field>
      <Field label="Bitiş"><input className="input-field" type="time" value={form.endTime ?? ""} onChange={(e) => setForm({ ...form, endTime: e.target.value })} /></Field>
      <Field label="Mekan"><input className="input-field" value={form.venueName} onChange={(e) => setForm({ ...form, venueName: e.target.value })} required /></Field>
      <Field label="Kapasite"><input className="input-field" type="number" value={form.maxCapacity} onChange={(e) => setForm({ ...form, maxCapacity: Number(e.target.value) })} required /></Field>
      <Field label="Beklenen kişi"><input className="input-field" type="number" value={form.expectedGuestCount} onChange={(e) => setForm({ ...form, expectedGuestCount: Number(e.target.value) })} required /></Field>
      <Field label="Hedef kar (%)"><input className="input-field" type="number" step="0.01" value={form.targetProfitMargin} onChange={(e) => setForm({ ...form, targetProfitMargin: Number(e.target.value) })} required /></Field>
      <Field label="Gelir modeli"><select className="input-field" value={form.revenueModel} onChange={(e) => setForm({ ...form, revenueModel: e.target.value as EventRevenueModel })}>{revenueModels.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}</select></Field>
      <Field label="Ana muhatap"><select className="input-field" value={form.primaryContactId ?? ""} onChange={(e) => setForm({ ...form, primaryContactId: Number(e.target.value) || null })}><option value="">Yok / biletli etkinlik</option>{contacts.map((contact) => <option key={contact.id} value={contact.id}>{contact.name}</option>)}</select></Field>
      {form.revenueModel !== "TICKETED_EVENT" && <Field label="Anlaşma bedeli"><input className="input-field" type="number" step="0.01" value={form.agreedRevenue ?? 0} onChange={(e) => setForm({ ...form, agreedRevenue: Number(e.target.value) })} /></Field>}
      {form.revenueModel !== "CLOSED_ORGANIZATION" && <>
        <Field label="Davetiye"><input className="input-field" type="number" value={form.complimentaryGuestCount ?? 0} onChange={(e) => setForm({ ...form, complimentaryGuestCount: Number(e.target.value) })} /></Field>
        <Field label="Sponsor hedefi"><input className="input-field" type="number" step="0.01" value={form.sponsorRevenueTarget ?? 0} onChange={(e) => setForm({ ...form, sponsorRevenueTarget: Number(e.target.value) })} /></Field>
      </>}
      <label className="flex items-center gap-3 rounded-2xl border border-stone-200 bg-white px-4 py-3 text-sm font-bold text-slate-700"><input type="checkbox" checked={form.depositRequired} onChange={(e) => setForm({ ...form, depositRequired: e.target.checked })} /> Kapora zorunlu</label>
      <Field label="Minimum kapora"><input className="input-field" type="number" step="0.01" value={form.minimumDepositAmount ?? 0} onChange={(e) => setForm({ ...form, minimumDepositAmount: Number(e.target.value) })} disabled={!form.depositRequired} /></Field>
      <label className="block xl:col-span-2"><span className="field-label">Açıklama</span><textarea className="input-field min-h-24" value={form.description ?? ""} onChange={(e) => setForm({ ...form, description: e.target.value })} /></label>
      <button disabled={loading} className="btn-primary xl:col-span-4">{loading ? "Kaydediliyor..." : editingId ? "Değişiklikleri kaydet" : "Etkinlik ekle"}</button>
    </form>{error && <p className="error-box mt-4">{error}</p>}</section>
    <section className="section-card"><h3 className="mb-4 text-xl font-black">Etkinlik listesi</h3>{items.length === 0 ? <div className="empty-state">Henüz etkinlik oluşturulmadı.</div> : <div className="data-table-wrap"><table className="data-table"><thead><tr><th>Etkinlik</th><th>Gelir modeli</th><th>Tarih/Saat</th><th>Mekan</th><th>Kapasite</th><th>Hedef ciro</th><th>Durum</th><th>İşlemler</th></tr></thead><tbody>{items.map((event) => <tr key={event.id}><td className="font-bold text-slate-950">{event.title}</td><td>{revenueModelLabel(event.revenueModel)}</td><td>{event.eventDate}<div className="text-xs text-slate-500">{event.startTime || "-"} / {event.endTime || "-"}</div></td><td>{event.venueName}</td><td>{event.expectedGuestCount}/{event.maxCapacity}</td><td>{formatMoney(event.targetRevenueAmount ?? event.suggestedTicketPrice ?? event.agreedRevenue)}</td><td><span className={pillClass(event.status)}>{statusLabel(event.status)}</span></td><td><div className="flex flex-wrap gap-2"><Link className="btn-secondary !px-3 !py-2" to={`/events/${event.id}`}>Detay</Link><button className="btn-secondary !px-3 !py-2" onClick={() => startEdit(event)}>Düzenle</button>{event.status === "ON_SALE" && <button className="btn-success !px-3 !py-2" onClick={() => updateStatus(event, "COMPLETED")}>Tamamlandı olarak işaretle</button>}{event.status === "COMPLETED" && <Link className="btn-primary !px-3 !py-2" to={`/events/${event.id}/closing-report`}>Rapor üret</Link>}{event.status !== "COMPLETED" && event.status !== "CANCELLED" && <button className="rounded-2xl bg-red-50 px-3 py-2 text-sm font-bold text-red-700" onClick={() => updateStatus(event, "CANCELLED")}>İptal et</button>}<button className="rounded-2xl bg-stone-100 px-3 py-2 text-sm font-bold text-slate-700" onClick={() => remove(event)}>Arşivle</button></div></td></tr>)}</tbody></table></div>}</section>
  </div>;
}
function Metric({ title, value }: { title: string; value: string | number }) { return <div className="metric-card"><div className="metric-label">{title}</div><div className="metric-value">{value}</div></div>; }
function Field({ label, children }: { label: string; children: ReactNode }) { return <label className="block"><span className="field-label">{label}</span>{children}</label>; }
function revenueModelLabel(value: EventRevenueModel) { return revenueModels.find((item) => item.value === value)?.label ?? value; }
