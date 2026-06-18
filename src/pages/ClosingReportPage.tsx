import { useEffect, useState, type FormEvent } from "react";
import { Link, useParams } from "react-router-dom";
import { reportApi } from "../api/reportApi";
import type { ApiResponse } from "../types/api";
import { resolveApiError } from "../types/api";
import { formatMoney } from "../utils";

type ClosingReport = {
  id: number;
  actualGuestCount: number;
  finalTicketPrice: number;
  grossTicketPotential: number;
  collectedPaymentAmount: number;
  remainingReceivableAmount: number;
  actualTotalRevenue: number;
  actualTotalCost: number;
  actualProfit: number;
  estimatedTotalRevenue: number;
  estimatedTotalCost: number;
  estimatedProfit: number;
  profitDifference: number;
  notes?: string;
  updatedAt?: string;
};

export function ClosingReportPage() {
  const { eventId } = useParams();
  const id = Number(eventId);
  const [report, setReport] = useState<ClosingReport | null>(null);
  const [notes, setNotes] = useState("");
  const [error, setError] = useState("");

  const load = async () => {
    try {
      const res = await reportApi.closingReport(id);
      const data = (res.data as ApiResponse<ClosingReport>).data;
      setReport(data);
      setNotes(data.notes || "");
    } catch {
      setReport(null);
      setNotes("");
    }
  };

  useEffect(() => {
    load().catch((err) => setError(resolveApiError(err)));
  }, [id]);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError("");
    try {
      if (report) {
        await reportApi.updateClosingReport(id, { notes });
      } else {
        await reportApi.createClosingReport(id, { notes });
      }
      await load();
    } catch (err) {
      setError(resolveApiError(err));
    }
  };

  return (
    <div className="page-stack">
      <div className="page-heading">
        <div>
          <div className="eyebrow">Kapanış Raporu</div>
          <h2 className="page-title">Otomatik etkinlik raporu</h2>
          <p className="page-subtitle">
            Rapor; rezervasyonlar, alınan ödemeler, nihai bilet fiyatı ve maliyet kalemleri üzerinden otomatik üretilir.
          </p>
        </div>
        <Link to={`/events/${id}`} className="btn-secondary">Etkinlik detayına dön</Link>
      </div>

      {error && <p className="error-box">{error}</p>}

      <section className="section-card">
        <form onSubmit={submit} className="space-y-4">
          <label className="block">
            <span className="field-label">Rapor notu</span>
            <textarea
              className="input-field min-h-28"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Etkinlik sonrası değerlendirme, gözlemler veya aksiyon notları"
            />
          </label>
          <button className="btn-primary">
            {report ? "Raporu yeniden üret" : "Rapor üret"}
          </button>
        </form>
      </section>

      {report ? (
        <>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-4">
            <Metric title="Gerçek kişi" value={report.actualGuestCount} />
            <Metric title="Nihai bilet" value={formatMoney(report.finalTicketPrice)} />
            <Metric title="Tahsil edilen" value={formatMoney(report.collectedPaymentAmount)} />
            <Metric title="Kalan tahsilat" value={formatMoney(report.remainingReceivableAmount)} />
          </div>

          <section className="section-card">
            <h3 className="mb-4 text-xl font-black">Gelir ve karlılık</h3>
            <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
              <Metric title="Brüt bilet potansiyeli" value={formatMoney(report.grossTicketPotential)} />
              <Metric title="Gerçekleşen gelir" value={formatMoney(report.actualTotalRevenue)} />
              <Metric title="Gerçekleşen maliyet" value={formatMoney(report.actualTotalCost)} />
              <Metric title="Gerçekleşen kar" value={formatMoney(report.actualProfit)} />
              <Metric title="Tahmini kar" value={formatMoney(report.estimatedProfit)} />
              <Metric title="Kar farkı" value={formatMoney(report.profitDifference)} />
            </div>
          </section>

          <section className="section-card">
            <h3 className="mb-4 text-xl font-black">Tahmini / gerçekleşen karşılaştırması</h3>
            <div className="data-table-wrap">
              <table className="data-table">
                <thead>
                  <tr><th>Kalem</th><th>Tahmini</th><th>Gerçekleşen</th><th>Fark / Not</th></tr>
                </thead>
                <tbody>
                  <tr>
                    <td>Gelir</td>
                    <td>{formatMoney(report.estimatedTotalRevenue)}</td>
                    <td>{formatMoney(report.actualTotalRevenue)}</td>
                    <td>{formatMoney(report.actualTotalRevenue - report.estimatedTotalRevenue)}</td>
                  </tr>
                  <tr>
                    <td>Maliyet</td>
                    <td>{formatMoney(report.estimatedTotalCost)}</td>
                    <td>{formatMoney(report.actualTotalCost)}</td>
                    <td>Finalize edilmiş maliyetler kullanıldı</td>
                  </tr>
                  <tr>
                    <td>Kar</td>
                    <td>{formatMoney(report.estimatedProfit)}</td>
                    <td>{formatMoney(report.actualProfit)}</td>
                    <td>{formatMoney(report.profitDifference)}</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </section>
        </>
      ) : (
        <div className="empty-state">
          Henüz rapor üretilmedi. Rapor üretildiğinde sistem etkinlik verilerinden gelir, maliyet, kar ve kalan tahsilatı hesaplar.
        </div>
      )}
    </div>
  );
}

function Metric({ title, value }: { title: string; value: string | number }) {
  return <div className="metric-card"><div className="metric-label">{title}</div><div className="metric-value">{value}</div></div>;
}
