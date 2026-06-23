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
  FinanceDashboardSummary,
  FinanceOverviewReport,
  FinancialCategory,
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
  const [dashboardSummary, setDashboardSummary] = useState<FinanceDashboardSummary | null>(null);
  const [cashReports, setCashReports] = useState<DailyCashReport[]>([]);
  const [categoryRows, setCategoryRows] = useState<CategoryReportRow[]>([]);
  const [channelRows, setChannelRows] = useState<RevenueChannelReportRow[]>([]);
  const [eventRows, setEventRows] = useState<EventProfitReportRow[]>([]);
  const [transactions, setTransactions] = useState<FinancialTransaction[]>([]);
  const [categories, setCategories] = useState<FinancialCategory[]>([]);
  const [contacts, setContacts] = useState<Contact[]>([]);
  const [payouts, setPayouts] = useState<ServicePayout[]>([]);
  const [usages, setUsages] = useState<EventInventoryUsage[]>([]);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const contactMap = useMemo(() => new Map(contacts.map((contact) => [contact.id, contact.name])), [contacts]);
  const categoryMap = useMemo(() => new Map(categories.map((category) => [category.id, category])), [categories]);

  const companyExpenses = useMemo(
    () => transactions.filter((row) => categoryMap.get(row.categoryId)?.operationGroup === "GENERAL_EXPENSE"),
    [categoryMap, transactions]
  );
  const contactCollections = useMemo(
    () => transactions.filter((row) => row.operationSource === "CONTACT_COLLECTION"),
    [transactions]
  );
  const contactPayments = useMemo(
    () => transactions.filter((row) => row.operationSource === "CONTACT_PAYMENT"),
    [transactions]
  );
  const reservationDeposits = useMemo(
    () => transactions.filter((row) => row.operationSource === "RESERVATION_PAYMENT" || categoryMap.get(row.categoryId)?.operationGroup === "RESERVATION_DEPOSIT"),
    [categoryMap, transactions]
  );
  const fixedStaffTransactions = useMemo(
    () => transactions.filter((row) => categoryMap.get(row.categoryId)?.operationGroup === "FIXED_STAFF"),
    [categoryMap, transactions]
  );
  const extraStaffTransactions = useMemo(
    () => transactions.filter((row) => categoryMap.get(row.categoryId)?.operationGroup === "EXTRA_STAFF"),
    [categoryMap, transactions]
  );
  const inventoryConsumptionTransactions = useMemo(
    () => transactions.filter((row) => row.operationSource === "INVENTORY_USAGE" || categoryMap.get(row.categoryId)?.operationGroup === "INVENTORY_CONSUMPTION"),
    [categoryMap, transactions]
  );
  const inventoryWasteTransactions = useMemo(
    () => transactions.filter((row) => row.operationSource === "INVENTORY_WASTE" || categoryMap.get(row.categoryId)?.operationGroup === "INVENTORY_WASTE"),
    [categoryMap, transactions]
  );
  const topEvent = useMemo(
    () => [...eventRows].sort((a, b) => Number(b.netProfit || 0) - Number(a.netProfit || 0))[0] ?? null,
    [eventRows]
  );
  const worstEvent = useMemo(
    () => [...eventRows].sort((a, b) => Number(a.netProfit || 0) - Number(b.netProfit || 0))[0] ?? null,
    [eventRows]
  );
  const totalCompanyExpense = useMemo(
    () => companyExpenses.reduce((sum, row) => sum + Number(row.amount || 0), 0),
    [companyExpenses]
  );
  const totalReservationDeposit = useMemo(
    () => reservationDeposits.reduce((sum, row) => sum + Number(row.amount || 0), 0),
    [reservationDeposits]
  );
  const totalContactCollection = useMemo(
    () => contactCollections.reduce((sum, row) => sum + Number(row.amount || 0), 0),
    [contactCollections]
  );
  const totalContactPayment = useMemo(
    () => contactPayments.reduce((sum, row) => sum + Number(row.amount || 0), 0),
    [contactPayments]
  );
  const totalFixedStaff = useMemo(
    () => fixedStaffTransactions.reduce((sum, row) => sum + Number(row.amount || 0), 0),
    [fixedStaffTransactions]
  );
  const totalExtraStaff = useMemo(
    () => extraStaffTransactions.reduce((sum, row) => sum + Number(row.amount || 0), 0),
    [extraStaffTransactions]
  );
  const totalInventoryConsumption = useMemo(
    () => inventoryConsumptionTransactions.reduce((sum, row) => sum + Number(row.amount || 0), 0),
    [inventoryConsumptionTransactions]
  );
  const totalInventoryWaste = useMemo(
    () => inventoryWasteTransactions.reduce((sum, row) => sum + Number(row.amount || 0), 0),
    [inventoryWasteTransactions]
  );
  const managerCards = useMemo(() => [
    { title: "Kasaya giren toplam", value: formatMoney(Number(overview?.totalIncome || 0) + totalContactCollection + totalReservationDeposit), hint: "Genel gelir + cari tahsilat + kapora" },
    { title: "Cikan toplam", value: formatMoney(Number(overview?.totalExpense || 0) + totalContactPayment), hint: "Genel gider + cari odemeler" },
    { title: "Personel yukü", value: formatMoney(totalFixedStaff + totalExtraStaff), hint: `${fixedStaffTransactions.length + extraStaffTransactions.length} personel hareketi` },
    { title: "Stok baskisi", value: formatMoney(totalInventoryConsumption + totalInventoryWaste), hint: `${inventoryConsumptionTransactions.length + inventoryWasteTransactions.length} stok hareketi` }
  ], [extraStaffTransactions.length, fixedStaffTransactions.length, inventoryConsumptionTransactions.length, inventoryWasteTransactions.length, overview?.totalExpense, overview?.totalIncome, totalContactCollection, totalContactPayment, totalExtraStaff, totalFixedStaff, totalInventoryConsumption, totalInventoryWaste, totalReservationDeposit]);
  const focusItems = useMemo(() => [
    {
      title: "Sirket giderleri",
      value: formatMoney(totalCompanyExpense),
      hint: companyExpenses.length === 0 ? "Bu aralikta genel gider yok" : `${companyExpenses.length} genel gider hareketi var`
    },
    {
      title: "Kapora akisi",
      value: formatMoney(totalReservationDeposit),
      hint: reservationDeposits.length === 0 ? "Kapora hareketi yok" : `${reservationDeposits.length} rezervasyon odemesi alindi`
    },
    {
      title: "Cari denge",
      value: formatMoney(totalContactCollection - totalContactPayment),
      hint: `${contactCollections.length} tahsilat, ${contactPayments.length} odeme`
    },
    {
      title: "Fire maliyeti",
      value: formatMoney(totalInventoryWaste),
      hint: inventoryWasteTransactions.length === 0 ? "Fire kaydi yok" : `${inventoryWasteTransactions.length} fire kaydi var`
    }
  ], [companyExpenses.length, contactCollections.length, contactPayments.length, inventoryWasteTransactions.length, reservationDeposits.length, totalCompanyExpense, totalContactCollection, totalContactPayment, totalInventoryWaste, totalReservationDeposit]);

  const operationCards = useMemo(() => {
    const usageCost = totalInventoryConsumption;
    const wasteCost = totalInventoryWaste;
    const payoutCost = payouts.reduce((sum, row) => sum + Number(row.totalServiceAmount || 0), 0);
    const paidPayoutCost = payouts.filter((row) => row.paymentStatus === "PAID").reduce((sum, row) => sum + Number(row.totalServiceAmount || 0), 0);
    const waitingPayoutCost = payouts.filter((row) => row.closingStatus === "FINALIZED" && row.paymentStatus === "UNPAID").reduce((sum, row) => sum + Number(row.totalServiceAmount || 0), 0);
    const companyExpenseTotal = totalCompanyExpense;
    const collectionTotal = totalContactCollection;
    const depositTotal = totalReservationDeposit;

    return [
      { title: "Sirket gideri", value: formatMoney(companyExpenseTotal), hint: `${companyExpenses.length} hareket` },
      { title: "Kapora / rezervasyon", value: formatMoney(depositTotal), hint: `${reservationDeposits.length} hareket` },
      { title: "Cari tahsilat", value: formatMoney(collectionTotal), hint: `${contactCollections.length} hareket` },
      { title: "Servis hakedişi", value: formatMoney(payoutCost), hint: `${payouts.length} toplam kayıt` },
      { title: "Ödenen servis", value: formatMoney(paidPayoutCost), hint: `${payouts.filter((row) => row.paymentStatus === "PAID").length} ödendi` },
      { title: "Bekleyen servis", value: formatMoney(waitingPayoutCost), hint: `${payouts.filter((row) => row.closingStatus === "FINALIZED" && row.paymentStatus === "UNPAID").length} ödeme bekliyor` },
      { title: "Stok tuketim", value: formatMoney(usageCost), hint: `${inventoryConsumptionTransactions.length} hareket` },
      { title: "Stok fire", value: formatMoney(wasteCost), hint: `${inventoryWasteTransactions.length} hareket` }
    ];
  }, [companyExpenses, contactCollections, payouts, reservationDeposits, totalCompanyExpense, totalContactCollection, totalInventoryConsumption, totalInventoryWaste, totalReservationDeposit]);

  const accountingBlocks = useMemo(() => [
    {
      title: "Genel giderler",
      amount: companyExpenses.reduce((sum, row) => sum + Number(row.amount || 0), 0),
      hint: `${companyExpenses.length} hareket`
    },
    {
      title: "Rezervasyon kaporalari",
      amount: reservationDeposits.reduce((sum, row) => sum + Number(row.amount || 0), 0),
      hint: `${reservationDeposits.length} hareket`
    },
    {
      title: "Sabit personel maliyeti",
      amount: fixedStaffTransactions.reduce((sum, row) => sum + Number(row.amount || 0), 0),
      hint: `${fixedStaffTransactions.length} hareket`
    },
    {
      title: "Ek personel maliyeti",
      amount: extraStaffTransactions.reduce((sum, row) => sum + Number(row.amount || 0), 0),
      hint: `${extraStaffTransactions.length} hareket`
    },
    {
      title: "Stok tuketim maliyeti",
      amount: inventoryConsumptionTransactions.reduce((sum, row) => sum + Number(row.amount || 0), 0),
      hint: `${inventoryConsumptionTransactions.length} hareket`
    },
    {
      title: "Stok fire maliyeti",
      amount: inventoryWasteTransactions.reduce((sum, row) => sum + Number(row.amount || 0), 0),
      hint: `${inventoryWasteTransactions.length} hareket`
    }
  ], [companyExpenses, extraStaffTransactions, fixedStaffTransactions, inventoryConsumptionTransactions, inventoryWasteTransactions, reservationDeposits]);

  const reportSections = [
    { title: "Gun sonu", hint: "Kasa kapanislari, fark ve ac-kapa hareketleri" },
    { title: "Sirket giderleri", hint: "Etkinlige bagli olmayan tum genel giderler" },
    { title: "Cari hareketler", hint: "Tahsilat ve odemeleri tek listede izleme" },
    { title: "Personel ve stok", hint: "Hakedis, tuketim ve fire maliyeti" }
  ];

  const load = async () => {
    setLoading(true);
    setError("");
    try {
      const [overviewRes, cashRes, categoryRes, channelRes, eventRes, transactionRes, contactRes, payoutRes, usageRes, financeCategoryRes, dashboardSummaryRes] = await Promise.all([
        financeApi.overviewReport(startDate, endDate),
        financeApi.cashReports(startDate, endDate),
        financeApi.categoryReport(startDate, endDate),
        financeApi.revenueChannelReport(startDate, endDate),
        financeApi.eventProfitReport(startDate, endDate),
        financeApi.transactions(startDate, endDate),
        contactApi.list(),
        staffApi.payouts(startDate, endDate),
        inventoryApi.usageReport(startDate, endDate),
        financeApi.categories(),
        financeApi.dashboardSummary()
      ]);
      setOverview((overviewRes.data as ApiResponse<FinanceOverviewReport>).data);
      setCashReports((cashRes.data as ApiResponse<DailyCashReport[]>).data);
      setCategoryRows((categoryRes.data as ApiResponse<CategoryReportRow[]>).data);
      setChannelRows((channelRes.data as ApiResponse<RevenueChannelReportRow[]>).data);
      setEventRows((eventRes.data as ApiResponse<EventProfitReportRow[]>).data);
      setTransactions((transactionRes.data as ApiResponse<FinancialTransaction[]>).data);
      setCategories((financeCategoryRes.data as ApiResponse<FinancialCategory[]>).data);
      setContacts((contactRes.data as ApiResponse<Contact[]>).data);
      setPayouts((payoutRes.data as ApiResponse<ServicePayout[]>).data);
      setUsages((usageRes.data as ApiResponse<EventInventoryUsage[]>).data);
      setDashboardSummary((dashboardSummaryRes.data as ApiResponse<FinanceDashboardSummary>).data);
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

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
        <Metric title="Acik alacak" value={formatMoney(dashboardSummary?.openReceivables)} />
        <Metric title="Acik borc" value={formatMoney(dashboardSummary?.openPayables)} />
        <Metric title="Kasa bakiyesi" value={formatMoney(dashboardSummary?.cashBalance)} />
        <Metric title="Banka + POS" value={formatMoney((dashboardSummary?.bankBalance ?? 0) + (dashboardSummary?.cardBalance ?? 0))} />
      </div>

      <section className="section-card">
        <div className="mb-4">
          <h3 className="text-xl font-black">Yonetici ozeti</h3>
          <p className="text-sm text-slate-500">Bu alan raporu acan kisinin once bakmasi gereken ana resmi ozetler.</p>
        </div>
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-4">
          {managerCards.map((card) => (
            <div key={card.title} className="rounded-3xl border border-stone-200 bg-white p-4">
              <div className="font-black text-slate-950">{card.title}</div>
              <div className="mt-2 text-2xl font-black text-slate-950">{card.value}</div>
              <div className="mt-1 text-sm text-slate-500">{card.hint}</div>
            </div>
          ))}
        </div>
      </section>

      <section className="section-card">
        <div className="mb-4 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <h3 className="text-xl font-black">Rapor merkezi</h3>
            <p className="text-sm text-slate-500">Once ana sonucu gorun, sonra detay bloklarina inin. Bu kurgu, kullanicinin rapor icinde kaybolmasini azaltir.</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link to="/" className="btn-secondary">Bugunun operasyonu</Link>
            <Link to="/reservations" className="btn-secondary">Rezervasyon akisi</Link>
            <Link to="/events" className="btn-secondary">Etkinlik listesi</Link>
          </div>
        </div>
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-4">
          {reportSections.map((section) => (
            <div key={section.title} className="rounded-3xl border border-stone-200 bg-white p-4">
              <div className="font-black text-slate-950">{section.title}</div>
              <div className="mt-1 text-sm text-slate-500">{section.hint}</div>
            </div>
          ))}
        </div>
      </section>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-[1.2fr_0.8fr]">
        <section className="section-card">
          <div className="mb-4">
            <h3 className="text-xl font-black">Bugun neye bakilmali</h3>
            <p className="text-sm text-slate-500">Rapor icinde kaybolmamak icin oncelikli basliklari ozetledik.</p>
          </div>
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {focusItems.map((item) => (
              <div key={item.title} className="rounded-3xl border border-stone-200 bg-white p-4">
                <div className="font-black text-slate-950">{item.title}</div>
                <div className="mt-2 text-2xl font-black text-slate-950">{item.value}</div>
                <div className="mt-1 text-sm text-slate-500">{item.hint}</div>
              </div>
            ))}
          </div>
        </section>

        <section className="section-card">
          <div className="mb-4">
            <h3 className="text-xl font-black">Etkinlik performansi</h3>
            <p className="text-sm text-slate-500">Aralik icinde en iyi ve en zayif etkinlik sonucunu hizlica gosterir.</p>
          </div>
          <div className="space-y-3">
            <HighlightCard
              title="En iyi etkinlik"
              eventTitle={topEvent?.eventTitle || "Veri yok"}
              amount={topEvent ? formatMoney(topEvent.netProfit) : "-"}
              meta={topEvent ? `${topEvent.eventDate} - gelir ${formatMoney(topEvent.totalIncome)}` : "Bu aralikta etkinlik raporu yok"}
              tone="good"
            />
            <HighlightCard
              title="En cok dikkat isteyen"
              eventTitle={worstEvent?.eventTitle || "Veri yok"}
              amount={worstEvent ? formatMoney(worstEvent.netProfit) : "-"}
              meta={worstEvent ? `${worstEvent.eventDate} - gider ${formatMoney(worstEvent.totalExpense)}` : "Bu aralikta etkinlik raporu yok"}
              tone="warn"
            />
          </div>
        </section>
      </div>

      <section className="section-card">
        <div className="mb-4">
          <h3 className="text-xl font-black">Operasyon ozeti</h3>
          <p className="text-sm text-slate-500">Gunluk operasyonun ana para akislari tek blokta toplanir.</p>
        </div>
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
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
        <div className="mb-4">
          <h3 className="text-xl font-black">Muhasebe ana bloklari</h3>
          <p className="text-sm text-slate-500">Yeni omurgaya gore gider ve tahsilatlar operasyon siniflarina ayrildi.</p>
        </div>
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
          {accountingBlocks.map((block) => (
            <div key={block.title} className="rounded-3xl border border-stone-200 bg-white p-4">
              <div className="font-black text-slate-950">{block.title}</div>
              <div className="mt-2 text-2xl font-black text-slate-950">{formatMoney(block.amount)}</div>
              <div className="mt-1 text-xs text-slate-500">{block.hint}</div>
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
          <h3 className="mb-4 text-xl font-black">Rezervasyon kaporalari</h3>
          {reservationDeposits.length === 0 ? (
            <div className="empty-state">Bu aralikta kapora hareketi yok.</div>
          ) : (
            <div className="space-y-3">
              {reservationDeposits.slice(0, 8).map((row) => (
                <div key={row.id} className="rounded-lg border border-stone-200 bg-white p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="font-black text-slate-950">{row.categoryName || "Kapora"}</div>
                      <div className="text-sm text-slate-500">{row.transactionDate} - {row.description || "-"}</div>
                    </div>
                    <div className="font-black text-emerald-700">{formatMoney(row.amount)}</div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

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
          <h3 className="mb-4 text-xl font-black">Personel maliyetleri</h3>
          {fixedStaffTransactions.length + extraStaffTransactions.length === 0 ? (
            <div className="empty-state">Bu aralikta personel maliyeti yok.</div>
          ) : (
            <div className="space-y-3">
              {[...fixedStaffTransactions, ...extraStaffTransactions]
                .sort((a, b) => b.transactionDate.localeCompare(a.transactionDate) || b.id - a.id)
                .slice(0, 8)
                .map((row) => (
                <div key={row.id} className="rounded-lg border border-stone-200 bg-white p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-2">
                        <div className="font-black text-slate-950">{row.categoryName || "Personel maliyeti"}</div>
                        <span className={categoryMap.get(row.categoryId)?.operationGroup === "FIXED_STAFF" ? "status-pill bg-slate-100 text-slate-800" : "status-pill bg-amber-100 text-amber-800"}>
                          {categoryMap.get(row.categoryId)?.operationGroup === "FIXED_STAFF" ? "Sabit" : "Ek"}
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

        <section className="section-card">
          <h3 className="mb-4 text-xl font-black">Stok tuketim / fire</h3>
          {inventoryConsumptionTransactions.length + inventoryWasteTransactions.length === 0 ? (
            <div className="empty-state">Bu aralikta stok tuketim/fire kaydi yok.</div>
          ) : (
            <div className="space-y-3">
              {[...inventoryConsumptionTransactions, ...inventoryWasteTransactions]
                .sort((a, b) => b.transactionDate.localeCompare(a.transactionDate) || b.id - a.id)
                .slice(0, 8)
                .map((row) => (
                <div key={row.id} className="rounded-lg border border-stone-200 bg-white p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-2">
                        <div className="font-black text-slate-950">{row.categoryName || "Stok maliyeti"}</div>
                        <span className={row.operationSource === "INVENTORY_WASTE" ? "status-pill bg-red-100 text-red-800" : "status-pill bg-emerald-100 text-emerald-800"}>
                          {row.operationSource === "INVENTORY_WASTE" ? "Fire" : "Tuketim"}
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

function HighlightCard({
  title,
  eventTitle,
  amount,
  meta,
  tone
}: {
  title: string;
  eventTitle: string;
  amount: string;
  meta: string;
  tone: "good" | "warn";
}) {
  return (
    <div className={`rounded-3xl border p-4 ${tone === "good" ? "border-emerald-200 bg-emerald-50" : "border-amber-200 bg-amber-50"}`}>
      <div className="text-sm font-bold text-slate-600">{title}</div>
      <div className="mt-2 font-black text-slate-950">{eventTitle}</div>
      <div className="mt-2 text-2xl font-black text-slate-950">{amount}</div>
      <div className="mt-1 text-sm text-slate-600">{meta}</div>
    </div>
  );
}

function Value({ label, value, strong = false }: { label: string; value: string | number; strong?: boolean }) {
  return (
    <div>
      <div className="text-xs font-bold uppercase text-slate-500">{label}</div>
      <div className={strong ? "font-black text-slate-950" : "font-bold text-slate-800"}>{value}</div>
    </div>
  );
}
