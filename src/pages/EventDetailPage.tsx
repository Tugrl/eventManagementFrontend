import { useEffect, useMemo, useState, type ReactNode } from "react";
import { Link, useParams } from "react-router-dom";
import { eventApi } from "../api/eventApi";
import type { ApiResponse } from "../types/api";
import { resolveApiError } from "../types/api";
import type { EventItem, EventSummary } from "../types/event";
import { formatMoney, pillClass, statusLabel } from "../utils";

type EventTab = "overview" | "reservations" | "finance" | "preparation" | "closing";

type OperationCard = {
  title: string;
  description: string;
  to: string;
  status: string;
  done: boolean;
  emphasis?: boolean;
};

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
    // eslint-disable-next-line react-hooks/exhaustive-deps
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
    const netResult = totalIncome - totalExpense;

    return {
      totalIncome,
      totalExpense,
      netResult,
      profitMargin: totalIncome > 0 ? Math.round((netResult / totalIncome) * 100) : 0,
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

  const eventTime = [formatTime(event.startTime), formatTime(event.endTime)].filter(Boolean).join(" - ");
  const canClose = event.costFinalized && event.consumptionFinalized && event.pricingFinalized;
  const needsDepositFollowUp = summary.pendingDepositCount > 0;
  const needsSetupFollowUp = !event.reservationReady;
  const hasReservations = summary.activeReservationCount > 0;

  const operationCards: OperationCard[] = [
    {
      title: "Rezervasyonları Yönet",
      description: "Müşteri, kişi sayısı, masa ve kapora takibini yapın.",
      to: `/events/${id}/reservations`,
      status: `${summary.activeReservationCount || 0} aktif rezervasyon`,
      done: hasReservations,
    },
    {
      title: "Etkinlik Kurulumu",
      description: "Temel bilgi, ekip, tüketim, maliyet ve fiyat kararını tamamlayın.",
      to: `/events/${id}/setup`,
      status: `%${event.setupCompletionRate || 0} tamamlandı`,
      done: event.reservationReady || event.setupCompletionRate >= 100,
    },
    {
      title: "Giderleri Kontrol Et",
      description: "Sanatçı, teknik, yemek, personel ve diğer giderleri netleştirin.",
      to: `/events/${id}/costs`,
      status: event.costFinalized ? "Giderler kesinleşti" : "Gider kontrolü bekliyor",
      done: event.costFinalized,
    },
    {
      title: "Tüketim Planı",
      description: "Stok, tüketim ve fire planını kontrol edin.",
      to: `/events/${id}/consumption`,
      status: event.consumptionFinalized ? "Tüketim kesinleşti" : "Tüketim bekliyor",
      done: event.consumptionFinalized,
    },
    {
      title: "Fiyat Önerisi",
      description: "Kişi başı maliyet, hedef kâr ve nihai fiyatı kontrol edin.",
      to: `/events/${id}/pricing`,
      status: event.pricingFinalized ? "Fiyat kesinleşti" : "Fiyat kontrolü bekliyor",
      done: event.pricingFinalized,
    },
    {
      title: "Kapanışa Git",
      description: "Gün sonu kapanışı, servis hakedişi ve nihai raporu tamamlayın.",
      to: `/events/${id}/closing-report`,
      status: canClose ? "Kapanışa hazır" : "Ön kontroller eksik",
      done: canClose,
      emphasis: true,
    },
  ];

  const alerts = [
    needsSetupFollowUp
      ? {
          title: "Kurulum tamamlanmadı",
          description: "Etkinliği operasyona açmadan önce kurulum adımlarını tamamlayın.",
          to: `/events/${id}/setup`,
          action: "Kuruluma Git",
        }
      : null,
    needsDepositFollowUp
      ? {
          title: "Kapora bekleyen rezervasyon var",
          description: `${summary.pendingDepositCount} rezervasyon için kapora takibi gerekiyor.`,
          to: `/events/${id}/reservations`,
          action: "Rezervasyonları Aç",
        }
      : null,
    !canClose
      ? {
          title: "Kapanış için eksik kontroller var",
          description: "Maliyet, tüketim ve fiyat adımları tamamlanmadan kapanış raporu sağlıklı oluşmaz.",
          to: `/events/${id}/setup`,
          action: "Eksikleri Kontrol Et",
        }
      : null,
  ].filter((item): item is NonNullable<typeof item> => Boolean(item));

  return (
    <div className="space-y-6">
      <section className="rounded-[2rem] bg-white p-6 shadow-sm">
        <div className="flex flex-col gap-5 lg:flex-row lg:items-start lg:justify-between">
          <div>
            <p className="text-xs font-black uppercase tracking-[0.3em] text-orange-500">
              Etkinlik Operasyon Merkezi
            </p>

            <h1 className="mt-2 text-3xl font-black leading-tight text-slate-950">
              {event.title}
            </h1>

            <p className="mt-2 text-sm font-bold text-slate-500">
              {event.eventDate}
              {eventTime ? ` • ${eventTime}` : ""}
              {event.venueName ? ` • ${event.venueName}` : ""}
            </p>

            {event.description && (
              <p className="mt-3 max-w-3xl text-sm font-semibold text-slate-500">
                {event.description}
              </p>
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

        <div className="mt-6 grid gap-4 md:grid-cols-2 xl:grid-cols-6">
          <Metric title="Beklenen Kişi" value={event.expectedGuestCount || 0} />
          <Metric title="Rezervasyon" value={summary.activeReservationCount || 0} />
          <Metric title="Kapora Bekleyen" value={summary.pendingDepositCount || 0} tone={summary.pendingDepositCount > 0 ? "warn" : "good"} />
          <Metric title="Tahmini Gelir" value={formatMoney(financials.totalIncome)} />
          <Metric title="Tahmini Gider" value={formatMoney(financials.totalExpense)} />
          <Metric title="Net Sonuç" value={formatMoney(financials.netResult)} tone={financials.netResult < 0 ? "bad" : "good"} />
        </div>
      </section>

      {alerts.length > 0 && (
        <section className="grid gap-3 lg:grid-cols-3">
          {alerts.map((alert) => (
            <Link
              key={alert.title}
              to={alert.to}
              className="rounded-3xl border border-amber-200 bg-amber-50 p-5 transition hover:-translate-y-0.5 hover:shadow-md"
            >
              <h3 className="text-base font-black text-amber-950">{alert.title}</h3>
              <p className="mt-1 text-sm font-semibold text-amber-800">{alert.description}</p>
              <span className="mt-4 inline-flex rounded-2xl bg-white px-4 py-2 text-sm font-black text-amber-800">
                {alert.action}
              </span>
            </Link>
          ))}
        </section>
      )}

      <section className="rounded-[2rem] bg-white p-5 shadow-sm">
        <div className="mb-4 flex flex-col gap-2 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <h2 className="text-xl font-black text-slate-950">Ana İşlemler</h2>
            <p className="text-sm font-semibold text-slate-500">
              Bu etkinlik için yapılacak işlemleri buradan başlatın.
            </p>
          </div>
        </div>

        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {operationCards.map((card) => (
            <OperationActionCard key={card.title} card={card} />
          ))}
        </div>
      </section>

      <section className="rounded-[2rem] bg-white p-5 shadow-sm">
        <div className="mb-5 flex flex-col gap-4 xl:flex-row xl:items-center xl:justify-between">
          <div>
            <h2 className="text-xl font-black text-slate-950">Etkinlik Detayları</h2>
            <p className="text-sm font-semibold text-slate-500">
              Detay bilgileri ihtiyaç oldukça sekmelerden kontrol edin.
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            <TabButton active={activeTab === "overview"} onClick={() => setActiveTab("overview")}>
              Özet
            </TabButton>
            <TabButton active={activeTab === "reservations"} onClick={() => setActiveTab("reservations")}>
              Rezervasyon
            </TabButton>
            <TabButton active={activeTab === "finance"} onClick={() => setActiveTab("finance")}>
              Finans
            </TabButton>
            <TabButton active={activeTab === "preparation"} onClick={() => setActiveTab("preparation")}>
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
              <Row label="Saat" value={eventTime || "Henüz kayıt yok"} />
              <Row label="Mekân" value={event.venueName || "Henüz kayıt yok"} />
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
              <Row label="Tamamlanma" value={`%${depositCompletion}`} />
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

            <ActionPanel
              title="Rezervasyon İşlemleri"
              description="Müşteri kayıtları, kişi sayısı, masa ve kapora durumunu rezervasyon ekranında yönetin."
              to={`/events/${id}/reservations`}
              action="Rezervasyonları Aç"
            />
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

            <InfoCard title="Bilet ve Fiyat">
              <Row label="Nihai Bilet Fiyatı" value={formatMoney(event.finalTicketPrice || 0)} />
              <Row label="Önerilen Bilet" value={formatMoney(event.suggestedTicketPrice || 0)} />
              <Row label="Hedef Bilet" value={event.targetTicketCount || 0} />
              <Row label="Hedef Ciro" value={formatMoney(event.targetRevenueAmount || 0)} />
            </InfoCard>

            <div className="rounded-3xl border border-stone-200 p-5">
              <h3 className="text-base font-black text-slate-950">Finans İşlemleri</h3>
              <p className="mt-1 text-sm font-semibold text-slate-500">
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
            {operationCards.slice(1, 5).map((item) => (
              <Link
                key={item.title}
                to={item.to}
                className="flex flex-col gap-3 rounded-3xl border border-stone-200 p-4 transition hover:-translate-y-0.5 hover:shadow-md lg:flex-row lg:items-center lg:justify-between"
              >
                <div>
                  <h3 className="font-black text-slate-950">{item.title}</h3>
                  <p className="mt-1 text-sm font-semibold text-slate-500">{item.description}</p>
                </div>

                <span
                  className={
                    item.done
                      ? "rounded-full bg-emerald-50 px-3 py-1 text-xs font-black text-emerald-700"
                      : "rounded-full bg-orange-50 px-3 py-1 text-xs font-black text-orange-700"
                  }
                >
                  {item.status}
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
              <Row label="Kapanış Durumu" value={canClose ? "Kapanışa hazır" : "Eksik kontrol var"} />
            </InfoCard>

            <ActionPanel
              title="Etkinliği Kapat"
              description="Gün sonu raporu, gerçekleşen giderler, stok/fire ve nihai kâr kontrolünü kapanış ekranında tamamlayın."
              to={`/events/${id}/closing-report`}
              action="Kapanış Ekranını Aç"
              emphasis
            />
          </div>
        )}
      </section>
    </div>
  );
}

function Metric({
  title,
  value,
  tone = "default",
}: {
  title: string;
  value: string | number;
  tone?: "default" | "good" | "warn" | "bad";
}) {
  const valueClass =
    tone === "good"
      ? "text-emerald-700"
      : tone === "warn"
        ? "text-amber-700"
        : tone === "bad"
          ? "text-rose-700"
          : "text-slate-950";

  return (
    <div className="rounded-3xl bg-white p-5 shadow-sm">
      <div className="text-xs font-black uppercase tracking-[0.18em] text-slate-400">
        {title}
      </div>
      <div className={`mt-2 text-2xl font-black ${valueClass}`}>{value}</div>
    </div>
  );
}

function OperationActionCard({ card }: { card: OperationCard }) {
  return (
    <Link
      to={card.to}
      className={
        card.emphasis
          ? "rounded-3xl bg-emerald-700 p-5 text-white transition hover:-translate-y-0.5 hover:bg-emerald-800 hover:shadow-md"
          : "rounded-3xl border border-stone-200 bg-white p-5 text-slate-950 transition hover:-translate-y-0.5 hover:shadow-md"
      }
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <h3 className="text-base font-black">{card.title}</h3>
          <p className={card.emphasis ? "mt-1 text-sm font-semibold text-emerald-50" : "mt-1 text-sm font-semibold text-slate-500"}>
            {card.description}
          </p>
        </div>
        <span
          className={
            card.emphasis
              ? "rounded-full bg-white/15 px-3 py-1 text-xs font-black text-white"
              : card.done
                ? "rounded-full bg-emerald-50 px-3 py-1 text-xs font-black text-emerald-700"
                : "rounded-full bg-orange-50 px-3 py-1 text-xs font-black text-orange-700"
          }
        >
          {card.done ? "Tamam" : "Bekliyor"}
        </span>
      </div>
      <div className={card.emphasis ? "mt-4 text-sm font-black text-white" : "mt-4 text-sm font-black text-slate-700"}>
        {card.status}
      </div>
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

function ActionPanel({
  title,
  description,
  to,
  action,
  emphasis,
}: {
  title: string;
  description: string;
  to: string;
  action: string;
  emphasis?: boolean;
}) {
  return (
    <div className="rounded-3xl border border-stone-200 p-5">
      <h3 className="text-base font-black text-slate-950">{title}</h3>
      <p className="mt-1 text-sm font-semibold text-slate-500">{description}</p>

      <Link
        to={to}
        className={
          emphasis
            ? "mt-4 inline-flex rounded-2xl bg-emerald-700 px-4 py-2 text-sm font-black text-white hover:bg-emerald-800"
            : "mt-4 inline-flex rounded-2xl bg-slate-950 px-4 py-2 text-sm font-black text-white hover:bg-slate-800"
        }
      >
        {action}
      </Link>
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

function formatTime(value?: string | null) {
  if (!value) return "";
  return value.length >= 5 ? value.slice(0, 5) : value;
}
