import { useEffect, useMemo, useState, type FormEvent, type ReactNode } from "react";
import { Link } from "react-router-dom";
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
import { SelectBox, type SelectBoxOption } from "../components/ui/SelectBox";

const today = () => new Date().toISOString().slice(0, 10);

const reservationChannels: Array<{ value: ReservationChannel; label: string }> = [
  { value: "PHONE", label: "Telefon" },
  { value: "WHATSAPP", label: "WhatsApp" },
  { value: "INSTAGRAM", label: "Instagram" },
  { value: "WALK_IN", label: "Walk-in" },
  { value: "AUTOMATIC", label: "Otomatik" },
  { value: "OTHER", label: "Diğer" },
];

const reservationChannelLabels: Record<ReservationChannel, string> = {
  PHONE: "Telefon",
  WHATSAPP: "WhatsApp",
  INSTAGRAM: "Instagram",
  WALK_IN: "Walk-in",
  AUTOMATIC: "Otomatik",
  OTHER: "Diğer",
};

const paymentMethodLabels: Record<ReservationPaymentRequest["paymentMethod"], string> = {
  BANK_TRANSFER: "Havale / EFT",
  CASH: "Nakit",
  CREDIT_CARD: "Kredi Kartı",
  OTHER: "Diğer",
};

const initialReservationForm: ReservationRequest & { eventId: number } = {
  eventId: 0,
  customerName: "",
  customerPhone: "",
  customerEmail: "",
  guestCount: 2,
  reservationChannel: "PHONE",
  tableNumber: "",
  notes: "",
};

const initialPaymentForm: ReservationPaymentRequest = {
  amount: 0,
  paymentDate: today(),
  paymentMethod: "BANK_TRANSFER",
  bankReference: "",
  description: "",
};

export function DepositTrackingPage() {
  const [items, setItems] = useState<ReservationItem[]>([]);
  const [events, setEvents] = useState<EventItem[]>([]);
  const [payments, setPayments] = useState<ReservationPayment[]>([]);

  const [selectedDate, setSelectedDate] = useState(today());
  const [selectedEventId, setSelectedEventId] = useState<number | "ALL">("ALL");
  const [search, setSearch] = useState("");
  const [depositFilter, setDepositFilter] = useState<"ALL" | ReservationItem["depositStatus"]>(
    "ALL"
  );
  const [channelFilter, setChannelFilter] = useState<"ALL" | ReservationChannel>("ALL");

  const [reservationForm, setReservationForm] = useState(initialReservationForm);
  const [paymentForm, setPaymentForm] = useState<ReservationPaymentRequest>(initialPaymentForm);
  const [selectedReservationId, setSelectedReservationId] = useState<number | null>(null);

  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [savingReservation, setSavingReservation] = useState(false);
  const [savingPayment, setSavingPayment] = useState(false);

  const load = async () => {
    setLoading(true);
    setError("");

    try {
      const [reservationRes, eventRes] = await Promise.all([
        reservationApi.listAll(),
        eventApi.list(),
      ]);

      const reservationRows = (reservationRes.data as ApiResponse<ReservationItem[]>).data;
      const eventRows = (eventRes.data as ApiResponse<EventItem[]>).data;

      setItems(reservationRows);
      setEvents(eventRows);

      const defaultEvent =
        eventRows.find(
          (event) =>
            event.eventDate === selectedDate &&
            event.status !== "CANCELLED" &&
            event.status !== "COMPLETED"
        ) ??
        eventRows.find(
          (event) => event.status !== "CANCELLED" && event.status !== "COMPLETED"
        );

      setReservationForm((prev) => ({
        ...prev,
        eventId: prev.eventId || defaultEvent?.id || 0,
      }));

      const selectedStillExists =
        selectedReservationId &&
        reservationRows.some((reservation) => reservation.id === selectedReservationId);

      const nextSelectedId = selectedStillExists
        ? selectedReservationId
        : reservationRows.find((reservation) => reservation.eventDate === selectedDate)?.id ??
          reservationRows[0]?.id ??
          null;

      setSelectedReservationId(nextSelectedId);

      if (nextSelectedId) {
        const paymentRes = await reservationApi.payments(nextSelectedId);
        setPayments((paymentRes.data as ApiResponse<ReservationPayment[]>).data);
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
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const activeEvents = useMemo(
    () =>
      events
        .filter((event) => event.status !== "CANCELLED" && event.status !== "COMPLETED")
        .sort(
          (a, b) =>
            a.eventDate.localeCompare(b.eventDate) || a.title.localeCompare(b.title)
        ),
    [events]
  );

  const selectedReservationEvent = useMemo(
    () => activeEvents.find((event) => event.id === reservationForm.eventId) ?? null,
    [activeEvents, reservationForm.eventId]
  );

  const isClosedOrganization =
    selectedReservationEvent?.revenueModel === "CLOSED_ORGANIZATION";

  const calculatedDepositAmount = useMemo(() => {
    if (isClosedOrganization || !selectedReservationEvent?.depositRequired) return 0;

    return (
      Number(selectedReservationEvent.minimumDepositAmount || 0) *
      Number(reservationForm.guestCount || 0)
    );
  }, [isClosedOrganization, reservationForm.guestCount, selectedReservationEvent]);

  const sortedItems = useMemo(
    () =>
      [...items].sort(
        (a, b) =>
          a.eventDate.localeCompare(b.eventDate) ||
          a.eventTitle.localeCompare(b.eventTitle) ||
          a.customerName.localeCompare(b.customerName)
      ),
    [items]
  );

  const filteredItems = useMemo(() => {
    const query = search.trim().toLocaleLowerCase("tr-TR");

    return sortedItems.filter((item) => {
      const matchesDate = item.eventDate === selectedDate;
      const matchesEvent =
        selectedEventId === "ALL" || item.eventId === Number(selectedEventId);
      const matchesDeposit =
        depositFilter === "ALL" || item.depositStatus === depositFilter;
      const matchesChannel =
        channelFilter === "ALL" || item.reservationChannel === channelFilter;
      const matchesSearch =
        !query ||
        [
          item.customerName,
          item.customerPhone,
          item.eventTitle,
          item.reservationCode,
          item.tableNumber || "",
        ].some((value) => value.toLocaleLowerCase("tr-TR").includes(query));

      return (
        matchesDate &&
        matchesEvent &&
        matchesDeposit &&
        matchesChannel &&
        matchesSearch
      );
    });
  }, [channelFilter, depositFilter, search, selectedDate, selectedEventId, sortedItems]);

  const totals = useMemo(
    () => ({
      reservationCount: filteredItems.length,
      guestCount: filteredItems.reduce((sum, item) => sum + Number(item.guestCount || 0), 0),
      paidAmount: filteredItems.reduce((sum, item) => sum + Number(item.paidAmount || 0), 0),
      remainingAmount: filteredItems.reduce(
        (sum, item) => sum + Number(item.remainingAmount || 0),
        0
      ),
      pendingDeposits: filteredItems.filter(
        (item) => item.reservationStatus === "ACTIVE" && item.depositStatus !== "PAID"
      ).length,
    }),
    [filteredItems]
  );

  const selectedReservation = useMemo(
    () => items.find((item) => item.id === selectedReservationId) ?? null,
    [items, selectedReservationId]
  );

  const activeEventOptions = useMemo<SelectBoxOption<number>[]>(
    () =>
      activeEvents.map((event) => ({
        value: event.id,
        label: event.title,
        description: `${event.eventDate}${event.startTime ? ` • ${event.startTime}` : ""}`,
        badge: event.venueName,
      })),
    [activeEvents]
  );

  const filterEventOptions = useMemo<SelectBoxOption<number | "ALL">[]>(
    () => [
      {
        value: "ALL",
        label: "Tüm etkinlikler",
        description: "Seçili gündeki tüm rezervasyonlar",
      },
      ...events
        .filter((event) => event.eventDate === selectedDate)
        .map((event) => ({
          value: event.id,
          label: event.title,
          description: `${event.eventDate}${event.startTime ? ` • ${event.startTime}` : ""}`,
          badge: event.venueName,
        })),
    ],
    [events, selectedDate]
  );

  const reservationChannelOptionsForSelect = useMemo<SelectBoxOption<ReservationChannel>[]>(
    () =>
      reservationChannels.map((channel) => ({
        value: channel.value,
        label: channel.label,
      })),
    []
  );

  const depositFilterOptions = useMemo<
    SelectBoxOption<"ALL" | ReservationItem["depositStatus"]>[]
  >(
    () => [
      { value: "ALL", label: "Hepsi" },
      { value: "PENDING", label: "Bekliyor" },
      { value: "PARTIALLY_PAID", label: "Kısmi Ödendi" },
      { value: "PAID", label: "Ödendi" },
      { value: "REFUNDED", label: "İade" },
    ],
    []
  );

  const channelFilterOptions = useMemo<SelectBoxOption<"ALL" | ReservationChannel>[]>(
    () => [
      { value: "ALL", label: "Hepsi" },
      ...reservationChannels.map((channel) => ({
        value: channel.value,
        label: channel.label,
      })),
    ],
    []
  );

  const reservationOptions = useMemo<SelectBoxOption<number>[]>(
    () =>
      items
        .filter((item) => item.reservationStatus === "ACTIVE")
        .map((item) => ({
          value: item.id,
          label: item.customerName,
          description: `${item.eventDate} • ${item.eventTitle} • ${item.reservationCode}`,
          badge: formatMoney(item.remainingAmount),
        })),
    [items]
  );

  const paymentMethodOptionsForSelect = useMemo<
    SelectBoxOption<ReservationPaymentRequest["paymentMethod"]>[]
  >(
    () => [
      { value: "BANK_TRANSFER", label: "Havale / EFT" },
      { value: "CASH", label: "Nakit" },
      { value: "CREDIT_CARD", label: "Kredi Kartı" },
      { value: "OTHER", label: "Diğer" },
    ],
    []
  );

  const selectReservationForPayment = async (reservationId: number) => {
    setSelectedReservationId(reservationId);

    const reservation = items.find((item) => item.id === reservationId);
    if (reservation) {
      setPaymentForm((prev) => ({
        ...prev,
        amount: Number(reservation.remainingAmount || reservation.depositAmount || 0),
        description: `${reservation.customerName} kapora ödemesi`,
      }));
    }

    try {
      const paymentRes = await reservationApi.payments(reservationId);
      setPayments((paymentRes.data as ApiResponse<ReservationPayment[]>).data);
    } catch (err) {
      setError(resolveApiError(err));
    }
  };

  const saveReservation = async (e: FormEvent) => {
    e.preventDefault();

    if (!reservationForm.eventId) {
      setError("Rezervasyon için önce bir etkinlik seçin.");
      return;
    }

    setSavingReservation(true);
    setError("");

    try {
      await reservationApi.create(reservationForm.eventId, {
        customerName: reservationForm.customerName,
        customerPhone: reservationForm.customerPhone,
        customerEmail: reservationForm.customerEmail || undefined,
        guestCount: Number(reservationForm.guestCount),
        reservationChannel: reservationForm.reservationChannel,
        tableNumber: reservationForm.tableNumber || undefined,
        depositAmount: calculatedDepositAmount || undefined,
        notes: reservationForm.notes || undefined,
      });

      setReservationForm({
        ...initialReservationForm,
        eventId: reservationForm.eventId,
      });

      await load();
    } catch (err) {
      setError(resolveApiError(err));
    } finally {
      setSavingReservation(false);
    }
  };

  const savePayment = async (e: FormEvent) => {
    e.preventDefault();

    if (!selectedReservationId) {
      setError("Kapora girmek için önce bir rezervasyon seçin.");
      return;
    }

    setSavingPayment(true);
    setError("");

    try {
      await reservationApi.createPayment(selectedReservationId, {
        amount: Number(paymentForm.amount),
        paymentDate: paymentForm.paymentDate,
        paymentMethod: paymentForm.paymentMethod,
        bankReference: paymentForm.bankReference || undefined,
        description: paymentForm.description || undefined,
      });

      setPaymentForm(initialPaymentForm);
      await load();
    } catch (err) {
      setError(resolveApiError(err));
    } finally {
      setSavingPayment(false);
    }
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
    if (!window.confirm("Ödeme silinsin mi? Kapora durumu yeniden hesaplanacak.")) return;

    setError("");

    try {
      await reservationApi.deletePayment(paymentId);
      await load();
    } catch (err) {
      setError(resolveApiError(err));
    }
  };

  if (loading) {
    return (
      <div className="rounded-3xl bg-white p-6 text-sm font-bold text-slate-600 shadow-sm">
        Rezervasyonlar yükleniyor...
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <section className="rounded-[2rem] border border-stone-200 bg-white p-6 shadow-sm">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
          <div>
            <p className="text-xs font-black uppercase tracking-[0.3em] text-orange-500">
              Rezervasyon / Kapora
            </p>
            <h1 className="mt-2 text-3xl font-black text-slate-950">Kapora Takibi</h1>
            <p className="mt-1 text-sm font-semibold text-slate-500">
              Gelen rezervasyonları kaydedin, kapora bekleyenleri görün ve ödemeleri tek yerden takip edin.
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            <Link
              to="/events"
              className="rounded-2xl border border-stone-200 px-4 py-2 text-sm font-black text-slate-700 hover:bg-stone-50"
            >
              Etkinlikler
            </Link>

            <Link
              to="/"
              className="rounded-2xl border border-stone-200 px-4 py-2 text-sm font-black text-slate-700 hover:bg-stone-50"
            >
              Bugüne Dön
            </Link>
          </div>
        </div>

        {error && (
          <div className="mt-4 rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-bold text-red-700">
            {error}
          </div>
        )}
      </section>

      <section className="grid gap-4 md:grid-cols-2 xl:grid-cols-5">
        <Metric title="Rezervasyon" value={totals.reservationCount} />
        <Metric title="Misafir" value={totals.guestCount} />
        <Metric title="Alınan Kapora" value={formatMoney(totals.paidAmount)} />
        <Metric title="Kalan Tahsilat" value={formatMoney(totals.remainingAmount)} />
        <Metric title="Kapora Bekleyen" value={totals.pendingDeposits} />
      </section>

      <section className="grid gap-6 xl:grid-cols-2">
        <div className="rounded-[2rem] border border-stone-200 bg-white p-6 shadow-sm">
          <div className="mb-5">
            <h2 className="text-lg font-black text-slate-950">Hızlı Rezervasyon Kaydı</h2>
            <p className="text-sm text-slate-500">
              Yeni rezervasyonu buradan oluşturun. Alan kutuları özellikle belirginleştirildi; kayıt sonrası listede kapora durumunu takip edin.
            </p>
          </div>

          <form onSubmit={saveReservation} className="grid gap-4 md:grid-cols-2">
            <div className="md:col-span-2">
              <SelectBox
                label="Etkinlik"
                value={reservationForm.eventId || ""}
                options={activeEventOptions}
                placeholder="Etkinlik seç"
                searchable
                onChange={(value) =>
                  setReservationForm({
                    ...reservationForm,
                    eventId: Number(value),
                  })
                }
              />
            </div>

            <Field label="Müşteri Adı">
              <input
                className="input-field"
                value={reservationForm.customerName}
                onChange={(e) =>
                  setReservationForm({
                    ...reservationForm,
                    customerName: e.target.value,
                  })
                }
                required
              />
            </Field>

            <Field label="Telefon">
              <input
                className="input-field"
                value={reservationForm.customerPhone}
                onChange={(e) =>
                  setReservationForm({
                    ...reservationForm,
                    customerPhone: e.target.value,
                  })
                }
                required
              />
            </Field>

            <SelectBox
              label="Kanal"
              value={reservationForm.reservationChannel}
              options={reservationChannelOptionsForSelect}
              onChange={(value) =>
                setReservationForm({
                  ...reservationForm,
                  reservationChannel: value,
                })
              }
            />

            <Field label="Kişi Sayısı">
              <input
                className="input-field"
                type="number"
                min="1"
                value={reservationForm.guestCount}
                onChange={(e) =>
                  setReservationForm({
                    ...reservationForm,
                    guestCount: Number(e.target.value),
                  })
                }
                required
              />
            </Field>

            <Field label="Masa">
              <input
                className="input-field"
                value={reservationForm.tableNumber || ""}
                onChange={(e) =>
                  setReservationForm({
                    ...reservationForm,
                    tableNumber: e.target.value,
                  })
                }
              />
            </Field>

            <Field label="E-posta">
              <input
                className="input-field"
                type="email"
                value={reservationForm.customerEmail || ""}
                onChange={(e) =>
                  setReservationForm({
                    ...reservationForm,
                    customerEmail: e.target.value,
                  })
                }
              />
            </Field>

            <div className="rounded-3xl border border-stone-200 bg-stone-50 p-4 md:col-span-2">
              <div className="text-xs font-black uppercase tracking-[0.18em] text-slate-400">
                {isClosedOrganization ? "Tahsilat Akışı" : "Otomatik Kapora"}
              </div>
              <div className="mt-1 text-2xl font-black text-slate-950">
                {isClosedOrganization ? "Misafir listesi" : formatMoney(calculatedDepositAmount)}
              </div>
              <div className="mt-1 text-sm text-slate-500">
                {isClosedOrganization
                  ? "Kapalı organizasyonlarda rezervasyon kaydı sadece kişi takibi içindir. Tahsilatı etkinlik gelirlerinden takip edin."
                  : selectedReservationEvent?.depositRequired
                    ? `Kişi sayısı x minimum kapora (${formatMoney(
                        selectedReservationEvent.minimumDepositAmount || 0
                      )})`
                    : "Bu etkinlikte kapora zorunlu değil."}
              </div>
            </div>

            <div className="md:col-span-2">
              <Field label="Not">
                <textarea
                  className="input-field min-h-24"
                  value={reservationForm.notes || ""}
                  onChange={(e) =>
                    setReservationForm({
                      ...reservationForm,
                      notes: e.target.value,
                    })
                  }
                />
              </Field>
            </div>

            <div className="md:col-span-2">
              <button
                disabled={savingReservation}
                className="w-full rounded-2xl bg-slate-950 py-3 text-sm font-black text-white disabled:opacity-50"
              >
                {savingReservation ? "Kaydediliyor..." : "Rezervasyon Kaydı Oluştur"}
              </button>
            </div>
          </form>
        </div>

        <div className="rounded-[2rem] border border-stone-200 bg-white p-6 shadow-sm">
          <div className="mb-5">
            <h2 className="text-lg font-black text-slate-950">Kapora / Ödeme Ekle</h2>
            <p className="text-sm text-slate-500">
              Seçili rezervasyona kapora veya ödeme kaydı girin.
            </p>
          </div>

          <form onSubmit={savePayment} className="grid gap-4 md:grid-cols-2">
            <div className="md:col-span-2">
              <SelectBox
                label="Rezervasyon"
                value={selectedReservationId ?? ""}
                options={reservationOptions}
                placeholder="Rezervasyon seç"
                searchable
                onChange={(value) => selectReservationForPayment(Number(value))}
              />
            </div>

            {selectedReservation && (
              <div className="rounded-3xl border border-stone-200 bg-stone-50 p-4 md:col-span-2">
                <div className="font-black text-slate-950">
                  {selectedReservation.customerName}
                </div>
                <div className="mt-1 text-sm text-slate-500">
                  {selectedReservation.eventTitle} • Kalan:{" "}
                  {formatMoney(selectedReservation.remainingAmount)}
                </div>
              </div>
            )}

            <Field label="Tutar">
              <input
                className="input-field"
                type="number"
                min="0"
                step="0.01"
                value={paymentForm.amount}
                onChange={(e) =>
                  setPaymentForm({
                    ...paymentForm,
                    amount: Number(e.target.value),
                  })
                }
                required
              />
            </Field>

            <Field label="Tarih">
              <input
                className="input-field"
                type="date"
                value={paymentForm.paymentDate}
                onChange={(e) =>
                  setPaymentForm({
                    ...paymentForm,
                    paymentDate: e.target.value,
                  })
                }
                required
              />
            </Field>

            <SelectBox
              label="Ödeme Yöntemi"
              value={paymentForm.paymentMethod}
              options={paymentMethodOptionsForSelect}
              onChange={(value) =>
                setPaymentForm({
                  ...paymentForm,
                  paymentMethod: value,
                })
              }
            />

            <Field label="Banka / Dekont No">
              <input
                className="input-field"
                value={paymentForm.bankReference || ""}
                onChange={(e) =>
                  setPaymentForm({
                    ...paymentForm,
                    bankReference: e.target.value,
                  })
                }
              />
            </Field>

            <div className="md:col-span-2">
              <Field label="Açıklama">
                <input
                  className="input-field"
                  value={paymentForm.description || ""}
                  onChange={(e) =>
                    setPaymentForm({
                      ...paymentForm,
                      description: e.target.value,
                    })
                  }
                />
              </Field>
            </div>

            <div className="md:col-span-2">
              <button
                disabled={savingPayment || !selectedReservationId}
                className="w-full rounded-2xl bg-emerald-700 py-3 text-sm font-black text-white disabled:opacity-50"
              >
                {savingPayment ? "Kaydediliyor..." : "Ödemeyi Kaydet"}
              </button>
            </div>
          </form>

          <div className="mt-6 rounded-3xl border border-stone-200 p-4">
            <h3 className="text-sm font-black text-slate-950">Seçili Rezervasyon Ödemeleri</h3>

            {payments.length === 0 ? (
              <p className="mt-3 text-sm font-bold text-slate-500">
                Seçili rezervasyon için ödeme yok.
              </p>
            ) : (
              <div className="mt-3 space-y-2">
                {payments.map((payment) => (
                  <div
                    key={payment.id}
                    className="flex items-center justify-between gap-3 rounded-2xl bg-stone-50 px-3 py-2"
                  >
                    <div>
                      <div className="text-sm font-black text-slate-950">
                        {formatMoney(payment.amount)}
                      </div>
                      <div className="text-xs font-bold text-slate-500">
                        {payment.paymentDate} • {paymentMethodLabels[payment.paymentMethod]}
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => deletePayment(payment.id)}
                      className="rounded-xl border border-red-200 bg-red-50 px-3 py-1 text-xs font-black text-red-700"
                    >
                      Sil
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </section>

      <section className="rounded-[2rem] border border-stone-200 bg-white p-6 shadow-sm">
        <div className="mb-5 grid gap-4 lg:grid-cols-5">
          <Field label="Gün">
            <input
              className="input-field"
              type="date"
              value={selectedDate}
              onChange={(e) => setSelectedDate(e.target.value)}
            />
          </Field>

          <SelectBox
            label="Etkinlik"
            value={selectedEventId}
            options={filterEventOptions}
            placeholder="Etkinlik seç"
            searchable
            onChange={(value) => setSelectedEventId(value)}
          />

          <SelectBox
            label="Kapora Durumu"
            value={depositFilter}
            options={depositFilterOptions}
            onChange={(value) => setDepositFilter(value)}
          />

          <SelectBox
            label="Kanal"
            value={channelFilter}
            options={channelFilterOptions}
            onChange={(value) => setChannelFilter(value)}
          />

          <Field label="Ara">
            <input
              className="input-field"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Müşteri, telefon, etkinlik"
            />
          </Field>
        </div>

        <div className="mb-5 flex flex-col gap-2 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <h2 className="text-lg font-black text-slate-950">Rezervasyon Listesi</h2>
            <p className="text-sm text-slate-500">
              Seçili gün ve filtrelere göre rezervasyonlar.
            </p>
          </div>

          <div className="rounded-2xl bg-stone-50 px-4 py-2 text-sm font-black text-slate-700">
            Kalan Tahsilat: {formatMoney(totals.remainingAmount)}
          </div>
        </div>

        {filteredItems.length === 0 ? (
          <div className="rounded-3xl border border-dashed border-stone-300 p-8 text-center text-sm font-bold text-slate-500">
            Bu gün ve filtreler için rezervasyon yok.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[980px] text-sm">
              <thead>
                <tr className="border-b border-stone-200 text-left text-xs uppercase tracking-[0.16em] text-slate-400">
                  <th className="py-3">Kod</th>
                  <th>Müşteri</th>
                  <th>Etkinlik</th>
                  <th>Kanal</th>
                  <th className="text-center">Kişi / Masa</th>
                  <th className="text-right">Kapora</th>
                  <th className="text-right">Ödenen</th>
                  <th className="text-right">Kalan</th>
                  <th>Durum</th>
                  <th className="text-right">İşlem</th>
                </tr>
              </thead>

              <tbody>
                {filteredItems.map((row) => (
                  <tr key={row.id} className="border-b border-stone-100 align-middle">
                    <td className="py-4 font-black text-slate-950">{row.reservationCode}</td>

                    <td>
                      <div className="font-black text-slate-950">{row.customerName}</div>
                      <div className="text-xs font-bold text-slate-400">{row.customerPhone}</div>
                    </td>

                    <td>
                      <div className="font-bold text-slate-700">{row.eventTitle}</div>
                      <div className="text-xs text-slate-400">{row.eventDate}</div>
                    </td>

                    <td>{reservationChannelLabels[row.reservationChannel]}</td>

                    <td className="text-center font-black text-slate-950">
                      {row.guestCount} / {row.tableNumber || "-"}
                    </td>

                    <td className="text-right font-bold text-slate-700">
                      {formatMoney(row.depositAmount)}
                    </td>

                    <td className="text-right font-bold text-emerald-700">
                      {formatMoney(row.paidAmount)}
                    </td>

                    <td className="text-right font-bold text-orange-700">
                      {formatMoney(row.remainingAmount)}
                    </td>

                    <td>
                      <div className="flex flex-col gap-1">
                        <span className={pillClass(row.depositStatus)}>
                          {statusLabel(row.depositStatus)}
                        </span>
                        {row.reservationStatus !== "ACTIVE" && (
                          <span className={pillClass(row.reservationStatus)}>
                            {statusLabel(row.reservationStatus)}
                          </span>
                        )}
                      </div>
                    </td>

                    <td className="text-right">
                      <div className="flex justify-end gap-2">
                        {row.reservationStatus === "ACTIVE" && row.depositStatus !== "PAID" && (
                          <button
                            type="button"
                            onClick={() => {
                              selectReservationForPayment(row.id);
                              window.scrollTo({ top: 0, behavior: "smooth" });
                            }}
                            className="rounded-xl bg-emerald-700 px-3 py-2 text-xs font-black text-white"
                          >
                            Kapora Gir
                          </button>
                        )}

                        <Link
                          to={`/events/${row.eventId}/reservations`}
                          className="rounded-xl border border-stone-200 px-3 py-2 text-xs font-black text-slate-700 hover:bg-stone-50"
                        >
                          Aç
                        </Link>

                        {row.reservationStatus === "ACTIVE" && (
                          <button
                            type="button"
                            onClick={() => cancelReservation(row)}
                            className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-black text-red-700"
                          >
                            İptal
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}

function Metric({ title, value }: { title: string; value: string | number }) {
  return (
    <div className="rounded-[2rem] border border-stone-200 bg-white p-6 shadow-sm">
      <div className="text-xs font-black uppercase tracking-[0.18em] text-slate-400">
        {title}
      </div>
      <div className="mt-2 text-2xl font-black text-slate-950">{value}</div>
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