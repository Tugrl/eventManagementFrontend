import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { contactApi } from "../api/contactApi";
import { financeApi } from "../api/financeApi";
import { inventoryApi } from "../api/inventoryApi";
import { staffApi } from "../api/staffApi";
import type { ApiResponse } from "../types/api";
import { resolveApiError } from "../types/api";
import type { Contact } from "../types/contact";
import type {
  CategoryReportRow,
  DailyCashReport,
  EventProfitReportRow,
  FinanceOverviewReport,
  FinancialTransaction,
  RevenueChannelReportRow
} from "../types/finance";
import type { EventInventoryUsage } from "../types/inventory";
import type { ServicePayout } from "../types/staff";
import { formatMoney } from "../utils";

const now = new Date();
const monthStart = new Date(now.getFullYear(), now.getMonth(), 1).toISOString().slice(0, 10);
const monthEnd = new Date(now.getFullYear(), now.getMonth() + 1, 0).toISOString().slice(0, 10);

export function FinanceReportsPage() {
  const [startDate, setStartDate] = useState(monthStart);
  const [endDate, setEndDate] = useState(monthEnd);
  const [overview, setOverview] = useState<FinanceOverviewReport | null>(null);
  const [cashReports, setCashReports] = useState<DailyCashReport[]>([]);
  const [categoryRows, setCategoryRows] = useState<CategoryReportRow[]>([]);
  const [channelRows, setChannelRows] = useState<RevenueChannelReportRow[]>([]);
  const [eventRows, setEventRows] = useState<EventProfitReportRow[]>([]);
  const [transactions, setTransactions] = useState<FinancialTransaction[]>([]);
  const [contacts, setContacts] = useState<Contact[]>([]);
  const [payouts, setPayouts] = useState<ServicePayout[]>([]);
  const [usages, setUsages] = useState<EventInventoryUsage[]>([]);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const contactMap = useMemo(() => new Map(contacts.map((contact) => [contact.id, contact.name])), [contacts]);

  const companyExpenses = useMemo(
    () => transactions.filter((row) => row.transactionType === "EXPENSE" && row.eventId == null && row.contactId == null),
    [transactions]
  );
  const contactCollections = useMemo(
    () => transactions.filter((row) => row.transactionType === "INCOME" && row.contactId != null),
    [transactions]
  );
  const contactPayments = useMemo(
    () => transactions.filter((row) => row.transactionType === "EXPENSE" && row.contactId != null),
    [transactions]
  );

  const operationCards = useMemo(() => {
    const usageCost = usages.reduce((sum, row) => sum + Number(row.totalConsumptionCost || 0) + Number(row.totalWasteCost || 0), 0);
    const payoutCost = payouts.reduce((sum, row) => sum + Number(row.totalServiceAmount || 0), 0);
    const companyExpenseTotal = companyExpenses.reduce((sum, row) => sum + Number(row.amount || 0), 0);
    const collectionTotal = contactCollections.reduce((sum, row) => sum + Number(row.amount || 0), 0);
    const paymentTotal = contactPayments.reduce((sum, row) => sum + Number(row.amount || 0), 0);

    return [
      { title: "Sirket gideri", value: formatMoney(companyExpenseTotal), hint: `${companyExpenses.length} hareket` },
      { title: "Cari tahsilat", value: formatMoney(collectionTotal), hint: `${contactCollections.length} hareket` },
      { title: "Cari odeme", value: formatMoney(paymentTotal), hint: `${contactPayments.length} hareket` },
      { title: "Servis hakedisi", value: formatMoney(payoutCost), hint: `${payouts.length} kayit` },
      { title: "Stok tuketim/fire", value: formatMoney(usageCost), hint: `${usages.length} kayit` }
    ];
  }, [companyExpenses, contactCollections, contactPayments, payouts, usages]);

  const load = async () => {
    setLoading(true);
    setError("");
    try {
      const [overviewRes, cashRes, categoryRes, channelRes, eventRes, transactionRes, contactRes, payoutRes, usageRes] = await Promise.all([
        financeApi.overviewReport(startDate, endDate),
        financeApi.cashReports(startDate, endDate),
        financeApi.categoryReport(startDate, endDate),
        financeApi.revenueChannelReport(startDate, endDate),
        financeApi.eventProfitReport(startDate, endDate),
        financeApi.transactions(startDate, endDate),
        contactApi.list(),
        staffApi.payouts(startDate, endDate),
        inventoryApi.usageReport(startDate, endDate)
      ]);
      setOverview((overviewRes.data as ApiResponse<FinanceOverviewReport>).data);
      setCashReports((cashRes.data as ApiResponse<DailyCashReport[]>).data);
      setCategoryRows((categoryRes.data as ApiResponse<CategoryReportRow[]>).data);
      setChannelRows((channelRes.data as ApiResponse<RevenueChannelReportRow[]>).data);
      setEventRows((eventRes.data as ApiResponse<EventProfitReportRow[]>).data);
      setTransactions((transactionRes.data as ApiResponse<FinancialTransaction[]>).data);
      setContacts((contactRes.data as ApiResponse<Contact[]>).data);
      setPayouts((payoutRes.data as ApiResponse<ServicePayout[]>).data);
      setUsages((usageRes.data as ApiResponse<EventInventoryUsage[]>).data);
    } catch (err) {
      setError(resolveApiError(err));
    } finally {
      setLoading(false);
    }
  };

  const reopenDay = async (row: DailyCashReport) => {
    if (!window.confirm(`${row.reportDate} tarihli gun tekrar acilsin mi?`)) return;
    setLoading(true);
    setError("");
    try {
      await financeApi.reopenDailyCash(row.id);
      await load();
    } catch (err) {
      setError(resolveApiError(err));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load().catch((err) => setError(resolveApiError(err)));
  }, []);

  return (
    <div className="page-stack">
      <div className="page-heading">
        <div>
          <div className="eyebrow">Raporlar</div>
          <h2 className="page-title">Finans raporlari</h2>
          <p className="page-subtitle">Gun sonu, sirket giderleri, cari hareketler ve etkinlik karliligini tarih araligina gore birlikte izleyin.</p>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <label>
            <span className="field-label">Baslangic</span>
            <input className="input-field" type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} />
          </label>
          <label>
            <span className="field-label">Bitis</span>
            <input className="input-field" type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} />
          </label>
          <button className="btn-primary col-span-2" onClick={() => void load()} disabled={loading}>
            {loading ? "Yukleniyor..." : "Raporu yenile"}
          </button>
        </div>
      </div>

      {error && <p className="error-box">{error}</p>}

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
        <Metric title="Gelir" value={formatMoney(overview?.totalIncome)} />
        <Metric title="Gider" value={formatMoney(overview?.totalExpense)} />
        <Metric title="Net" value={formatMoney(overview?.netTotal)} />
        <Metric title="Kasa farki" value={formatMoney(overview?.cashDifference)} />
      </div>

      <section className="section-card">
        <div className="mb-4">
          <h3 className="text-xl font-black">Operasyon ozeti</h3>
          <p className="text-sm text-slate-500">Gunluk operasyonun ana para akislari tek blokta toplanir.</p>
        </div>
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-5">
          {operationCards.map((card) => (
            <div key={card.title} className="rounded-lg border border-stone-200 bg-white p-4">
              <div className="text-sm font-bold text-slate-500">{card.title}</div>
              <div className="mt-2 text-2xl font-black text-slate-950">{card.value}</div>
              <div className="mt-1 text-xs text-slate-500">{card.hint}</div>
            </div>
          ))}
        </div>
      </section>

      <section className="section-card">
        <h3 className="mb-4 text-xl font-black">Gun sonu kapanislari</h3>
        {cashReports.length === 0 ? (
          <div className="empty-state">Bu aralikta kapanis yok.</div>
        ) : (
          <div className="space-y-3">
            {cashReports.map((row) => (
              <div key={row.id} className="rounded-lg border border-stone-200 bg-white p-4">
                <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-black text-slate-950">{row.reportDate}</span>
                      <span className={row.status === "CLOSED" ? "status-pill bg-slate-100 text-slate-800" : "status-pill bg-amber-100 text-amber-800"}>
                        {row.status === "CLOSED" ? "Kapali" : "Tekrar acildi"}
                      </span>
                    </div>
                    <div className="mt-2 grid grid-cols-2 gap-3 text-sm lg:grid-cols-5">
                      <Value label="Gelir" value={formatMoney(row.totalIncome)} />
                      <Value label="Gider" value={formatMoney(row.totalExpense)} />
                      <Value label="Reel kasa" value={formatMoney(row.actualCash)} />
                      <Value label="Beklenen kasa" value={formatMoney(row.expectedCash)} />
                      <Value label="Fark" value={formatMoney(row.cashDifference)} strong />
                    </div>
                  </div>
                  <button className="btn-secondary whitespace-nowrap !px-4 !py-2" disabled={loading || row.status === "REOPENED"} onClick={() => reopenDay(row)}>
                    {row.status === "REOPENED" ? "Acik" : "Tekrar ac"}
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        <section className="section-card">
          <h3 className="mb-4 text-xl font-black">Sirket giderleri</h3>
          {companyExpenses.length === 0 ? (
            <div className="empty-state">Bu aralikta sirket gideri yok.</div>
          ) : (
            <div className="space-y-3">
              {companyExpenses.slice(0, 8).map((row) => (
                <div key={row.id} className="rounded-lg border border-stone-200 bg-white p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="font-black text-slate-950">{row.categoryName || "Kategori yok"}</div>
                      <div className="text-sm text-slate-500">{row.transactionDate} - {row.description || "-"}</div>
                    </div>
                    <div className="font-black text-slate-950">{formatMoney(row.amount)}</div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="section-card">
          <h3 className="mb-4 text-xl font-black">Cari tahsilat / odeme</h3>
          {contactCollections.length + contactPayments.length === 0 ? (
            <div className="empty-state">Bu aralikta cari hareket yok.</div>
          ) : (
            <div className="space-y-3">
              {[...contactCollections, ...contactPayments]
                .sort((a, b) => b.transactionDate.localeCompare(a.transactionDate) || b.id - a.id)
                .slice(0, 8)
                .map((row) => (
                  <div key={row.id} className="rounded-lg border border-stone-200 bg-white p-4">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-black text-slate-950">{contactMap.get(row.contactId ?? 0) || "Cari"}</span>
                          <span className={row.transactionType === "INCOME" ? "status-pill bg-emerald-100 text-emerald-800" : "status-pill bg-red-100 text-red-800"}>
                            {row.transactionType === "INCOME" ? "Tahsilat" : "Odeme"}
                          </span>
                        </div>
                        <div className="text-sm text-slate-500">{row.transactionDate} - {row.description || "-"}</div>
                      </div>
                      <div className="font-black text-slate-950">{formatMoney(row.amount)}</div>
                    </div>
                  </div>
                ))}
            </div>
          )}
        </section>
      </div>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        <section className="section-card">
          <h3 className="mb-4 text-xl font-black">Servis hakedisleri</h3>
          {payouts.length === 0 ? (
            <div className="empty-state">Bu aralikta servis hakedisi yok.</div>
          ) : (
            <div className="space-y-3">
              {payouts.slice(0, 8).map((row) => (
                <div key={row.id} className="rounded-lg border border-stone-200 bg-white p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="font-black text-slate-950">{row.notes || "Servis hakedisi"}</div>
                      <div className="text-sm text-slate-500">{row.payoutDate} - {row.items.length} personel - {row.totalPoints} puan</div>
                    </div>
                    <div className="font-black text-slate-950">{formatMoney(row.totalServiceAmount)}</div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="section-card">
          <h3 className="mb-4 text-xl font-black">Stok tuketim / fire</h3>
          {usages.length === 0 ? (
            <div className="empty-state">Bu aralikta stok tuketim/fire kaydi yok.</div>
          ) : (
            <div className="space-y-3">
              {usages.slice(0, 8).map((row) => (
                <div key={row.id} className="rounded-lg border border-stone-200 bg-white p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="font-black text-slate-950">{row.itemName || "Stok kalemi"}</div>
                      <div className="text-sm text-slate-500">{row.usageDate} - Tuketim: {row.consumptionQuantity} - Fire: {row.wasteQuantity}</div>
                    </div>
                    <div className="font-black text-slate-950">{formatMoney(Number(row.totalConsumptionCost || 0) + Number(row.totalWasteCost || 0))}</div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        <section className="section-card">
          <h3 className="mb-4 text-xl font-black">Gelir kanallari</h3>
          {channelRows.length === 0 ? (
            <div className="empty-state">Gelir kanali verisi yok.</div>
          ) : (
            <div className="data-table-wrap">
              <table className="data-table">
                <thead><tr><th>Kanal</th><th>Kisi</th><th>Gelir</th></tr></thead>
                <tbody>
                  {channelRows.map((row) => (
                    <tr key={row.revenueChannelId}>
                      <td className="font-bold">{row.revenueChannelName}</td>
                      <td>{row.guestCount || "-"}</td>
                      <td className="font-black">{formatMoney(row.amount)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <section className="section-card">
          <h3 className="mb-4 text-xl font-black">Kategori bazli gelir-gider</h3>
          {categoryRows.length === 0 ? (
            <div className="empty-state">Bu aralikta hareket yok.</div>
          ) : (
            <div className="data-table-wrap">
              <table className="data-table">
                <thead><tr><th>Kategori</th><th>Gelir</th><th>Gider</th><th>Net</th></tr></thead>
                <tbody>
                  {categoryRows.map((row) => (
                    <tr key={row.categoryId}>
                      <td className="font-bold">{row.categoryName}</td>
                      <td>{formatMoney(row.income)}</td>
                      <td>{formatMoney(row.expense)}</td>
                      <td className="font-black">{formatMoney(row.netTotal)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>

      <section className="section-card">
        <div className="mb-4 flex items-center justify-between">
          <div>
            <h3 className="text-xl font-black">Etkinlik kar/zarar</h3>
            <p className="text-sm text-slate-500">Finans hareketi baglanmis etkinlikler burada listelenir.</p>
          </div>
          <Link to="/events" className="btn-secondary">Etkinliklere git</Link>
        </div>
        {eventRows.length === 0 ? (
          <div className="empty-state">Etkinlige bagli gelir-gider kaydi yok.</div>
        ) : (
          <div className="data-table-wrap">
            <table className="data-table">
              <thead><tr><th>Etkinlik</th><th>Tarih</th><th>Gelir</th><th>Gider</th><th>Net kar</th></tr></thead>
              <tbody>
                {eventRows.map((row) => (
                  <tr key={row.eventId}>
                    <td className="font-bold">{row.eventTitle}</td>
                    <td>{row.eventDate}</td>
                    <td>{formatMoney(row.totalIncome)}</td>
                    <td>{formatMoney(row.totalExpense)}</td>
                    <td className="font-black">{formatMoney(row.netProfit)}</td>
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
