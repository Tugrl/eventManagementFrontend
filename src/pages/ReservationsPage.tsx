import { useEffect, useMemo, useState, type FormEvent, type ReactNode } from "react";
import { Link, useParams } from "react-router-dom";
import { eventApi } from "../api/eventApi";
import { reservationApi } from "../api/reservationApi";
import type { ApiResponse } from "../types/api";
import { resolveApiError } from "../types/api";
import type { EventItem } from "../types/event";
import type {
  ReservationChannel,
  ReservationItem,
  ReservationPayment,
  ReservationPaymentRequest,
  ReservationRequest,
} from "../types/reservation";
import { formatMoney, pillClass, statusLabel } from "../utils";

const reservationChannels: Array<{ value: ReservationChannel; label: string }> = [
  { value: "PHONE", label: "Telefon" },
  { value: "WHATSAPP", label: "WhatsApp" },
  { value: "INSTAGRAM", label: "Instagram" },
  { value: "WALK_IN", label: "Kapıdan" },
  { value: "AUTOMATIC", label: "Otomatik" },
  { value: "OTHER", label: "Diğer" },
];

const initialReservation: ReservationRequest = {
  customerName: "",
  customerPhone: "",
  customerEmail: "",
  guestCount: 2,
  reservationChannel: "PHONE",
  tableNumber: "",
  notes: "",
};

const initialPayment: ReservationPaymentRequest = {
  amount: 500,
  paymentDate: new Date().toISOString().slice(0, 10),
  paymentMethod: "BANK_TRANSFER",
  bankReference: "",
  description: "",
};

const toForm = (reservation: ReservationItem): ReservationRequest => ({
  customerName: reservation.customerName,
  customerPhone: reservation.customerPhone,
  customerEmail: reservation.customerEmail || "",
  guestCount: reservation.guestCount,
  reservationChannel: reservation.reservationChannel,
  tableNumber: reservation.tableNumber || "",
  notes: reservation.notes || "",
});

type ReservationTab = "active" | "pending" | "paid" | "cancelled";

const reservationTabs: Array<{ value: ReservationTab; label: string; description: string }> = [
  { value: "active", label: "Aktif Liste", description: "Etkinliğe gelecek misafirler" },
  { value: "pending", label: "Kapora Bekleyen", description: "Tahsilat takibi gerekenler" },
  { value: "paid", label: "Kapora Tamam", description: "Ödemesi tamamlananlar" },
  { value: "cancelled", label: "İptal", description: "İptal edilen kayıtlar" },
];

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
  const [activeTab, setActiveTab] = useState<ReservationTab>("active");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const selectedReservation = useMemo(
    () => items.find((item) => item.id === selectedReservationId) ?? null,
    [items, selectedReservationId]
  );

  const isClosedOrganization = event?.revenueModel === "CLOSED_ORGANIZATION";
  const reservationIntakeClosed = event?.status === "CANCELLED" || event?.status === "COMPLETED";

  const activeReservations = useMemo(
    () => items.filter((item) => item.reservationStatus === "ACTIVE"),
    [items]
  );

  const cancelledReservations = useMemo(
    () => items.filter((item) => item.reservationStatus === "CANCELLED"),
    [items]
  );

  const pendingDepositReservations = useMemo(
    () =>
      items.filter(
        (item) =>
          item.reservationStatus === "ACTIVE" &&
          (item.depositStatus === "PENDING" || item.depositStatus === "PARTIALLY_PAID")
      ),
    [items]
  );

  const paidDepositReservations = useMemo(
    () =>
      items.filter(
        (item) => item.reservationStatus === "ACTIVE" && item.depositStatus === "PAID"
      ),
    [items]
  );

  const filteredItems = useMemo(() => {
    switch (activeTab) {
      case "pending":
        return pendingDepositReservations;
      case "paid":
        return paidDepositReservations;
      case "cancelled":
        return cancelledReservations;
      case "active":
      default:
        return activeReservations;
    }
  }, [activeReservations, activeTab, cancelledReservations, paidDepositReservations, pendingDepositReservations]);

  const totalGuests = activeReservations.reduce((sum, item) => sum + Number(item.guestCount || 0), 0);
  const pendingDepositAmount = activeReservations.reduce((sum, item) => sum + Number(item.remainingAmount || 0), 0);
  const totalPaidAmount = activeReservations.reduce((sum, item) => sum + Number(item.paidAmount || 0), 0);
  const totalTicketAmount = activeReservations.reduce((sum, item) => sum + Number(item.totalTicketAmount || 0), 0);
  const selectedPaidAmount = payments.reduce((sum, item) => sum + Number(item.amount || 0), 0);

  const calculatedDepositAmount = useMemo(() => {
    if (isClosedOrganization || !event?.depositRequired) return 0;
    return Number(event.minimumDepositAmount || 0) * Number(reservationForm.guestCount || 0);
  }, [event, isClosedOrganization, reservationForm.guestCount]);

  const capacityUsage = event?.maxCapacity
    ? Math.round((totalGuests / Number(event.maxCapacity || 1)) * 100)
    : 0;

  const loadPayments = async (reservationId: number) => {
    const response = await reservationApi.payments(reservationId);
    setPayments((response.data as ApiResponse<ReservationPayment[]>).data ?? []);
  };

  const load = async () => {
    setLoading(true);
    setError("");

    try {
      const [eventResponse, reservationResponse] = await Promise.all([
        eventApi.detail(id),
        reservationApi.list(id),
      ]);

      const eventData = (eventResponse.data as ApiResponse<EventItem>).data;
      const rows = (reservationResponse.data as ApiResponse<ReservationItem[]>).data ?? [];

      setEvent(eventData);
      setItems(rows);

      const selected =
        selectedReservationId && rows.some((reservation) => reservation.id === selectedReservationId)
          ? selectedReservationId
          : rows.find((reservation) => reservation.reservationStatus === "ACTIVE")?.id ?? rows[0]?.id ?? null;

      setSelectedReservationId(selected);

      if (selected) {
        await loadPayments(selected);
      } else {
        setPayments([]);
      }
    } catch (err) {
      setError(resolveApiError(err));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!Number.isFinite(id)) return;
    load().catch((err) => setError(resolveApiError(err)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  const saveReservation = async (eventForm: FormEvent) => {
    eventForm.preventDefault();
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

  const createPayment = async (eventForm: FormEvent) => {
    eventForm.preventDefault();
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

  const startEdit = (reservation: ReservationItem) => {
    setEditingId(reservation.id);
    setReservationForm(toForm(reservation));
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const cancelEdit = () => {
    setEditingId(null);
    setReservationForm(initialReservation);
  };

  const cancelReservation = async (reservation: ReservationItem) => {
    if (!window.confirm(`${reservation.customerName} rezervasyonu iptal edilsin mi?`)) return;

    setError("");

    try {
      await reservationApi.cancel(reservation.id);
      await load();
    } catch (err) {
      setError(resolveApiError(err));
    }
  };

  const deletePayment = async (paymentId: number) => {
    if (!window.confirm("Ödeme silinsin mi? Kapora durumu yeniden hesaplanacak.")) return;

    setError("");

    try {
      await reservationApi.deletePayment(paymentId);
      await load();
    } catch (err) {
      setError(resolveApiError(err));
    }
  };

  if (!event) {
    return <div className="section-card">Yükleniyor...</div>;
  }

  return (
    <div className="page-stack">
      <section className="rounded-[2rem] border border-stone-200 bg-white p-6 shadow-sm">
        <div className="flex flex-col gap-5 lg:flex-row lg:items-start lg:justify-between">
          <div>
            <div className="eyebrow">Rezervasyon ve Kapora</div>
            <h2 className="page-title">Misafir listesi</h2>
            <p className="page-subtitle max-w-3xl">
              Misafirleri, kişi sayısını, masa bilgisini ve kapora durumunu tek ekrandan takip edin.
              Kapora alındığında kasa/banka hareketi otomatik oluşur.
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => void load()}
              disabled={loading}
              className="btn-secondary disabled:opacity-60"
            >
              {loading ? "Yükleniyor..." : "Yenile"}
            </button>
            <Link to={`/events/${id}`} className="btn-secondary">
              Etkinlik Detayına Dön
            </Link>
          </div>
        </div>

        <div className="mt-6 grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-5">
          <Metric title="Aktif rezervasyon" value={activeReservations.length} hint="İptal dışındaki kayıtlar" />
          <Metric title="Toplam kişi" value={totalGuests} hint={`${event.maxCapacity || 0} kapasite · %${capacityUsage}`} />
          <Metric title="Kapora bekleyen" value={pendingDepositReservations.length} hint={formatMoney(pendingDepositAmount)} />
          <Metric title="Tahsil edilen" value={formatMoney(totalPaidAmount)} hint="Kapora ödemeleri" />
          <Metric title="Tahmini bilet" value={formatMoney(totalTicketAmount)} hint="Rezervasyon toplamı" />
        </div>
      </section>

      {error && <p className="error-box">{error}</p>}

      {reservationIntakeClosed && (
        <p className="error-box">
          Bu etkinlikte rezervasyon alımı kapalı. İptal edilen veya tamamlanan etkinliklerde yeni rezervasyon alınmaz.
        </p>
      )}

      {!reservationIntakeClosed && isClosedOrganization && (
        <div className="rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm font-semibold text-amber-900">
          Bu etkinlik kapalı organizasyon olarak tanımlı. Buradaki kayıtlar misafir listesi içindir;
          anlaşma tahsilatlarını etkinlik gelirleri veya cari belgeler üzerinden takip edin.
        </div>
      )}

      {!reservationIntakeClosed && (
        <section className="grid gap-5 xl:grid-cols-[1.2fr_0.8fr]">
          <ReservationFormCard
            editingId={editingId}
            event={event}
            isClosedOrganization={isClosedOrganization}
            reservationForm={reservationForm}
            calculatedDepositAmount={calculatedDepositAmount}
            onChange={setReservationForm}
            onCancelEdit={cancelEdit}
            onSubmit={saveReservation}
          />

          {!isClosedOrganization ? (
            <PaymentCard
              items={activeReservations}
              selectedReservationId={selectedReservationId}
              selectedReservation={selectedReservation}
              payments={payments}
              selectedPaidAmount={selectedPaidAmount}
              paymentForm={paymentForm}
              onSelectReservation={(reservationId) => void selectReservation(reservationId)}
              onChange={setPaymentForm}
              onSubmit={createPayment}
              onDeletePayment={(paymentId) => void deletePayment(paymentId)}
            />
          ) : (
            <ClosedOrganizationInfo event={event} />
          )}
        </section>
      )}

      <section className="section-card">
        <div className="mb-5 flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
          <div>
            <h3 className="text-xl font-black text-slate-950">Rezervasyon Listesi</h3>
            <p className="text-sm font-semibold text-slate-500">
              Aktif, kapora bekleyen, kaporası tamamlanan ve iptal edilen kayıtları ayrı ayrı inceleyin.
            </p>
          </div>
        </div>

        <div className="mb-5 grid gap-2 md:grid-cols-2 xl:grid-cols-4">
          {reservationTabs.map((tab) => {
            const count = tabCount(tab.value, {
              activeReservations,
              pendingDepositReservations,
              paidDepositReservations,
              cancelledReservations,
            });

            return (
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
                <div className="flex items-center justify-between gap-3">
                  <span className="text-sm font-black">{tab.label}</span>
                  <span
                    className={
                      activeTab === tab.value
                        ? "rounded-full bg-white/15 px-3 py-1 text-xs font-black"
                        : "rounded-full bg-stone-100 px-3 py-1 text-xs font-black text-slate-600"
                    }
                  >
                    {count}
                  </span>
                </div>
                <div className={activeTab === tab.value ? "mt-1 text-xs font-semibold text-slate-300" : "mt-1 text-xs font-semibold text-slate-500"}>
                  {tab.description}
                </div>
              </button>
            );
          })}
        </div>

        {filteredItems.length === 0 ? (
          <div className="empty-state">Bu bölümde gösterilecek rezervasyon yok.</div>
        ) : (
          <div className="grid gap-3">
            {filteredItems.map((reservation) => (
              <ReservationRow
                key={reservation.id}
                reservation={reservation}
                selected={selectedReservationId === reservation.id}
                isClosedOrganization={isClosedOrganization}
                onSelect={(reservationId) => void selectReservation(reservationId)}
                onEdit={startEdit}
                onCancel={(row) => void cancelReservation(row)}
              />
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

function ReservationFormCard({
  editingId,
  event,
  isClosedOrganization,
  reservationForm,
  calculatedDepositAmount,
  onChange,
  onCancelEdit,
  onSubmit,
}: {
  editingId: number | null;
  event: EventItem;
  isClosedOrganization: boolean;
  reservationForm: ReservationRequest;
  calculatedDepositAmount: number;
  onChange: (form: ReservationRequest) => void;
  onCancelEdit: () => void;
  onSubmit: (event: FormEvent) => void;
}) {
  return (
    <section className="section-card">
      <div className="mb-5 flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
        <div>
          <h3 className="text-xl font-black text-slate-950">
            {editingId ? "Rezervasyonu Düzenle" : "Yeni Rezervasyon"}
          </h3>
          <p className="text-sm font-semibold text-slate-500">
            Müşteri, kişi sayısı, masa ve not bilgisini girin. Kapora tutarı kişi sayısına göre otomatik hesaplanır.
          </p>
        </div>

        {editingId && (
          <button type="button" className="btn-secondary" onClick={onCancelEdit}>
            Vazgeç
          </button>
        )}
      </div>

      <form onSubmit={onSubmit} className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
        <Field label="Müşteri adı">
          <input
            className="input-field"
            value={reservationForm.customerName}
            onChange={(e) => onChange({ ...reservationForm, customerName: e.target.value })}
            required
          />
        </Field>

        <Field label="Telefon">
          <input
            className="input-field"
            value={reservationForm.customerPhone}
            onChange={(e) => onChange({ ...reservationForm, customerPhone: e.target.value })}
            required
          />
        </Field>

        <Field label="E-posta">
          <input
            className="input-field"
            type="email"
            value={reservationForm.customerEmail ?? ""}
            onChange={(e) => onChange({ ...reservationForm, customerEmail: e.target.value })}
          />
        </Field>

        <Field label="Kanal">
          <select
            className="input-field"
            value={reservationForm.reservationChannel}
            onChange={(e) => onChange({ ...reservationForm, reservationChannel: e.target.value as ReservationChannel })}
          >
            {reservationChannels.map((channel) => (
              <option key={channel.value} value={channel.value}>
                {channel.label}
              </option>
            ))}
          </select>
        </Field>

        <Field label="Masa">
          <input
            className="input-field"
            value={reservationForm.tableNumber ?? ""}
            onChange={(e) => onChange({ ...reservationForm, tableNumber: e.target.value })}
          />
        </Field>

        <Field label="Kişi sayısı">
          <input
            className="input-field"
            type="number"
            min={1}
            value={reservationForm.guestCount}
            onChange={(e) => onChange({ ...reservationForm, guestCount: Number(e.target.value) })}
            required
          />
        </Field>

        <div className="rounded-3xl border border-stone-200 bg-stone-50 px-4 py-3 xl:col-span-1">
          <div className="field-label">{isClosedOrganization ? "Tahsilat akışı" : "Beklenen kapora"}</div>
          <div className="mt-1 text-2xl font-black text-slate-950">
            {isClosedOrganization ? "Misafir listesi" : formatMoney(calculatedDepositAmount)}
          </div>
          <div className="mt-1 text-xs font-semibold text-slate-500">
            {isClosedOrganization
              ? "Kapalı organizasyonda ödeme bu ekrandan alınmaz."
              : event.depositRequired
                ? `Kişi sayısı x minimum kapora (${formatMoney(event.minimumDepositAmount)})`
                : "Bu etkinlikte kapora zorunlu değil."}
          </div>
        </div>

        <Field label="Not">
          <input
            className="input-field"
            value={reservationForm.notes ?? ""}
            onChange={(e) => onChange({ ...reservationForm, notes: e.target.value })}
          />
        </Field>

        <button className="btn-primary xl:col-span-1">
          {editingId ? "Değişiklikleri Kaydet" : "Rezervasyon Ekle"}
        </button>
      </form>
    </section>
  );
}

function PaymentCard({
  items,
  selectedReservationId,
  selectedReservation,
  payments,
  selectedPaidAmount,
  paymentForm,
  onSelectReservation,
  onChange,
  onSubmit,
  onDeletePayment,
}: {
  items: ReservationItem[];
  selectedReservationId: number | null;
  selectedReservation: ReservationItem | null;
  payments: ReservationPayment[];
  selectedPaidAmount: number;
  paymentForm: ReservationPaymentRequest;
  onSelectReservation: (reservationId: number) => void;
  onChange: (form: ReservationPaymentRequest) => void;
  onSubmit: (event: FormEvent) => void;
  onDeletePayment: (paymentId: number) => void;
}) {
  return (
    <section className="section-card">
      <div className="mb-5">
        <h3 className="text-xl font-black text-slate-950">Kapora Tahsilatı</h3>
        <p className="text-sm font-semibold text-slate-500">
          Kapora tahsilatı eklendiğinde rezervasyonun ödeme durumu güncellenir ve finans hareketi oluşur.
        </p>
      </div>

      <form onSubmit={onSubmit} className="grid gap-3">
        <Field label="Rezervasyon">
          <select
            className="input-field"
            value={selectedReservationId ?? ""}
            onChange={(e) => onSelectReservation(Number(e.target.value))}
            required
          >
            <option value="">Rezervasyon seç</option>
            {items.map((reservation) => (
              <option key={reservation.id} value={reservation.id}>
                {reservation.reservationCode} - {reservation.customerName}
              </option>
            ))}
          </select>
        </Field>

        {selectedReservation && (
          <div className="grid grid-cols-3 gap-2">
            <MiniStat label="Toplam" value={formatMoney(selectedReservation.totalTicketAmount)} />
            <MiniStat label="Ödenen" value={formatMoney(selectedReservation.paidAmount)} />
            <MiniStat label="Kalan" value={formatMoney(selectedReservation.remainingAmount)} />
          </div>
        )}

        <div className="grid gap-3 md:grid-cols-2">
          <Field label="Tutar">
            <input
              className="input-field"
              type="number"
              min={0}
              value={paymentForm.amount}
              onChange={(e) => onChange({ ...paymentForm, amount: Number(e.target.value) })}
              required
            />
          </Field>

          <Field label="Ödeme tarihi">
            <input
              className="input-field"
              type="date"
              value={paymentForm.paymentDate}
              onChange={(e) => onChange({ ...paymentForm, paymentDate: e.target.value })}
              required
            />
          </Field>

          <Field label="Yöntem">
            <select
              className="input-field"
              value={paymentForm.paymentMethod}
              onChange={(e) => onChange({ ...paymentForm, paymentMethod: e.target.value as ReservationPaymentRequest["paymentMethod"] })}
              required
            >
              <option value="BANK_TRANSFER">Havale / EFT</option>
              <option value="CASH">Nakit</option>
              <option value="CREDIT_CARD">Kredi kartı</option>
              <option value="OTHER">Diğer</option>
            </select>
          </Field>

          <Field label="Banka referansı">
            <input
              className="input-field"
              value={paymentForm.bankReference ?? ""}
              onChange={(e) => onChange({ ...paymentForm, bankReference: e.target.value })}
            />
          </Field>
        </div>

        <Field label="Açıklama">
          <input
            className="input-field"
            value={paymentForm.description ?? ""}
            onChange={(e) => onChange({ ...paymentForm, description: e.target.value })}
          />
        </Field>

        <button className="btn-success" disabled={!selectedReservationId}>
          Tahsilat Ekle
        </button>
      </form>

      <div className="mt-6 border-t border-stone-200 pt-5">
        <div className="mb-3 flex items-center justify-between gap-3">
          <div>
            <h4 className="font-black text-slate-950">Seçili Rezervasyon Tahsilatları</h4>
            <p className="text-xs font-semibold text-slate-500">Toplam: {formatMoney(selectedPaidAmount)}</p>
          </div>
        </div>

        {payments.length === 0 ? (
          <div className="empty-state !p-5">Seçili rezervasyon için tahsilat yok.</div>
        ) : (
          <div className="space-y-2">
            {payments.map((payment) => (
              <div key={payment.id} className="rounded-2xl border border-stone-200 bg-white p-3">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="font-black text-slate-950">{formatMoney(payment.amount)}</div>
                    <div className="mt-1 text-xs font-semibold text-slate-500">
                      {payment.paymentDate} · {statusLabel(payment.paymentMethod)}
                    </div>
                    {(payment.bankReference || payment.description) && (
                      <div className="mt-1 text-xs text-slate-500">
                        {[payment.bankReference, payment.description].filter(Boolean).join(" · ")}
                      </div>
                    )}
                  </div>

                  <button
                    type="button"
                    className="rounded-2xl bg-red-50 px-3 py-2 text-xs font-black text-red-700"
                    onClick={() => onDeletePayment(payment.id)}
                  >
                    Sil
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}

function ClosedOrganizationInfo({ event }: { event: EventItem }) {
  return (
    <section className="section-card">
      <h3 className="text-xl font-black text-slate-950">Kapalı Organizasyon</h3>
      <p className="mt-2 text-sm font-semibold text-slate-500">
        Bu etkinlikte rezervasyonlar sadece misafir listesi olarak kullanılır. Tahsilat, anlaşma bedeli veya cari belge akışı üzerinden takip edilmelidir.
      </p>

      <div className="mt-5 grid gap-3">
        <MiniStat label="Anlaşma bedeli" value={formatMoney(event.agreedRevenue)} />
        <MiniStat label="Beklenen kişi" value={event.expectedGuestCount} />
        <MiniStat label="Mekân" value={event.venueName || "-"} />
      </div>

      <Link to={`/events/${event.id}/setup`} className="btn-secondary mt-5 w-full">
        Gelir Planını Aç
      </Link>
    </section>
  );
}

function ReservationRow({
  reservation,
  selected,
  isClosedOrganization,
  onSelect,
  onEdit,
  onCancel,
}: {
  reservation: ReservationItem;
  selected: boolean;
  isClosedOrganization: boolean;
  onSelect: (reservationId: number) => void;
  onEdit: (reservation: ReservationItem) => void;
  onCancel: (reservation: ReservationItem) => void;
}) {
  const remainingAmount = Number(reservation.remainingAmount || 0);

  return (
    <div
      className={
        selected
          ? "rounded-3xl border-2 border-orange-300 bg-orange-50 p-4"
          : "rounded-3xl border border-stone-200 bg-white p-4"
      }
    >
      <div className="grid gap-4 xl:grid-cols-[1.3fr_0.8fr_0.8fr_1fr_auto] xl:items-center">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-base font-black text-slate-950">{reservation.customerName}</span>
            <span className="rounded-full bg-stone-100 px-3 py-1 text-xs font-black text-slate-600">
              {reservation.reservationCode}
            </span>
          </div>
          <div className="mt-1 text-sm font-semibold text-slate-500">
            {reservation.customerPhone} {reservation.customerEmail ? `· ${reservation.customerEmail}` : ""}
          </div>
          {reservation.notes && <div className="mt-1 text-xs text-slate-500">Not: {reservation.notes}</div>}
        </div>

        <div className="grid grid-cols-2 gap-2 md:grid-cols-3 xl:grid-cols-1">
          <SmallInfo label="Kanal" value={channelLabel(reservation.reservationChannel)} />
          <SmallInfo label="Kişi" value={reservation.guestCount} />
          <SmallInfo label="Masa" value={reservation.tableNumber || "-"} />
        </div>

        <div className="grid grid-cols-2 gap-2 xl:grid-cols-1">
          <SmallInfo label="Toplam" value={formatMoney(reservation.totalTicketAmount)} />
          <SmallInfo label="Ödenen" value={formatMoney(reservation.paidAmount)} />
        </div>

        <div>
          <div className="flex flex-wrap gap-2">
            <span className={pillClass(reservation.depositStatus)}>{depositStatusLabel(reservation.depositStatus)}</span>
            <span className={pillClass(reservation.reservationStatus)}>{reservationStatusLabel(reservation.reservationStatus)}</span>
          </div>
          {!isClosedOrganization && remainingAmount > 0 && (
            <div className="mt-2 text-sm font-black text-amber-700">Kalan: {formatMoney(remainingAmount)}</div>
          )}
        </div>

        <div className="flex flex-wrap gap-2 xl:justify-end">
          {!isClosedOrganization && (
            <button type="button" className="btn-secondary !px-3 !py-2" onClick={() => onSelect(reservation.id)}>
              Tahsilat
            </button>
          )}
          <button type="button" className="btn-secondary !px-3 !py-2" onClick={() => onEdit(reservation)}>
            Düzenle
          </button>
          {reservation.reservationStatus !== "CANCELLED" && (
            <button
              type="button"
              className="rounded-2xl bg-red-50 px-3 py-2 text-sm font-bold text-red-700"
              onClick={() => onCancel(reservation)}
            >
              İptal
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

function Metric({ title, value, hint }: { title: string; value: ReactNode; hint?: ReactNode }) {
  return (
    <div className="metric-card">
      <div className="metric-label">{title}</div>
      <div className="metric-value">{value}</div>
      {hint && <div className="mt-1 text-xs font-semibold text-slate-500">{hint}</div>}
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

function MiniStat({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="rounded-2xl border border-stone-200 bg-white px-4 py-3">
      <div className="text-xs font-black uppercase tracking-[0.12em] text-slate-400">{label}</div>
      <div className="mt-1 text-sm font-black text-slate-950">{value}</div>
    </div>
  );
}

function SmallInfo({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div>
      <div className="text-[11px] font-black uppercase tracking-[0.12em] text-slate-400">{label}</div>
      <div className="text-sm font-black text-slate-800">{value}</div>
    </div>
  );
}

function tabCount(
  tab: ReservationTab,
  counts: {
    activeReservations: ReservationItem[];
    pendingDepositReservations: ReservationItem[];
    paidDepositReservations: ReservationItem[];
    cancelledReservations: ReservationItem[];
  }
) {
  switch (tab) {
    case "pending":
      return counts.pendingDepositReservations.length;
    case "paid":
      return counts.paidDepositReservations.length;
    case "cancelled":
      return counts.cancelledReservations.length;
    case "active":
    default:
      return counts.activeReservations.length;
  }
}

function channelLabel(value: ReservationChannel) {
  return reservationChannels.find((channel) => channel.value === value)?.label ?? value;
}

function depositStatusLabel(value?: string | null) {
  switch (value) {
    case "PENDING":
      return "Kapora bekliyor";
    case "PARTIALLY_PAID":
      return "Kısmi kapora";
    case "PAID":
      return "Kapora tamam";
    case "REFUNDED":
      return "İade edildi";
    default:
      return statusLabel(value);
  }
}

function reservationStatusLabel(value?: string | null) {
  switch (value) {
    case "ACTIVE":
      return "Aktif";
    case "CANCELLED":
      return "İptal";
    case "NO_SHOW":
      return "Gelmedi";
    case "COMPLETED":
      return "Tamamlandı";
    default:
      return statusLabel(value);
  }
}
