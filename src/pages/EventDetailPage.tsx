import { useEffect, useMemo, useState, type ReactNode } from "react";
import { Link, useParams } from "react-router-dom";
import { eventApi } from "../api/eventApi";
import type { ApiResponse } from "../types/api";
import { resolveApiError } from "../types/api";
import type { EventItem, EventSummary } from "../types/event";
import { formatMoney, pillClass, statusLabel } from "../utils";

type EventTab = "overview" | "reservations" | "finance" | "preparation" | "closing";

export function EventDetailPage() {
  const { eventId } = useParams();
  const id = Number(eventId);

  const [event, setEvent] = useState<EventItem | null>(null);
  const [summary, setSummary] = useState<EventSummary | null>(null);
  const [activeTab, setActiveTab] = useState<EventTab>("overview");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [statusLoading, setStatusLoading] = useState(false);

  const load = async () => {
    setLoading(true);
    setError("");

    try {
      const [eventRes, summaryRes] = await Promise.all([
        eventApi.detail(id),
        eventApi.summary(id),
      ]);

      setEvent((eventRes.data as ApiResponse<EventItem>).data);
      setSummary((summaryRes.data as ApiResponse<EventSummary>).data);
    } catch (err) {
      setError(resolveApiError(err));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!id || Number.isNaN(id)) {
      setError("Geçersiz etkinlik numarası.");
      setLoading(false);
      return;
    }

    load();
  }, [id]);

  const setStatus = async (status: EventItem["status"]) => {
    setStatusLoading(true);
    setError("");

    try {
      await eventApi.updateStatus(id, status);
      await load();
    } catch (err) {
      setError(resolveApiError(err));
    } finally {
      setStatusLoading(false);
    }
  };

  const financials = useMemo(() => {
    const totalIncome = Number(summary?.estimatedTicketRevenue || 0);
    const totalExpense =
      Number(summary?.estimatedTotalCost || 0) +
      Number(summary?.totalConsumptionPlanCost || 0);

    return {
      totalIncome,
      totalExpense,
      netResult: totalIncome - totalExpense,
      profitMargin:
        totalIncome > 0 ? Math.round(((totalIncome - totalExpense) / totalIncome) * 100) : 0,
    };
  }, [summary]);

  if (loading) {
    return (
      <div className="rounded-3xl bg-white p-6 text-sm font-bold text-slate-600 shadow-sm">
        Etkinlik bilgileri yükleniyor...
      </div>
    );
  }

  if (error) {
    return (
      <div className="rounded-3xl border border-red-200 bg-red-50 p-6 text-sm font-bold text-red-700">
        {error}
      </div>
    );
  }

  if (!event || !summary) {
    return (
      <div className="rounded-3xl bg-white p-6 text-sm font-bold text-slate-600 shadow-sm">
        Etkinlik bulunamadı.
      </div>
    );
  }

  const depositCompletion =
    summary.totalReservationCount > 0
      ? Math.round((summary.paidDepositCount / summary.totalReservationCount) * 100)
      : 100;

  const occupancy =
    summary.maxCapacity > 0
      ? Math.round((summary.confirmedGuestCount / summary.maxCapacity) * 100)
      : 0;

  const preparationItems = [
    {
      title: "Kurulum",
      done: event.setupCompletionRate >= 100,
      detail: `%${event.setupCompletionRate || 0} tamamlandı`,
      to: `/events/${id}/setup`,
    },
    {
      title: "Rezervasyon",
      done: summary.activeReservationCount > 0 || event.reservationReady,
      detail: `${summary.activeReservationCount} aktif rezervasyon`,
      to: `/events/${id}/reservations`,
    },
    {
      title: "Maliyet",
      done: event.costFinalized,
      detail: event.costFinalized ? "Maliyetler tamamlandı" : "Maliyet girişi bekliyor",
      to: `/events/${id}/costs`,
    },
    {
      title: "Tüketim",
      done: event.consumptionFinalized,
      detail: event.consumptionFinalized ? "Tüketim tamamlandı" : "Tüketim/fire bekliyor",
      to: `/events/${id}/consumption`,
    },
    {
      title: "Fiyat",
      done: event.pricingFinalized,
      detail: event.pricingFinalized ? "Fiyatlama tamamlandı" : "Fiyat kontrolü bekliyor",
      to: `/events/${id}/pricing`,
    },
  ];

  return (
    <div className="space-y-6">
      <section className="rounded-3xl bg-white p-6 shadow-sm">
        <div className="flex flex-col gap-5 lg:flex-row lg:items-start lg:justify-between">
          <div>
            <p className="text-xs font-black uppercase tracking-[0.3em] text-orange-500">
              Etkinlik Detayı
            </p>

            <h1 className="mt-2 text-3xl font-black text-slate-950">{event.title}</h1>

            <p className="mt-2 text-sm font-bold text-slate-500">
              {event.eventDate}
              {event.startTime ? ` • ${event.startTime}` : ""}
              {event.endTime ? ` - ${event.endTime}` : ""}
              {" • "}
              {event.venueName}
            </p>

            {event.description && (
              <p className="mt-3 max-w-3xl text-sm text-slate-500">{event.description}</p>
            )}
          </div>

          <div className="flex flex-col items-start gap-3 lg:items-end">
            <span className={pillClass(event.status)}>{statusLabel(event.status)}</span>

            <div className="flex flex-wrap gap-2 lg:justify-end">
              {event.status !== "COMPLETED" && event.status !== "CANCELLED" && (
                <button
                  type="button"
                  disabled={statusLoading}
                  onClick={() => setStatus("COMPLETED")}
                  className="rounded-2xl bg-emerald-700 px-4 py-2 text-sm font-black text-white disabled:opacity-50"
                >
                  Tamamlandı Yap
                </button>
              )}

              {event.status !== "CANCELLED" && event.status !== "COMPLETED" && (
                <button
                  type="button"
                  disabled={statusLoading}
                  onClick={() => setStatus("CANCELLED")}
                  className="rounded-2xl border border-red-200 bg-red-50 px-4 py-2 text-sm font-black text-red-700 disabled:opacity-50"
                >
                  İptal Et
                </button>
              )}

              <Link
                to="/"
                className="rounded-2xl border border-stone-200 px-4 py-2 text-sm font-black text-slate-700 hover:bg-stone-50"
              >
                Bugüne Dön
              </Link>
            </div>
          </div>
        </div>
      </section>

      <section className="grid gap-4 md:grid-cols-2 xl:grid-cols-6">
        <Metric title="Beklenen Kişi" value={event.expectedGuestCount || 0} />
        <Metric title="Rezervasyon" value={summary.activeReservationCount || 0} />
        <Metric title="Kapora Bekleyen" value={summary.pendingDepositCount || 0} />
        <Metric title="Tahmini Gelir" value={formatMoney(financials.totalIncome)} />
        <Metric title="Tahmini Gider" value={formatMoney(financials.totalExpense)} />
        <Metric title="Net Sonuç" value={formatMoney(financials.netResult)} />
      </section>

      <section className="rounded-3xl bg-white p-5 shadow-sm">
        <div className="mb-4 flex flex-col gap-2 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <h2 className="text-lg font-black text-slate-950">Hızlı İşlemler</h2>
            <p className="text-sm text-slate-500">
              Bu etkinlikle ilgili ana işlemleri ilgili ekrandan yönetin.
            </p>
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-6">
          <QuickAction label="Kurulum" to={`/events/${id}/setup`} />
          <QuickAction label="Rezervasyonlar" to={`/events/${id}/reservations`} />
          <QuickAction label="Giderler" to={`/events/${id}/costs`} />
          <QuickAction label="Tüketim" to={`/events/${id}/consumption`} />
          <QuickAction label="Fiyat / Bilet" to={`/events/${id}/pricing`} />
          <QuickAction label="Kapanış Yap" to={`/events/${id}/closing-report`} emphasis />
        </div>
      </section>

      <section className="rounded-3xl bg-white p-5 shadow-sm">
        <div className="mb-5 flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <h2 className="text-lg font-black text-slate-950">Etkinlik Operasyonu</h2>
            <p className="text-sm text-slate-500">
              Detayları ihtiyaç oldukça sekmelerden kontrol edin.
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            <TabButton active={activeTab === "overview"} onClick={() => setActiveTab("overview")}>
              Özet
            </TabButton>
            <TabButton
              active={activeTab === "reservations"}
              onClick={() => setActiveTab("reservations")}
            >
              Rezervasyon
            </TabButton>
            <TabButton active={activeTab === "finance"} onClick={() => setActiveTab("finance")}>
              Finans
            </TabButton>
            <TabButton
              active={activeTab === "preparation"}
              onClick={() => setActiveTab("preparation")}
            >
              Hazırlık
            </TabButton>
            <TabButton active={activeTab === "closing"} onClick={() => setActiveTab("closing")}>
              Kapanış
            </TabButton>
          </div>
        </div>

        {activeTab === "overview" && (
          <div className="grid gap-4 lg:grid-cols-3">
            <InfoCard title="Etkinlik Bilgileri">
              <Row label="Tarih" value={event.eventDate} />
              <Row label="Saat" value={event.startTime ? `${event.startTime}${event.endTime ? ` - ${event.endTime}` : ""}` : "-"} />
              <Row label="Mekan" value={event.venueName} />
              <Row label="Gelir Modeli" value={revenueModelLabel(event.revenueModel)} />
              <Row label="Durum" value={statusLabel(event.status)} />
            </InfoCard>

            <InfoCard title="Misafir ve Rezervasyon">
              <Row label="Beklenen Kişi" value={event.expectedGuestCount || 0} />
              <Row label="Onaylı Kişi" value={summary.confirmedGuestCount || 0} />
              <Row label="Doluluk" value={`%${occupancy}`} />
              <Row label="Toplam Rezervasyon" value={summary.totalReservationCount || 0} />
              <Row label="Aktif Rezervasyon" value={summary.activeReservationCount || 0} />
            </InfoCard>

            <InfoCard title="Kapora Durumu">
              <Row label="Ödenen Kapora" value={summary.paidDepositCount || 0} />
              <Row label="Bekleyen Kapora" value={summary.pendingDepositCount || 0} />
              <Row label="Kapora Tamamlanma" value={`%${depositCompletion}`} />
              <Row label="Toplam Kapora" value={formatMoney(summary.totalDepositAmount || 0)} />
              <Row label="Kapora Gerekli" value={event.depositRequired ? "Evet" : "Hayır"} />
            </InfoCard>
          </div>
        )}

        {activeTab === "reservations" && (
          <div className="grid gap-4 lg:grid-cols-2">
            <InfoCard title="Rezervasyon Özeti">
              <Row label="Toplam Rezervasyon" value={summary.totalReservationCount || 0} />
              <Row label="Aktif Rezervasyon" value={summary.activeReservationCount || 0} />
              <Row label="Onaylı Kişi" value={summary.confirmedGuestCount || 0} />
              <Row label="Kapora Bekleyen" value={summary.pendingDepositCount || 0} />
            </InfoCard>

            <div className="rounded-3xl border border-stone-200 p-5">
              <h3 className="text-base font-black text-slate-950">Rezervasyon İşlemleri</h3>
              <p className="mt-1 text-sm text-slate-500">
                Müşteri kayıtları, kişi sayısı, masa ve kapora durumunu rezervasyon ekranında yönetin.
              </p>

              <Link
                to={`/events/${id}/reservations`}
                className="mt-4 inline-flex rounded-2xl bg-slate-950 px-4 py-2 text-sm font-black text-white"
              >
                Rezervasyonları Aç
              </Link>
            </div>
          </div>
        )}

        {activeTab === "finance" && (
          <div className="grid gap-4 lg:grid-cols-3">
            <InfoCard title="Finans Özeti">
              <Row label="Tahmini Gelir" value={formatMoney(financials.totalIncome)} />
              <Row label="Tahmini Gider" value={formatMoney(financials.totalExpense)} />
              <Row label="Net Sonuç" value={formatMoney(financials.netResult)} />
              <Row label="Kâr Oranı" value={`%${financials.profitMargin}`} />
            </InfoCard>

            <InfoCard title="Bilet / Fiyat">
              <Row label="Son Bilet Fiyatı" value={formatMoney(event.finalTicketPrice || 0)} />
              <Row label="Önerilen Bilet" value={formatMoney(event.suggestedTicketPrice || 0)} />
              <Row label="Hedef Bilet" value={event.targetTicketCount || 0} />
              <Row label="Hedef Ciro" value={formatMoney(event.targetRevenueAmount || 0)} />
            </InfoCard>

            <div className="rounded-3xl border border-stone-200 p-5">
              <h3 className="text-base font-black text-slate-950">Finans İşlemleri</h3>
              <p className="mt-1 text-sm text-slate-500">
                Etkinlik giderleri, fiyat ve kârlılık kontrollerini ilgili ekranlarda tamamlayın.
              </p>

              <div className="mt-4 flex flex-wrap gap-2">
                <Link
                  to={`/events/${id}/costs`}
                  className="rounded-2xl border border-stone-200 px-4 py-2 text-sm font-black text-slate-700 hover:bg-stone-50"
                >
                  Giderler
                </Link>
                <Link
                  to={`/events/${id}/pricing`}
                  className="rounded-2xl border border-stone-200 px-4 py-2 text-sm font-black text-slate-700 hover:bg-stone-50"
                >
                  Fiyat / Bilet
                </Link>
              </div>
            </div>
          </div>
        )}

        {activeTab === "preparation" && (
          <div className="space-y-3">
            {preparationItems.map((item) => (
              <Link
                key={item.title}
                to={item.to}
                className="flex flex-col gap-3 rounded-3xl border border-stone-200 p-4 transition hover:-translate-y-0.5 hover:shadow-md lg:flex-row lg:items-center lg:justify-between"
              >
                <div>
                  <h3 className="font-black text-slate-950">{item.title}</h3>
                  <p className="mt-1 text-sm text-slate-500">{item.detail}</p>
                </div>

                <span
                  className={
                    item.done
                      ? "rounded-full bg-emerald-50 px-3 py-1 text-xs font-black text-emerald-700"
                      : "rounded-full bg-orange-50 px-3 py-1 text-xs font-black text-orange-700"
                  }
                >
                  {item.done ? "Tamam" : "Bekliyor"}
                </span>
              </Link>
            ))}
          </div>
        )}

        {activeTab === "closing" && (
          <div className="grid gap-4 lg:grid-cols-2">
            <InfoCard title="Kapanış Kontrolü">
              <Row label="Maliyetler" value={event.costFinalized ? "Tamamlandı" : "Bekliyor"} />
              <Row label="Tüketim / Fire" value={event.consumptionFinalized ? "Tamamlandı" : "Bekliyor"} />
              <Row label="Fiyatlama" value={event.pricingFinalized ? "Tamamlandı" : "Bekliyor"} />
              <Row label="Etkinlik Durumu" value={statusLabel(event.status)} />
            </InfoCard>

            <div className="rounded-3xl border border-stone-200 p-5">
              <h3 className="text-base font-black text-slate-950">Etkinliği Kapat</h3>
              <p className="mt-1 text-sm text-slate-500">
                Gün sonu raporu, gerçekleşen giderler, stok/fire ve nihai kâr kontrolünü kapanış ekranında tamamlayın.
              </p>

              <Link
                to={`/events/${id}/closing-report`}
                className="mt-4 inline-flex rounded-2xl bg-emerald-700 px-4 py-2 text-sm font-black text-white hover:bg-emerald-800"
              >
                Kapanış Ekranını Aç
              </Link>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}

function Metric({ title, value }: { title: string; value: string | number }) {
  return (
    <div className="rounded-3xl bg-white p-5 shadow-sm">
      <div className="text-xs font-black uppercase tracking-[0.18em] text-slate-400">
        {title}
      </div>
      <div className="mt-2 text-2xl font-black text-slate-950">{value}</div>
    </div>
  );
}

function QuickAction({
  label,
  to,
  emphasis,
}: {
  label: string;
  to: string;
  emphasis?: boolean;
}) {
  return (
    <Link
      to={to}
      className={
        emphasis
          ? "rounded-2xl bg-emerald-700 px-4 py-3 text-center text-sm font-black text-white transition hover:-translate-y-0.5 hover:bg-emerald-800 hover:shadow-md"
          : "rounded-2xl border border-stone-200 bg-white px-4 py-3 text-center text-sm font-black text-slate-800 transition hover:-translate-y-0.5 hover:shadow-md"
      }
    >
      {label}
    </Link>
  );
}

function TabButton({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={
        active
          ? "rounded-2xl bg-slate-950 px-4 py-2 text-sm font-black text-white"
          : "rounded-2xl border border-stone-200 px-4 py-2 text-sm font-black text-slate-600 hover:bg-stone-50"
      }
    >
      {children}
    </button>
  );
}

function InfoCard({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="rounded-3xl border border-stone-200 p-5">
      <h3 className="mb-4 text-base font-black text-slate-950">{title}</h3>
      <div className="space-y-3">{children}</div>
    </div>
  );
}

function Row({ label, value }: { label: string; value: string | number }) {
  return (
    <div className="flex items-center justify-between gap-4 border-b border-stone-100 pb-2 last:border-b-0 last:pb-0">
      <span className="text-sm font-bold text-slate-500">{label}</span>
      <span className="text-right text-sm font-black text-slate-950">{value}</span>
    </div>
  );
}

function revenueModelLabel(value: EventItem["revenueModel"]) {
  if (value === "CLOSED_ORGANIZATION") return "Kapalı Organizasyon";
  if (value === "TICKETED_EVENT") return "Biletli Etkinlik";
  return "Karma Etkinlik";
}