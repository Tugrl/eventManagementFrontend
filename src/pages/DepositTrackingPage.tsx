import { useEffect, useMemo, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { eventApi } from "../api/eventApi";
import { reservationApi } from "../api/reservationApi";
import type { ApiResponse } from "../types/api";
import { resolveApiError } from "../types/api";
import type { EventItem } from "../types/event";
import type { ReservationChannel, ReservationItem } from "../types/reservation";
import { formatMoney, pillClass, statusLabel } from "../utils";

const today = () => new Date().toISOString().slice(0, 10);

const reservationChannels: Record<ReservationChannel, string> = {
  PHONE: "Telefon",
  WHATSAPP: "WhatsApp",
  INSTAGRAM: "Instagram",
  WALK_IN: "Walk-in",
  AUTOMATIC: "Otomatik",
  OTHER: "Diger"
};

const reservationChannelOptions: Array<{ value: ReservationChannel; label: string }> = [
  { value: "PHONE", label: "Telefon" },
  { value: "WHATSAPP", label: "WhatsApp" },
  { value: "INSTAGRAM", label: "Instagram" },
  { value: "WALK_IN", label: "Walk-in" },
  { value: "AUTOMATIC", label: "Otomatik" },
  { value: "OTHER", label: "Diger" }
];

const initialReservationForm = {
  eventId: 0,
  customerName: "",
  customerPhone: "",
  customerEmail: "",
  guestCount: 2,
  reservationChannel: "PHONE" as ReservationChannel,
  tableNumber: "",
  notes: ""
};

export function DepositTrackingPage() {
  const [items, setItems] = useState<ReservationItem[]>([]);
  const [events, setEvents] = useState<EventItem[]>([]);
  const [selectedDate, setSelectedDate] = useState(today());
  const [search, setSearch] = useState("");
  const [depositFilter, setDepositFilter] = useState<"ALL" | ReservationItem["depositStatus"]>("ALL");
  const [channelFilter, setChannelFilter] = useState<"ALL" | ReservationChannel>("ALL");
  const [reservationForm, setReservationForm] = useState(initialReservationForm);
  const [error, setError] = useState("");
  const [savingReservation, setSavingReservation] = useState(false);

  const load = async () => {
    const [reservationRes, eventRes] = await Promise.all([
      reservationApi.listAll(),
      eventApi.list()
    ]);
    const reservationRows = (reservationRes.data as ApiResponse<ReservationItem[]>).data;
    const eventRows = (eventRes.data as ApiResponse<EventItem[]>).data;
    setItems(reservationRows);
    setEvents(eventRows);
    setReservationForm((prev) => ({
      ...prev,
      eventId: prev.eventId || eventRows.find((event) => event.eventDate === selectedDate && event.status !== "CANCELLED" && event.status !== "COMPLETED")?.id || eventRows.find((event) => event.status !== "CANCELLED" && event.status !== "COMPLETED")?.id || 0
    }));
  };

  useEffect(() => {
    load().catch((err) => setError(resolveApiError(err)));
  }, []);

  const sortedItems = useMemo(
    () => [...items].sort((a, b) => a.eventDate.localeCompare(b.eventDate) || a.eventTitle.localeCompare(b.eventTitle) || a.customerName.localeCompare(b.customerName)),
    [items]
  );

  const reservationEvents = useMemo(
    () => events.filter((event) => event.status !== "CANCELLED" && event.status !== "COMPLETED").sort((a, b) => a.eventDate.localeCompare(b.eventDate) || a.title.localeCompare(b.title)),
    [events]
  );

  const todayEvents = useMemo(
    () => reservationEvents.filter((event) => event.eventDate === selectedDate),
    [reservationEvents, selectedDate]
  );
  const selectedReservationEvent = useMemo(
    () => reservationEvents.find((event) => event.id === reservationForm.eventId) ?? null,
    [reservationEvents, reservationForm.eventId]
  );
  const isClosedOrganization = selectedReservationEvent?.revenueModel === "CLOSED_ORGANIZATION";
  const calculatedDepositAmount = useMemo(() => {
    if (isClosedOrganization || !selectedReservationEvent?.depositRequired) {
      return 0;
    }
    return Number(selectedReservationEvent.minimumDepositAmount || 0) * Number(reservationForm.guestCount || 0);
  }, [isClosedOrganization, reservationForm.guestCount, selectedReservationEvent]);

  const filteredItems = useMemo(() => {
    const query = search.trim().toLocaleLowerCase("tr-TR");
    return sortedItems.filter((item) => {
      const matchesDate = item.eventDate === selectedDate;
      const matchesDeposit = depositFilter === "ALL" || item.depositStatus === depositFilter;
      const matchesChannel = channelFilter === "ALL" || item.reservationChannel === channelFilter;
      const matchesSearch = !query || [
        item.customerName,
        item.customerPhone,
        item.eventTitle,
        item.reservationCode,
        item.tableNumber || ""
      ].some((value) => value.toLocaleLowerCase("tr-TR").includes(query));
      return matchesDate && matchesDeposit && matchesChannel && matchesSearch;
    });
  }, [channelFilter, depositFilter, search, selectedDate, sortedItems]);

  const allResults = useMemo(() => {
    const query = search.trim().toLocaleLowerCase("tr-TR");
    return sortedItems.filter((item) => {
      const matchesDeposit = depositFilter === "ALL" || item.depositStatus === depositFilter;
      const matchesChannel = channelFilter === "ALL" || item.reservationChannel === channelFilter;
      const matchesSearch = !query || [
        item.customerName,
        item.customerPhone,
        item.eventTitle,
        item.reservationCode,
        item.tableNumber || ""
      ].some((value) => value.toLocaleLowerCase("tr-TR").includes(query));
      return matchesDeposit && matchesChannel && matchesSearch;
    });
  }, [channelFilter, depositFilter, search, sortedItems]);

  const totals = useMemo(() => ({
    todayReservations: filteredItems.length,
    todayGuests: filteredItems.reduce((sum, item) => sum + item.guestCount, 0),
    todayPaid: filteredItems.reduce((sum, item) => sum + Number(item.paidAmount || 0), 0),
    todayRemaining: filteredItems.reduce((sum, item) => sum + Number(item.remainingAmount || 0), 0),
    pendingDeposits: filteredItems.filter((item) => item.depositStatus !== "PAID").length,
    automaticReservations: filteredItems.filter((item) => item.reservationChannel === "AUTOMATIC").length
  }), [filteredItems]);

  const saveReservation = async (e: FormEvent) => {
    e.preventDefault();
    if (!reservationForm.eventId) {
      setError("Rezervasyon icin once bir etkinlik secin.");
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
        notes: reservationForm.notes || undefined
      });
      setReservationForm({
        ...initialReservationForm,
        eventId: reservationEvents.find((event) => event.eventDate === selectedDate)?.id || reservationEvents[0]?.id || 0
      });
      await load();
    } catch (err) {
      setError(resolveApiError(err));
    } finally {
      setSavingReservation(false);
    }
  };

  return (
    <div className="page-stack">
      <div className="page-heading">
        <div>
          <div className="eyebrow">Rezervasyonlar</div>
          <h2 className="page-title">Gunluk rezervasyon defteri</h2>
          <p className="page-subtitle">Telefon, otomatik rezervasyon ve misafir akisini tek yerden yonetin. Kapali organizasyonlarda tahsilati etkinlik gelirlerinden takip edin.</p>
        </div>
      </div>

      {error && <p className="error-box">{error}</p>}

      <section className="section-card">
        <div className="mb-4 flex flex-col gap-2 md:flex-row md:items-center md:justify-between">
          <div>
            <h3 className="text-xl font-black">Hizli rezervasyon kaydi</h3>
            <p className="text-sm text-slate-500">Telefonla, WhatsApp'tan veya elde gelen rezervasyonu bu ekrandan cikmadan kaydedin.</p>
          </div>
          <div className="text-sm font-bold text-slate-600">{todayEvents.length} bugunku etkinlik uygun</div>
        </div>
        <form onSubmit={saveReservation} className="form-grid">
          <label className="block">
            <span className="field-label">Etkinlik</span>
            <select className="input-field" value={reservationForm.eventId} onChange={(e) => setReservationForm({ ...reservationForm, eventId: Number(e.target.value) })} required>
              <option value={0}>Etkinlik sec</option>
              {reservationEvents.map((event) => <option key={event.id} value={event.id}>{event.eventDate} - {event.title}</option>)}
            </select>
          </label>
          <label className="block">
            <span className="field-label">Musteri adi</span>
            <input className="input-field" value={reservationForm.customerName} onChange={(e) => setReservationForm({ ...reservationForm, customerName: e.target.value })} required />
          </label>
          <label className="block">
            <span className="field-label">Telefon</span>
            <input className="input-field" value={reservationForm.customerPhone} onChange={(e) => setReservationForm({ ...reservationForm, customerPhone: e.target.value })} required />
          </label>
          <label className="block">
            <span className="field-label">Kanal</span>
            <select className="input-field" value={reservationForm.reservationChannel} onChange={(e) => setReservationForm({ ...reservationForm, reservationChannel: e.target.value as ReservationChannel })}>
              {reservationChannelOptions.map((channel) => <option key={channel.value} value={channel.value}>{channel.label}</option>)}
            </select>
          </label>
          <label className="block">
            <span className="field-label">Kisi sayisi</span>
            <input className="input-field" type="number" min="1" value={reservationForm.guestCount} onChange={(e) => setReservationForm({ ...reservationForm, guestCount: Number(e.target.value) })} required />
          </label>
          <label className="block">
            <span className="field-label">Masa</span>
            <input className="input-field" value={reservationForm.tableNumber} onChange={(e) => setReservationForm({ ...reservationForm, tableNumber: e.target.value })} />
          </label>
          <div className="rounded-2xl bg-stone-50 px-4 py-3">
            <div className="field-label">{isClosedOrganization ? "Tahsilat akisi" : "Otomatik kapora"}</div>
            <div className="mt-1 text-xl font-black">{isClosedOrganization ? "Misafir listesi" : formatMoney(calculatedDepositAmount)}</div>
            <div className="mt-1 text-xs text-slate-500">
              {isClosedOrganization
                ? "Kapali organizasyonlarda rezervasyon kaydi sadece kisi takibi icindir. Tahsilati etkinlik gelirlerinden girin."
                : selectedReservationEvent?.depositRequired
                  ? `Kisi sayisi x etkinlik min. kapora (${formatMoney(selectedReservationEvent.minimumDepositAmount)})`
                  : "Bu etkinlikte kapora zorunlu degil"}
            </div>
          </div>
          <label className="block">
            <span className="field-label">E-posta</span>
            <input className="input-field" type="email" value={reservationForm.customerEmail} onChange={(e) => setReservationForm({ ...reservationForm, customerEmail: e.target.value })} />
          </label>
          <label className="block xl:col-span-2">
            <span className="field-label">Not</span>
            <input className="input-field" value={reservationForm.notes} onChange={(e) => setReservationForm({ ...reservationForm, notes: e.target.value })} />
          </label>
          <button className="btn-primary xl:col-span-2" disabled={savingReservation || reservationEvents.length === 0}>
            {savingReservation ? "Kaydediliyor..." : "Rezervasyon kaydi olustur"}
          </button>
        </form>
      </section>

      <section className="section-card">
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-4">
          <label className="block">
            <span className="field-label">Gun</span>
            <input className="input-field" type="date" value={selectedDate} onChange={(e) => setSelectedDate(e.target.value)} />
          </label>
          <label className="block">
            <span className="field-label">Ara</span>
            <input className="input-field" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Musteri, telefon, etkinlik" />
          </label>
          <label className="block">
            <span className="field-label">Kapora durumu</span>
            <select className="input-field" value={depositFilter} onChange={(e) => setDepositFilter(e.target.value as typeof depositFilter)}>
              <option value="ALL">Hepsi</option>
              <option value="PENDING">Bekliyor</option>
              <option value="PARTIALLY_PAID">Kismi odendi</option>
              <option value="PAID">Odendi</option>
              <option value="REFUNDED">Iade</option>
            </select>
          </label>
          <label className="block">
            <span className="field-label">Kanal</span>
            <select className="input-field" value={channelFilter} onChange={(e) => setChannelFilter(e.target.value as typeof channelFilter)}>
              <option value="ALL">Hepsi</option>
              {Object.entries(reservationChannels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select>
          </label>
        </div>
      </section>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-6">
        <Metric title="Bugunku rezervasyon" value={totals.todayReservations} />
        <Metric title="Bugunku kisi" value={totals.todayGuests} />
        <Metric title="Tahsil edilen" value={formatMoney(totals.todayPaid)} />
        <Metric title="Kalan kapora" value={formatMoney(totals.todayRemaining)} />
        <Metric title="Kapora bekleyen" value={totals.pendingDeposits} />
        <Metric title="Otomatik rezervasyon" value={totals.automaticReservations} />
      </div>

      <section className="section-card">
        <div className="mb-4 flex flex-col gap-2 md:flex-row md:items-center md:justify-between">
          <div>
            <h3 className="text-xl font-black">Bugunun rezervasyon akisi</h3>
            <p className="text-sm text-slate-500">{selectedDate} tarihli rezervasyonlari gunluk defter mantiginda gorun.</p>
          </div>
          <Link to="/events" className="btn-secondary">Etkinliklere git</Link>
        </div>

        {filteredItems.length === 0 ? (
          <div className="empty-state">Bu gun ve filtreler icin rezervasyon yok.</div>
        ) : (
          <div className="grid grid-cols-1 gap-3 xl:grid-cols-2">
            {filteredItems.map((item) => (
              <div key={item.id} className="rounded-3xl border border-stone-200 bg-white p-4">
                <div className="flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <div className="font-black text-slate-950">{item.customerName}</div>
                      <span className={pillClass(item.depositStatus)}>{statusLabel(item.depositStatus)}</span>
                    </div>
                    <div className="mt-1 text-sm text-slate-500">{item.eventTitle} - {item.reservationCode}</div>
                    <div className="mt-3 grid grid-cols-2 gap-3 text-sm">
                      <Value label="Kanal" value={reservationChannels[item.reservationChannel]} />
                      <Value label="Kisi" value={item.guestCount} />
                      <Value label="Masa" value={item.tableNumber || "-"} />
                      <Value label="Telefon" value={item.customerPhone} />
                      <Value label="Kapora hedefi" value={formatMoney(item.depositAmount)} />
                      <Value label="Kalan" value={formatMoney(item.remainingAmount)} strong />
                    </div>
                    <div className="mt-3 text-sm text-slate-500">{item.notes || "Not yok."}</div>
                  </div>
                  <Link className="btn-secondary whitespace-nowrap !px-3 !py-2" to={`/events/${item.eventId}/reservations`}>
                    Detay
                  </Link>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      <section className="section-card">
        <div className="mb-4">
          <h3 className="text-xl font-black">Tum sonuclar</h3>
          <p className="text-sm text-slate-500">Arama ve filtrelerinize gore tum rezervasyonlari listeler.</p>
        </div>
        {allResults.length === 0 ? (
          <div className="empty-state">Filtrelere uyan rezervasyon yok.</div>
        ) : (
          <div className="data-table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Tarih</th>
                  <th>Etkinlik</th>
                  <th>Rezervasyon</th>
                  <th>Kanal</th>
                  <th>Kisi</th>
                  <th>Kapora hedefi</th>
                  <th>Odenen</th>
                  <th>Kalan</th>
                  <th>Durum</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {allResults.map((item) => (
                  <tr key={item.id}>
                    <td>{item.eventDate}</td>
                    <td>
                      <div className="font-bold">{item.eventTitle}</div>
                      <div className="text-xs text-slate-500">{item.tableNumber || "-"}</div>
                    </td>
                    <td>
                      <div className="font-bold">{item.reservationCode}</div>
                      <div className="text-xs text-slate-500">{item.customerName}</div>
                    </td>
                    <td>{reservationChannels[item.reservationChannel]}</td>
                    <td>{item.guestCount}</td>
                    <td>{formatMoney(item.depositAmount)}</td>
                    <td>{formatMoney(item.paidAmount)}</td>
                    <td className="font-black text-amber-800">{formatMoney(item.remainingAmount)}</td>
                    <td><span className={pillClass(item.depositStatus)}>{statusLabel(item.depositStatus)}</span></td>
                    <td>
                      <Link className="btn-secondary !px-3 !py-2" to={`/events/${item.eventId}/reservations`}>
                        Ac
                      </Link>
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
  return <div className="metric-card"><div className="metric-label">{title}</div><div className="metric-value">{value}</div></div>;
}

function Value({ label, value, strong = false }: { label: string; value: string | number; strong?: boolean }) {
  return (
    <div>
      <div className="text-xs font-bold uppercase text-slate-500">{label}</div>
      <div className={strong ? "font-black text-slate-950" : "font-bold text-slate-800"}>{value}</div>
    </div>
  );
}
