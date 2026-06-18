import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { reportApi } from "../api/reportApi";
import type { Dashboard } from "../types/report";
import type { ApiResponse } from "../types/api";
import { resolveApiError } from "../types/api";
import { formatMoney } from "../utils";

export function DashboardPage() {
  const [data, setData] = useState<Dashboard | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    reportApi.dashboard()
      .then((res) => setData((res.data as ApiResponse<Dashboard>).data))
      .catch((err) => setError(resolveApiError(err)));
  }, []);

  if (error) return <p className="error-box">{error}</p>;
  if (!data) return <p className="section-card">Yükleniyor...</p>;

  const metrics = [
    ["Toplam Etkinlik", data.totalEvents],
    ["Yaklaşan", data.upcomingEvents],
    ["Tamamlanan", data.completedEvents],
    ["Tahmini Gelir", formatMoney(data.totalEstimatedRevenue)],
    ["Tahmini Maliyet", formatMoney(data.totalEstimatedCost)],
    ["Tahmini Kar", formatMoney(data.totalEstimatedProfit)]
  ];

  return (
    <div className="page-stack">
      <div className="page-heading">
        <div>
          <div className="eyebrow">Dashboard</div>
          <h2 className="page-title">Operasyon özeti</h2>
          <p className="page-subtitle">Yaklaşan etkinlikler, kapora toplamı ve tahmini finansal tabloyu hızlıca kontrol edin.</p>
        </div>
        <Link to="/events" className="btn-primary">Etkinlik oluştur</Link>
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
        {metrics.map(([title, value]) => <Metric key={String(title)} title={String(title)} value={value} />)}
      </div>

      <section className="section-card">
        <div className="mb-4 flex items-center justify-between">
          <div>
            <h3 className="text-xl font-black text-slate-950">Yaklaşan 5 etkinlik</h3>
            <p className="text-sm text-slate-500">Planlama ve rezervasyon aksiyonları için hızlı erişim.</p>
          </div>
        </div>
        {data.nearestEvents.length === 0 ? (
          <div className="empty-state">Henüz yaklaşan etkinlik yok.</div>
        ) : (
          <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
            {data.nearestEvents.map((event) => (
              <Link to={`/events/${event.id}`} key={event.id} className="rounded-3xl border border-stone-200 bg-white p-4 transition hover:-translate-y-0.5 hover:border-amber-300 hover:shadow-lg">
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <div className="text-lg font-black text-slate-950">{event.title}</div>
                    <div className="mt-1 text-sm text-slate-500">{event.eventDate} - {event.venueName}</div>
                  </div>
                  <span className="rounded-full bg-amber-100 px-3 py-1 text-xs font-bold text-amber-800">Detay</span>
                </div>
              </Link>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

function Metric({ title, value }: { title: string; value: string | number }) {
  return (
    <div className="metric-card">
      <div className="metric-label">{title}</div>
      <div className="metric-value">{value}</div>
    </div>
  );
}
