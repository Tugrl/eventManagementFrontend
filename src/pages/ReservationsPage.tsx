import { useEffect, useMemo, useState, type FormEvent, type ReactNode } from "react";
import { Link, useParams } from "react-router-dom";
import { eventApi } from "../api/eventApi";
import { reservationApi } from "../api/reservationApi";
import type { ApiResponse } from "../types/api";
import { resolveApiError } from "../types/api";
import type { EventItem } from "../types/event";
import type { ReservationChannel, ReservationItem, ReservationPayment, ReservationPaymentRequest, ReservationRequest } from "../types/reservation";
import { formatMoney, pillClass, statusLabel } from "../utils";

const reservationChannels: Array<{ value: ReservationChannel; label: string }> = [
  { value: "PHONE", label: "Telefon" },
  { value: "WHATSAPP", label: "WhatsApp" },
  { value: "INSTAGRAM", label: "Instagram" },
  { value: "WALK_IN", label: "Walk-in" },
  { value: "AUTOMATIC", label: "Otomatik" },
  { value: "OTHER", label: "Diger" }
];

const initialReservation: ReservationRequest = {
  customerName: "",
  customerPhone: "",
  customerEmail: "",
  guestCount: 2,
  reservationChannel: "PHONE",
  tableNumber: "",
  notes: ""
};

const initialPayment: ReservationPaymentRequest = {
  amount: 500,
  paymentDate: new Date().toISOString().slice(0, 10),
  paymentMethod: "BANK_TRANSFER",
  bankReference: "",
  description: ""
};

const toForm = (r: ReservationItem): ReservationRequest => ({
  customerName: r.customerName,
  customerPhone: r.customerPhone,
  customerEmail: r.customerEmail || "",
  guestCount: r.guestCount,
  reservationChannel: r.reservationChannel,
  tableNumber: r.tableNumber || "",
  notes: r.notes || ""
});

export function ReservationsPage() {
  const { eventId } = useParams();
  const id = Number(eventId);
  const [event, setEvent] = useState<EventItem | null>(null);
  const [items, setItems] = useState<ReservationItem[]>([]);
  const [payments, setPayments] = useState<ReservationPayment[]>([]);
  const [reservationForm, setReservationForm] = useState<ReservationRequest>(initialReservation);
  const [paymentForm, setPaymentForm] = useState<ReservationPaymentRequest>(initialPayment);
  const [selectedReservationId, setSelectedReservationId] = useState<number | null>(null);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [error, setError] = useState("");

  const loadPayments = async (reservationId: number) => {
    const res = await reservationApi.payments(reservationId);
    setPayments((res.data as ApiResponse<ReservationPayment[]>).data);
  };

  const load = async () => {
    const [eventRes, res] = await Promise.all([eventApi.detail(id), reservationApi.list(id)]);
    setEvent((eventRes.data as ApiResponse<EventItem>).data);
    const rows = (res.data as ApiResponse<ReservationItem[]>).data;
    setItems(rows);
    const selected = selectedReservationId && rows.some((r) => r.id === selectedReservationId) ? selectedReservationId : rows[0]?.id ?? null;
    setSelectedReservationId(selected);
    if (selected) {
      await loadPayments(selected);
    } else {
      setPayments([]);
    }
  };

  useEffect(() => {
    load().catch((err) => setError(resolveApiError(err)));
  }, [id]);

  const saveReservation = async (e: FormEvent) => {
    e.preventDefault();
    setError("");
    try {
      if (editingId) {
        await reservationApi.update(editingId, reservationForm);
      } else {
        await reservationApi.create(id, reservationForm);
      }
      setReservationForm(initialReservation);
      setEditingId(null);
      await load();
    } catch (err) {
      setError(resolveApiError(err));
    }
  };

  const createPayment = async (e: FormEvent) => {
    e.preventDefault();
    if (!selectedReservationId) return;
    setError("");
    try {
      await reservationApi.createPayment(selectedReservationId, paymentForm);
      setPaymentForm(initialPayment);
      await load();
    } catch (err) {
      setError(resolveApiError(err));
    }
  };

  const selectReservation = async (reservationId: number) => {
    setSelectedReservationId(reservationId);
    await loadPayments(reservationId);
  };

  const startEdit = (row: ReservationItem) => {
    setEditingId(row.id);
    setReservationForm(toForm(row));
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const cancelReservation = async (row: ReservationItem) => {
    if (!window.confirm(`${row.customerName} rezervasyonu iptal edilsin mi?`)) return;
    setError("");
    try {
      await reservationApi.cancel(row.id);
      await load();
    } catch (err) {
      setError(resolveApiError(err));
    }
  };

  const deletePayment = async (paymentId: number) => {
    if (!window.confirm("Odeme silinsin mi? Kapora durumu yeniden hesaplanacak.")) return;
    setError("");
    try {
      await reservationApi.deletePayment(paymentId);
      await load();
    } catch (err) {
      setError(resolveApiError(err));
    }
  };

  const totalGuests = items.reduce((sum, item) => sum + item.guestCount, 0);
  const paidAmount = payments.reduce((sum, item) => sum + Number(item.amount || 0), 0);
  const reservationIntakeClosed = event?.status === "CANCELLED" || event?.status === "COMPLETED";
  const isClosedOrganization = event?.revenueModel === "CLOSED_ORGANIZATION";
  const calculatedDepositAmount = useMemo(() => {
    if (isClosedOrganization || !event?.depositRequired) {
      return 0;
    }
    return Number(event.minimumDepositAmount || 0) * Number(reservationForm.guestCount || 0);
  }, [event, isClosedOrganization, reservationForm.guestCount]);

  return (
    <div className="page-stack">
      <div className="page-heading">
        <div>
          <div className="eyebrow">Rezervasyon ve Kapora</div>
          <h2 className="page-title">Misafir listesi</h2>
          <p className="page-subtitle">
            {isClosedOrganization
              ? "Kapali organizasyonda rezervasyonlar misafir listesi olarak tutulur. Tahsilati etkinlik gelirlerinden yonetin."
              : "Rezervasyon ekleyin, duzenleyin, iptal edin ve kapora odemelerini bu ekrandan takip edin."}
          </p>
        </div>
        <Link to={`/events/${id}`} className="btn-secondary">Etkinlik detayina don</Link>
      </div>

      {error && <p className="error-box">{error}</p>}

      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <Metric title="Rezervasyon" value={items.length} />
        <Metric title="Kisi" value={totalGuests} />
        <Metric title={isClosedOrganization ? "Secili tahsilat" : "Secili odeme"} value={formatMoney(paidAmount)} />
      </div>

      {reservationIntakeClosed && <p className="error-box">Rezervasyon bu etkinlik için kapalı. İptal veya tamamlanan etkinliklerde yeni rezervasyon alınmaz.</p>}
      {!reservationIntakeClosed && isClosedOrganization && (
        <p className="rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          Bu etkinlik kapali organizasyon olarak tanimli. Rezervasyon kaydi sadece misafir takibi icindir; kapora ve odeme girisi bu ekrandan alinmaz.
        </p>
      )}

      {!reservationIntakeClosed && (
        <section className="section-card">
          <div className="mb-4 flex items-center justify-between">
            <h3 className="text-xl font-black">{editingId ? "Rezervasyonu duzenle" : "Rezervasyon ekle"}</h3>
            {editingId && <button className="btn-secondary" onClick={() => { setEditingId(null); setReservationForm(initialReservation); }}>Vazgec</button>}
          </div>
          <form onSubmit={saveReservation} className="form-grid">
            <Field label="Musteri adi"><input className="input-field" value={reservationForm.customerName} onChange={(e) => setReservationForm({ ...reservationForm, customerName: e.target.value })} required /></Field>
            <Field label="Telefon"><input className="input-field" value={reservationForm.customerPhone} onChange={(e) => setReservationForm({ ...reservationForm, customerPhone: e.target.value })} required /></Field>
            <Field label="E-posta"><input className="input-field" type="email" value={reservationForm.customerEmail ?? ""} onChange={(e) => setReservationForm({ ...reservationForm, customerEmail: e.target.value })} /></Field>
            <Field label="Kanal"><select className="input-field" value={reservationForm.reservationChannel} onChange={(e) => setReservationForm({ ...reservationForm, reservationChannel: e.target.value as ReservationChannel })}>{reservationChannels.map((channel) => <option key={channel.value} value={channel.value}>{channel.label}</option>)}</select></Field>
            <Field label="Masa"><input className="input-field" value={reservationForm.tableNumber ?? ""} onChange={(e) => setReservationForm({ ...reservationForm, tableNumber: e.target.value })} /></Field>
            <Field label="Kisi sayisi"><input className="input-field" type="number" value={reservationForm.guestCount} onChange={(e) => setReservationForm({ ...reservationForm, guestCount: Number(e.target.value) })} required /></Field>
            <div className="rounded-2xl bg-stone-50 px-4 py-3">
              <div className="field-label">{isClosedOrganization ? "Tahsilat akisi" : "Otomatik kapora"}</div>
              <div className="mt-1 text-xl font-black">{isClosedOrganization ? "Misafir listesi" : formatMoney(calculatedDepositAmount)}</div>
              <div className="mt-1 text-xs text-slate-500">
                {isClosedOrganization
                  ? "Kapali organizasyon tahsilatlarini rezervasyondan degil, etkinlik gelirlerinden kaydedin."
                  : event?.depositRequired
                    ? `Kisi sayisi x etkinlik min. kapora (${formatMoney(event.minimumDepositAmount)})`
                    : "Bu etkinlikte kapora zorunlu degil"}
              </div>
            </div>
            <Field label="Not"><input className="input-field" value={reservationForm.notes ?? ""} onChange={(e) => setReservationForm({ ...reservationForm, notes: e.target.value })} /></Field>
            <button className="btn-primary">{editingId ? "Kaydet" : "Rezervasyon ekle"}</button>
          </form>
        </section>
      )}

      {!reservationIntakeClosed && (
        <section className="section-card">
          <h3 className="mb-4 text-xl font-black">Kapora odemesi ekle</h3>
          <form onSubmit={createPayment} className="form-grid">
            <Field label="Rezervasyon">
              <select className="input-field" value={selectedReservationId ?? ""} onChange={(e) => selectReservation(Number(e.target.value))} required>
                <option value="">Rezervasyon sec</option>
                {items.map((r) => <option key={r.id} value={r.id}>{r.reservationCode} - {r.customerName}</option>)}
              </select>
            </Field>
            <Field label="Tutar"><input className="input-field" type="number" value={paymentForm.amount} onChange={(e) => setPaymentForm({ ...paymentForm, amount: Number(e.target.value) })} required /></Field>
            <Field label="Odeme tarihi"><input className="input-field" type="date" value={paymentForm.paymentDate} onChange={(e) => setPaymentForm({ ...paymentForm, paymentDate: e.target.value })} required /></Field>
            <Field label="Yontem"><select className="input-field" value={paymentForm.paymentMethod} onChange={(e) => setPaymentForm({ ...paymentForm, paymentMethod: e.target.value as ReservationPaymentRequest["paymentMethod"] })} required><option value="BANK_TRANSFER">Havale / EFT</option><option value="CASH">Nakit</option><option value="CREDIT_CARD">Kredi karti</option><option value="OTHER">Diger</option></select></Field>
            <Field label="Banka referansi"><input className="input-field" value={paymentForm.bankReference ?? ""} onChange={(e) => setPaymentForm({ ...paymentForm, bankReference: e.target.value })} /></Field>
            <Field label="Aciklama"><input className="input-field" value={paymentForm.description ?? ""} onChange={(e) => setPaymentForm({ ...paymentForm, description: e.target.value })} /></Field>
            <button className="btn-success xl:col-span-2">Odeme ekle</button>
          </form>
        </section>
      )}

      <section className="section-card">
        <h3 className="mb-4 text-xl font-black">Rezervasyon listesi</h3>
        {items.length === 0 ? <div className="empty-state">Bu etkinlik için henüz rezervasyon yok.</div> : (
          <div className="data-table-wrap">
            <table className="data-table">
              <thead><tr><th>Kod</th><th>Musteri</th><th>Kanal</th><th>Kisi/Masa</th><th>Toplam</th><th>Odenen</th><th>Kalan</th><th>Durum</th><th>Islemler</th></tr></thead>
              <tbody>
                {items.map((row) => (
                  <tr key={row.id}>
                    <td className="font-bold">{row.reservationCode}</td>
                    <td>{row.customerName}<div className="text-xs text-slate-500">{row.customerPhone}</div></td>
                    <td>{channelLabel(row.reservationChannel)}</td>
                    <td>{row.guestCount} / {row.tableNumber || "-"}</td>
                    <td>{formatMoney(row.totalTicketAmount)}</td>
                    <td>{formatMoney(row.paidAmount)}</td>
                    <td className="font-black text-amber-800">{formatMoney(row.remainingAmount)}</td>
                    <td><span className={pillClass(row.depositStatus)}>{statusLabel(row.depositStatus)}</span><div className="mt-1"><span className={pillClass(row.reservationStatus)}>{statusLabel(row.reservationStatus)}</span></div></td>
                    <td><div className="flex flex-wrap gap-2">{!isClosedOrganization && <button className="btn-secondary !px-3 !py-2" onClick={() => selectReservation(row.id)}>Odemeler</button>}<button className="btn-secondary !px-3 !py-2" onClick={() => startEdit(row)}>Duzenle</button><button className="rounded-2xl bg-red-50 px-3 py-2 text-sm font-bold text-red-700" onClick={() => cancelReservation(row)}>Iptal</button></div></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {!isClosedOrganization && (
        <section className="section-card">
          <h3 className="mb-4 text-xl font-black">Secili rezervasyon odemeleri</h3>
          {payments.length === 0 ? <div className="empty-state">Secili rezervasyon icin odeme yok.</div> : (
            <div className="data-table-wrap">
              <table className="data-table">
                <thead><tr><th>Tarih</th><th>Tutar</th><th>Yontem</th><th>Referans</th><th>Aciklama</th><th></th></tr></thead>
                <tbody>
                  {payments.map((p) => (
                    <tr key={p.id}>
                      <td>{p.paymentDate}</td>
                      <td className="font-black">{formatMoney(p.amount)}</td>
                      <td>{statusLabel(p.paymentMethod)}</td>
                      <td>{p.bankReference || "-"}</td>
                      <td>{p.description || "-"}</td>
                      <td><button className="rounded-2xl bg-red-50 px-3 py-2 text-sm font-bold text-red-700" onClick={() => deletePayment(p.id)}>Sil</button></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}
    </div>
  );
}

function Metric({ title, value }: { title: string; value: string | number }) {
  return <div className="metric-card"><div className="metric-label">{title}</div><div className="metric-value">{value}</div></div>;
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return <label className="block"><span className="field-label">{label}</span>{children}</label>;
}

function channelLabel(value: ReservationChannel) {
  return reservationChannels.find((channel) => channel.value === value)?.label ?? value;
}
