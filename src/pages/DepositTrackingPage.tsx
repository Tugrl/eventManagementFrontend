import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { reservationApi } from "../api/reservationApi";
import type { ApiResponse } from "../types/api";
import { resolveApiError } from "../types/api";
import type { ReservationItem } from "../types/reservation";
import { formatMoney, pillClass, statusLabel } from "../utils";

export function DepositTrackingPage() {
  const [items, setItems] = useState<ReservationItem[]>([]);
  const [error, setError] = useState("");

  useEffect(() => {
    reservationApi.listAll()
      .then((res) => setItems((res.data as ApiResponse<ReservationItem[]>).data))
      .catch((err) => setError(resolveApiError(err)));
  }, []);

  const totals = useMemo(() => ({
    reservations: items.length,
    target: items.reduce((sum, item) => sum + Number(item.depositAmount || 0), 0),
    paid: items.reduce((sum, item) => sum + Number(item.paidAmount || 0), 0),
    remaining: items.reduce((sum, item) => sum + Number(item.remainingAmount || 0), 0)
  }), [items]);

  return (
    <div className="page-stack">
      <div className="page-heading">
        <div>
          <div className="eyebrow">Kapora Takibi</div>
          <h2 className="page-title">Tüm rezervasyonlar</h2>
          <p className="page-subtitle">Kapora ve bilet tahsilatlarını etkinlikler arasında tek ekranda takip edin.</p>
        </div>
      </div>

      {error && <p className="error-box">{error}</p>}

      <div className="grid grid-cols-1 gap-4 md:grid-cols-4">
        <Metric title="Rezervasyon" value={totals.reservations} />
        <Metric title="Kapora hedefi" value={formatMoney(totals.target)} />
        <Metric title="Tahsil edilen" value={formatMoney(totals.paid)} />
        <Metric title="Kalan" value={formatMoney(totals.remaining)} />
      </div>

      <section className="section-card">
        <h3 className="mb-4 text-xl font-black">Kapora listesi</h3>
        {items.length === 0 ? (
          <div className="empty-state">Henüz rezervasyon yok.</div>
        ) : (
          <div className="data-table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Etkinlik</th>
                  <th>Rezervasyon</th>
                  <th>Kişi</th>
                  <th>Kapora hedefi</th>
                  <th>Ödenen</th>
                  <th>Kalan</th>
                  <th>Durum</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {items.map((item) => (
                  <tr key={item.id}>
                    <td>
                      <div className="font-bold">{item.eventTitle}</div>
                      <div className="text-xs text-slate-500">{item.eventDate}</div>
                    </td>
                    <td>
                      <div className="font-bold">{item.reservationCode}</div>
                      <div className="text-xs text-slate-500">{item.customerName}</div>
                    </td>
                    <td>{item.guestCount}</td>
                    <td>{formatMoney(item.depositAmount)}</td>
                    <td>{formatMoney(item.paidAmount)}</td>
                    <td className="font-black text-amber-800">{formatMoney(item.remainingAmount)}</td>
                    <td>
                      <span className={pillClass(item.depositStatus)}>{statusLabel(item.depositStatus)}</span>
                    </td>
                    <td>
                      <Link className="btn-secondary !px-3 !py-2" to={`/events/${item.eventId}/reservations`}>
                        Aç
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
