import { useEffect, useMemo, useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { contactApi } from "../api/contactApi";
import { financeApi } from "../api/financeApi";
import { staffApi } from "../api/staffApi";
import type { ApiResponse } from "../types/api";
import { resolveApiError } from "../types/api";
import type { Contact } from "../types/contact";
import type {
  CategoryReportRow,
  DailyCashReport,
  EventProfitReportRow,
  FinanceDashboardSummary,
  FinanceDocument,
  FinanceDocumentStatus,
  FinanceOverviewReport,
  FinancialCategory,
  FinancialTransaction,
  RevenueChannelReportRow,
} from "../types/finance";
import type { ServicePayout } from "../types/staff";
import { formatMoney } from "../utils";

const today = new Date();
const monthStart = new Date(today.getFullYear(), today.getMonth(), 1).toISOString().slice(0, 10);
const monthEnd = new Date(today.getFullYear(), today.getMonth() + 1, 0).toISOString().slice(0, 10);

type ReportTab = "daily" | "summary" | "events" | "contacts" | "staff" | "inventory";

type DisplayRow = {
  label: string;
  value: ReactNode;
  hint?: string;
};

type ExpenseDetailRow = {
  id: string;
  description: string;
  category: string;
  paymentStatus: string;
  amount: number;
};

const reportTabs: Array<{ value: ReportTab; label: string; description: string }> = [
  { value: "daily", label: "Gün Sonu", description: "Kasa, gelir, gider ve kapanış özeti" },
  { value: "summary", label: "Yönetici Özeti", description: "Dönem geneli ana göstergeler" },
  { value: "events", label: "Etkinlikler", description: "Etkinlik bazlı kârlılık" },
  { value: "contacts", label: "Cariler", description: "Açık alacak ve borçlar" },
  { value: "staff", label: "Personel", description: "Servis hakedişleri" },
  { value: "inventory", label: "Stok & Kategori", description: "Stok, kanal ve kategori kırılımı" },
];

export function FinanceReportsPage() {
  const [startDate, setStartDate] = useState(monthStart);
  const [endDate, setEndDate] = useState(monthEnd);
  const [activeTab, setActiveTab] = useState<ReportTab>("daily");
  const [selectedEventId, setSelectedEventId] = useState<number | null>(null);

  const [overview, setOverview] = useState<FinanceOverviewReport | null>(null);
  const [dashboardSummary, setDashboardSummary] = useState<FinanceDashboardSummary | null>(null);
  const [cashReports, setCashReports] = useState<DailyCashReport[]>([]);
  const [documents, setDocuments] = useState<FinanceDocument[]>([]);
  const [categoryRows, setCategoryRows] = useState<CategoryReportRow[]>([]);
  const [channelRows, setChannelRows] = useState<RevenueChannelReportRow[]>([]);
  const [eventRows, setEventRows] = useState<EventProfitReportRow[]>([]);
  const [transactions, setTransactions] = useState<FinancialTransaction[]>([]);
  const [categories, setCategories] = useState<FinancialCategory[]>([]);
  const [contacts, setContacts] = useState<Contact[]>([]);
  const [payouts, setPayouts] = useState<ServicePayout[]>([]);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const categoryMap = useMemo(
    () => new Map(categories.map((category) => [category.id, category])),
    [categories]
  );

  const selectedEvent = useMemo(() => {
    if (eventRows.length === 0) return null;
    return eventRows.find((row) => row.eventId === selectedEventId) ?? eventRows[0];
  }, [eventRows, selectedEventId]);

  useEffect(() => {
    if (!selectedEventId && eventRows.length > 0) {
      setSelectedEventId(eventRows[0].eventId);
    }
  }, [eventRows, selectedEventId]);

  const selectedCashReport = useMemo(
    () =>
      cashReports.find((row) => row.reportDate === endDate) ??
      cashReports.find((row) => row.reportDate === selectedEvent?.eventDate) ??
      cashReports[0] ??
      null,
    [cashReports, endDate, selectedEvent]
  );

  const incomeDocuments = useMemo(
    () => documents.filter((row) => row.documentType === "INCOME"),
    [documents]
  );

  const expenseDocuments = useMemo(
    () => documents.filter((row) => row.documentType === "EXPENSE"),
    [documents]
  );

  const openReceivableAmount = useMemo(
    () =>
      incomeDocuments
        .filter((row) => row.status === "OPEN" || row.status === "PARTIALLY_SETTLED")
        .reduce((sum, row) => sum + Number(row.remainingAmount || 0), 0),
    [incomeDocuments]
  );

  const openPayableAmount = useMemo(
    () =>
      expenseDocuments
        .filter((row) => row.status === "OPEN" || row.status === "PARTIALLY_SETTLED")
        .reduce((sum, row) => sum + Number(row.remainingAmount || 0), 0),
    [expenseDocuments]
  );

  const collectedRevenueAmount = Number(overview?.totalIncome || 0);
  const paidCostAmount = Number(overview?.totalExpense || 0);
  const cashBasisProfit = collectedRevenueAmount - paidCostAmount;
  const totalAccruedRevenueAmount = collectedRevenueAmount + openReceivableAmount;
  const totalAccruedCostAmount = paidCostAmount + openPayableAmount;
  const accrualBasisProfit = totalAccruedRevenueAmount - totalAccruedCostAmount;

  const caporaIncome = useMemo(
    () =>
      transactions
        .filter((row) => row.operationSource === "RESERVATION_PAYMENT")
        .reduce((sum, row) => sum + Number(row.amount || 0), 0),
    [transactions]
  );

  const contactIncome = useMemo(
    () =>
      transactions
        .filter((row) => row.operationSource === "CONTACT_COLLECTION")
        .reduce((sum, row) => sum + Number(row.amount || 0), 0),
    [transactions]
  );

  const parkingIncome = useMemo(
    () =>
      transactions
        .filter((row) => (row.revenueChannelName || "").toLowerCase().includes("park"))
        .reduce((sum, row) => sum + Number(row.amount || 0), 0),
    [transactions]
  );

  const cardIncome = Number(selectedCashReport?.cardIncome || 0) + Number(selectedCashReport?.bankIncome || 0);
  const cashIncome = Number(selectedCashReport?.cashIncome || 0);
  const otherIncome = Math.max(0, collectedRevenueAmount - caporaIncome - contactIncome - parkingIncome);

  const expenseDetailRows = useMemo<ExpenseDetailRow[]>(() => {
    const paidExpenses = transactions
      .filter((row) => row.transactionType === "EXPENSE")
      .map((row) => ({
        id: `tx-${row.id}`,
        description: row.description || row.categoryName || "Gider",
        category: row.categoryName || "Genel gider",
        paymentStatus: "Ödendi",
        amount: Number(row.amount || 0),
      }));

    const openExpenses = expenseDocuments
      .filter((row) => Number(row.remainingAmount || 0) > 0)
      .map((row) => ({
        id: `doc-${row.id}`,
        description: row.description || categoryMap.get(row.categoryId)?.name || "Açık gider",
        category: categoryMap.get(row.categoryId)?.name || "Genel gider",
        paymentStatus: documentStatusLabel(row.status),
        amount: Number(row.remainingAmount || 0),
      }));

    return [...paidExpenses, ...openExpenses].sort((a, b) => b.amount - a.amount);
  }, [categoryMap, expenseDocuments, transactions]);

  const contactRows = useMemo(() => {
    return contacts
      .map((contact) => {
        const contactDocuments = documents.filter((row) => row.contactId === contact.id);
        const openReceivable = contactDocuments
          .filter((row) => row.documentType === "INCOME" && isOpenDocument(row.status))
          .reduce((sum, row) => sum + Number(row.remainingAmount || 0), 0);
        const openPayable = contactDocuments
          .filter((row) => row.documentType === "EXPENSE" && isOpenDocument(row.status))
          .reduce((sum, row) => sum + Number(row.remainingAmount || 0), 0);
        const collection = transactions
          .filter((row) => row.contactId === contact.id && row.transactionType === "INCOME")
          .reduce((sum, row) => sum + Number(row.amount || 0), 0);
        const payment = transactions
          .filter((row) => row.contactId === contact.id && row.transactionType === "EXPENSE")
          .reduce((sum, row) => sum + Number(row.amount || 0), 0);

        if (openReceivable <= 0 && openPayable <= 0 && collection <= 0 && payment <= 0) {
          return null;
        }

        return {
          id: contact.id,
          name: contact.name,
          openReceivable,
          openPayable,
          collection,
          payment,
          status:
            openReceivable > 0
              ? "Tahsil edilecek alacak var"
              : openPayable > 0
                ? "Ödenecek borç var"
                : "Dengede",
        };
      })
      .filter((row): row is NonNullable<typeof row> => Boolean(row))
      .sort((a, b) => b.openReceivable + b.openPayable - (a.openReceivable + a.openPayable));
  }, [contacts, documents, transactions]);

  const servicePayoutRows = useMemo(
    () =>
      payouts.flatMap((payout) =>
        payout.items.map((item) => ({
          ...item,
          payoutDate: payout.payoutDate,
          closingStatus: payout.closingStatus,
          paymentStatus: payout.paymentStatus,
        }))
      ),
    [payouts]
  );

  const servicePayoutTotalAmount = useMemo(
    () => servicePayoutRows.reduce((sum, item) => sum + Number(item.payoutAmount || 0), 0),
    [servicePayoutRows]
  );

  const servicePayoutPaidAmount = useMemo(
    () =>
      servicePayoutRows.reduce(
        (sum, item) =>
          sum + Number(item.paidAmount ?? (item.documentStatus === "SETTLED" ? item.payoutAmount : 0) ?? 0),
        0
      ),
    [servicePayoutRows]
  );

  const servicePayoutRemainingAmount = useMemo(
    () => servicePayoutRows.reduce((sum, item) => sum + Number(item.remainingAmount || 0), 0),
    [servicePayoutRows]
  );

  const servicePayoutOpenDocumentCount = useMemo(
    () =>
      servicePayoutRows.filter(
        (item) => Boolean(item.financeDocumentId) && Number(item.remainingAmount || 0) > 0
      ).length,
    [servicePayoutRows]
  );

  const servicePayoutSettledDocumentCount = useMemo(
    () =>
      servicePayoutRows.filter(
        (item) => Boolean(item.financeDocumentId) && item.documentStatus === "SETTLED"
      ).length,
    [servicePayoutRows]
  );

  const selectedEventSchedule = selectedEvent
    ? [formatTime(selectedEvent.eventStartTime), formatTime(selectedEvent.eventEndTime)]
        .filter(Boolean)
        .join(" - ") + (selectedEvent.venueName ? ` · ${selectedEvent.venueName}` : "")
    : "Henüz kayıt yok";

  const selectedEventGuestCount = selectedEvent?.actualGuestCount ?? selectedEvent?.coverCount ?? null;
  const selectedEventDepositValue =
    Number(selectedEvent?.pendingDepositAmount || 0) > 0
      ? formatMoney(selectedEvent?.pendingDepositAmount)
      : selectedEvent?.pendingDepositCount
        ? `${selectedEvent.pendingDepositCount} bekleyen kapora`
        : "0";

  const preparedAt = new Intl.DateTimeFormat("tr-TR", {
    dateStyle: "long",
    timeStyle: "short",
  }).format(new Date());

  const topEvent = useMemo(
    () => [...eventRows].sort((a, b) => Number(b.netProfit || 0) - Number(a.netProfit || 0))[0] ?? null,
    [eventRows]
  );

  const riskyEvent = useMemo(
    () => [...eventRows].sort((a, b) => Number(a.netProfit || 0) - Number(b.netProfit || 0))[0] ?? null,
    [eventRows]
  );

  const staffCostAmount = useMemo(
    () =>
      transactions
        .filter((row) => {
          const group = categoryMap.get(row.categoryId)?.operationGroup;
          return group === "FIXED_STAFF" || group === "EXTRA_STAFF" || row.operationSource === "STAFF_PAYOUT";
        })
        .reduce((sum, row) => sum + Number(row.amount || 0), 0),
    [categoryMap, transactions]
  );

  const inventoryCostAmount = useMemo(
    () =>
      transactions
        .filter((row) => {
          const group = categoryMap.get(row.categoryId)?.operationGroup;
          return (
            group === "INVENTORY_CONSUMPTION" ||
            group === "INVENTORY_WASTE" ||
            row.operationSource === "INVENTORY_USAGE" ||
            row.operationSource === "INVENTORY_WASTE"
          );
        })
        .reduce((sum, row) => sum + Number(row.amount || 0), 0),
    [categoryMap, transactions]
  );

  const load = async () => {
    setLoading(true);
    setError("");

    try {
      const [
        overviewRes,
        cashRes,
        categoryRes,
        channelRes,
        eventRes,
        transactionRes,
        documentRes,
        contactRes,
        payoutRes,
        financeCategoryRes,
        dashboardSummaryRes,
      ] = await Promise.all([
        financeApi.overviewReport(startDate, endDate),
        financeApi.cashReports(startDate, endDate),
        financeApi.categoryReport(startDate, endDate),
        financeApi.revenueChannelReport(startDate, endDate),
        financeApi.eventProfitReport(startDate, endDate),
        financeApi.transactions(startDate, endDate),
        financeApi.documents(startDate, endDate),
        contactApi.list(),
        staffApi.payouts(startDate, endDate),
        financeApi.categories(),
        financeApi.dashboardSummary(),
      ]);

      setOverview((overviewRes.data as ApiResponse<FinanceOverviewReport>).data);
      setCashReports((cashRes.data as ApiResponse<DailyCashReport[]>).data ?? []);
      setCategoryRows((categoryRes.data as ApiResponse<CategoryReportRow[]>).data ?? []);
      setChannelRows((channelRes.data as ApiResponse<RevenueChannelReportRow[]>).data ?? []);
      setEventRows((eventRes.data as ApiResponse<EventProfitReportRow[]>).data ?? []);
      setTransactions((transactionRes.data as ApiResponse<FinancialTransaction[]>).data ?? []);
      setDocuments((documentRes.data as ApiResponse<FinanceDocument[]>).data ?? []);
      setContacts((contactRes.data as ApiResponse<Contact[]>).data ?? []);
      setPayouts((payoutRes.data as ApiResponse<ServicePayout[]>).data ?? []);
      setCategories((financeCategoryRes.data as ApiResponse<FinancialCategory[]>).data ?? []);
      setDashboardSummary((dashboardSummaryRes.data as ApiResponse<FinanceDashboardSummary>).data);
    } catch (err) {
      setError(resolveApiError(err));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load().catch((err) => setError(resolveApiError(err)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handlePrint = () => window.print();

  return (
    <div className="space-y-5">
      <section className="no-print rounded-[2rem] bg-white p-6 shadow-sm">
        <div className="flex flex-col gap-5 xl:flex-row xl:items-start xl:justify-between">
          <div>
            <p className="text-xs font-black uppercase tracking-[0.3em] text-orange-500">Raporlar</p>
            <h1 className="mt-2 text-3xl font-black text-slate-950">Yönetici Raporları</h1>
            <p className="mt-1 max-w-2xl text-sm font-semibold text-slate-500">
              Önce ana sonucu görün, detayları ihtiyaç oldukça aşağıdaki bölümlerden inceleyin.
            </p>
          </div>

          <div className="grid w-full gap-3 md:grid-cols-[1fr_1fr_auto] xl:w-[720px]">
            <Field label="Başlangıç">
              <input className="input" type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} />
            </Field>
            <Field label="Bitiş">
              <input className="input" type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} />
            </Field>
            <button
              type="button"
              onClick={() => void load()}
              disabled={loading}
              className="self-end rounded-2xl bg-slate-950 px-6 py-3 text-sm font-black text-white disabled:opacity-50"
            >
              {loading ? "Yükleniyor..." : "Raporu Yenile"}
            </button>
          </div>
        </div>

        {error && (
          <div className="mt-4 rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-bold text-red-700">
            {error}
          </div>
        )}
      </section>

      <section className="no-print grid gap-3 md:grid-cols-2 xl:grid-cols-4">
        <Metric title="Toplam Gelir" value={formatMoney(collectedRevenueAmount)} hint="Tahsil edilen toplam gelir" />
        <Metric title="Toplam Gider" value={formatMoney(paidCostAmount)} hint="Ödenmiş toplam gider" />
        <Metric
          title="Nakit Sonuç"
          value={formatMoney(cashBasisProfit)}
          tone={cashBasisProfit < 0 ? "bad" : "good"}
          hint="Tahsilat - ödeme"
        />
        <Metric
          title="Açık Kalem"
          value={formatMoney(openReceivableAmount + openPayableAmount)}
          hint="Açık alacak + açık borç"
        />
      </section>

      <section className="no-print rounded-[2rem] bg-white p-3 shadow-sm">
        <div className="grid gap-2 md:grid-cols-3 xl:grid-cols-6">
          {reportTabs.map((tab) => (
            <button
              key={tab.value}
              type="button"
              onClick={() => setActiveTab(tab.value)}
              className={
                activeTab === tab.value
                  ? "rounded-3xl bg-slate-950 p-4 text-left text-white"
                  : "rounded-3xl p-4 text-left text-slate-700 transition hover:bg-stone-100"
              }
            >
              <span className="block text-sm font-black">{tab.label}</span>
              <span
                className={
                  activeTab === tab.value
                    ? "mt-1 block text-xs font-semibold text-slate-300"
                    : "mt-1 block text-xs font-semibold text-slate-500"
                }
              >
                {tab.description}
              </span>
            </button>
          ))}
        </div>
      </section>

      {activeTab === "daily" && (
        <DayEndReport
          startDate={startDate}
          endDate={endDate}
          selectedEvent={selectedEvent}
          eventRows={eventRows}
          selectedEventSchedule={selectedEventSchedule || "Henüz kayıt yok"}
          selectedEventGuestCount={selectedEventGuestCount}
          selectedEventDepositValue={selectedEventDepositValue}
          selectedCashReport={selectedCashReport}
          cashIncome={cashIncome}
          cardIncome={cardIncome}
          caporaIncome={caporaIncome}
          contactIncome={contactIncome}
          parkingIncome={parkingIncome}
          otherIncome={otherIncome}
          collectedRevenueAmount={collectedRevenueAmount}
          paidCostAmount={paidCostAmount}
          cashBasisProfit={cashBasisProfit}
          accrualBasisProfit={accrualBasisProfit}
          openReceivableAmount={openReceivableAmount}
          openPayableAmount={openPayableAmount}
          expenseDetailRows={expenseDetailRows}
          contactRows={contactRows}
          servicePayoutTotalAmount={servicePayoutTotalAmount}
          servicePayoutPaidAmount={servicePayoutPaidAmount}
          servicePayoutRemainingAmount={servicePayoutRemainingAmount}
          servicePayoutOpenDocumentCount={servicePayoutOpenDocumentCount}
          servicePayoutSettledDocumentCount={servicePayoutSettledDocumentCount}
          preparedAt={preparedAt}
          loading={loading}
          onRefresh={() => void load()}
          onPrint={handlePrint}
          onSelectEvent={setSelectedEventId}
        />
      )}

      {activeTab === "summary" && (
        <section className="rounded-[2rem] bg-white p-6 shadow-sm">
          <SectionTitle title="Yönetici Özeti" description="Raporu açınca önce bakılacak ana sonuçlar." />
          <div className="mt-5 grid gap-4 md:grid-cols-2 xl:grid-cols-4">
            <InfoCard title="Kasaya Giren" value={formatMoney(collectedRevenueAmount + contactIncome + caporaIncome)} hint="Gelir, cari tahsilat ve kapora" />
            <InfoCard title="Çıkan Toplam" value={formatMoney(paidCostAmount)} hint="Ödenmiş giderler" />
            <InfoCard title="Nakit Sonuç" value={formatMoney(cashBasisProfit)} hint="Güncel para hareketlerine göre" />
            <InfoCard title="Açık Kalemler" value={formatMoney(openReceivableAmount + openPayableAmount)} hint="Tahsil/ödeme bekleyen toplam" />
          </div>

          <div className="mt-6 grid gap-4 xl:grid-cols-2">
            <HighlightCard title="En İyi Etkinlik" event={topEvent} tone="good" />
            <HighlightCard title="Dikkat İsteyen Etkinlik" event={riskyEvent} tone="warn" />
          </div>
        </section>
      )}

      {activeTab === "events" && (
        <section className="rounded-[2rem] bg-white p-6 shadow-sm">
          <SectionTitle title="Etkinlik Kârlılığı" description="Tarih aralığındaki tüm etkinlikler 0 TL olsa bile listelenir." />
          <div className="mt-5">
            <DataTable
              headers={["Etkinlik", "Tarih", "Durum", "Gelir", "Gider", "Net"]}
              rows={eventRows.map((row) => [
                row.eventTitle,
                row.eventDate,
                eventStatusLabel(row.closingStatus || row.eventStatus),
                formatMoney(row.totalIncome),
                formatMoney(row.totalExpense),
                formatMoney(row.netProfit),
              ])}
              emptyText="Bu tarih aralığında etkinlik yok."
            />
          </div>
        </section>
      )}

      {activeTab === "contacts" && (
        <section className="rounded-[2rem] bg-white p-6 shadow-sm">
          <SectionTitle title="Cari Durumu" description="Açık alacak, açık borç, tahsilat ve ödemeler." />
          <div className="mt-5">
            <DataTable
              headers={["Cari", "Açık alacak", "Açık borç", "Tahsilat", "Ödeme", "Durum"]}
              rows={contactRows.map((row) => [
                row.name,
                formatMoney(row.openReceivable),
                formatMoney(row.openPayable),
                formatMoney(row.collection),
                formatMoney(row.payment),
                row.status,
              ])}
              emptyText="Bu tarih aralığında cari hareket yok."
            />
          </div>
        </section>
      )}

      {activeTab === "staff" && (
        <section className="rounded-[2rem] bg-white p-6 shadow-sm">
          <SectionTitle title="Personel ve Servis Hakedişi" description="Servis hakedişlerinin toplam, ödenen ve kalan durumu." />
          <div className="mt-5 grid gap-4 md:grid-cols-2 xl:grid-cols-4">
            <InfoCard title="Toplam Hakediş" value={formatMoney(servicePayoutTotalAmount)} hint="Dağıtılan servis tutarı" />
            <InfoCard title="Ödenen" value={formatMoney(servicePayoutPaidAmount)} hint="Kapanan ödeme" />
            <InfoCard title="Kalan" value={formatMoney(servicePayoutRemainingAmount)} hint="Ödeme bekleyen" />
            <InfoCard title="Açık Belge" value={servicePayoutOpenDocumentCount} hint={`${servicePayoutSettledDocumentCount} kapanan belge`} />
          </div>
          <div className="mt-5">
            <DataTable
              headers={["Personel", "Cari", "Hakediş", "Ödenen", "Kalan", "Durum"]}
              rows={servicePayoutRows.slice(0, 15).map((row) => [
                row.employeeName,
                row.contactName || "Cari bağlı değil",
                formatMoney(row.payoutAmount),
                formatMoney(row.paidAmount || 0),
                formatMoney(row.remainingAmount || 0),
                documentStatusLabel(row.documentStatus),
              ])}
              emptyText="Servis hakedişi kaydı yok."
            />
          </div>
        </section>
      )}

      {activeTab === "inventory" && (
        <section className="grid gap-4 xl:grid-cols-2">
          <div className="rounded-[2rem] bg-white p-6 shadow-sm">
            <SectionTitle title="Kategori Dağılımı" description="Gelir ve gider kategorilerine göre net durum." />
            <div className="mt-5">
              <DataTable
                headers={["Kategori", "Gelir", "Gider", "Net"]}
                rows={categoryRows.map((row) => [row.categoryName, formatMoney(row.income), formatMoney(row.expense), formatMoney(row.netTotal)])}
                emptyText="Kategori verisi yok."
              />
            </div>
          </div>
          <div className="rounded-[2rem] bg-white p-6 shadow-sm">
            <SectionTitle title="Gelir Kanalları" description="Bilet, kapora, otopark ve diğer gelir kanalları." />
            <div className="mt-5">
              <DataTable
                headers={["Kanal", "Tutar", "Kişi"]}
                rows={channelRows.map((row) => [row.revenueChannelName, formatMoney(row.amount), row.guestCount || 0])}
                emptyText="Gelir kanalı verisi yok."
              />
            </div>
          </div>
          <div className="rounded-[2rem] bg-white p-6 shadow-sm xl:col-span-2">
            <SectionTitle title="Stok ve Personel Baskısı" description="Stok, fire ve personel giderlerinin kısa özeti." />
            <div className="mt-5 grid gap-4 md:grid-cols-2 xl:grid-cols-4">
              <InfoCard title="Personel Gideri" value={formatMoney(staffCostAmount)} hint="Personel ve servis kaynaklı hareketler" />
              <InfoCard title="Stok Gideri" value={formatMoney(inventoryCostAmount)} hint="Tüketim ve fire kaynaklı hareketler" />
              <InfoCard title="Açık Borç" value={formatMoney(openPayableAmount)} hint="Ödeme bekleyen giderler" />
              <InfoCard title="Açık Alacak" value={formatMoney(openReceivableAmount)} hint="Tahsilat bekleyen gelirler" />
            </div>
          </div>
        </section>
      )}
    </div>
  );
}

function DayEndReport({
  startDate,
  endDate,
  selectedEvent,
  eventRows,
  selectedEventSchedule,
  selectedEventGuestCount,
  selectedEventDepositValue,
  selectedCashReport,
  cashIncome,
  cardIncome,
  caporaIncome,
  contactIncome,
  parkingIncome,
  otherIncome,
  collectedRevenueAmount,
  paidCostAmount,
  cashBasisProfit,
  accrualBasisProfit,
  openReceivableAmount,
  openPayableAmount,
  expenseDetailRows,
  contactRows,
  servicePayoutTotalAmount,
  servicePayoutPaidAmount,
  servicePayoutRemainingAmount,
  servicePayoutOpenDocumentCount,
  servicePayoutSettledDocumentCount,
  preparedAt,
  loading,
  onRefresh,
  onPrint,
  onSelectEvent,
}: {
  startDate: string;
  endDate: string;
  selectedEvent: EventProfitReportRow | null;
  eventRows: EventProfitReportRow[];
  selectedEventSchedule: string;
  selectedEventGuestCount: number | null;
  selectedEventDepositValue: string;
  selectedCashReport: DailyCashReport | null;
  cashIncome: number;
  cardIncome: number;
  caporaIncome: number;
  contactIncome: number;
  parkingIncome: number;
  otherIncome: number;
  collectedRevenueAmount: number;
  paidCostAmount: number;
  cashBasisProfit: number;
  accrualBasisProfit: number;
  openReceivableAmount: number;
  openPayableAmount: number;
  expenseDetailRows: ExpenseDetailRow[];
  contactRows: Array<{
    id: number;
    name: string;
    openReceivable: number;
    openPayable: number;
    collection: number;
    payment: number;
    status: string;
  }>;
  servicePayoutTotalAmount: number;
  servicePayoutPaidAmount: number;
  servicePayoutRemainingAmount: number;
  servicePayoutOpenDocumentCount: number;
  servicePayoutSettledDocumentCount: number;
  preparedAt: string;
  loading: boolean;
  onRefresh: () => void;
  onPrint: () => void;
  onSelectEvent: (eventId: number) => void;
}) {
  const isRangeReport = startDate !== endDate;

  return (
    <div className="day-end-report-print-area space-y-5">
      <section className="rounded-[2rem] bg-white p-6 shadow-sm">
        <div className="grid gap-6 xl:grid-cols-[1.4fr_1fr]">
          <div>
            <p className="text-xs font-black uppercase tracking-[0.3em] text-orange-500">Gün Sonu Raporu</p>
            <h2 className="mt-2 text-3xl font-black leading-tight text-slate-950">
              DADA SALON KABARETT GÜN SONU RAPORU
            </h2>
            <p className="mt-2 text-sm font-semibold text-slate-500">
              {isRangeReport ? "Seçili tarih aralığı için sade operasyon raporu." : "Seçili güne ait operasyon ve kasa raporu."}
            </p>
          </div>

          <div className="grid gap-3 md:grid-cols-2">
            <ValueBox label="Tarih" value={startDate === endDate ? startDate : `${startDate} - ${endDate}`} />
            <ValueBox label="Rapor tipi" value={isRangeReport ? "Aralık raporu" : "Tek gün"} />
            <ValueBox label="Seçili etkinlik" value={selectedEvent?.eventTitle || "Henüz kayıt yok"} />
            <ValueBox label="Hazırlanma" value={preparedAt} />
          </div>
        </div>

        <div className="no-print mt-5 flex flex-wrap gap-3">
          <button type="button" onClick={onRefresh} disabled={loading} className="btn-primary disabled:opacity-50">
            {loading ? "Yükleniyor..." : "Raporu Yenile"}
          </button>
          <button type="button" onClick={onPrint} className="btn-secondary">
            Yazdır / PDF Kaydet
          </button>
          <Link to="/" className="btn-secondary">
            Bugün Ekranına Git
          </Link>
        </div>
      </section>

      <section className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        <InfoCard title="Günlük Toplam Ciro" value={formatMoney(collectedRevenueAmount)} hint="Tahsil edilen gelirlerin toplamı" />
        <InfoCard title="Ödenen Gider" value={formatMoney(paidCostAmount)} hint="Kasadan/bankadan çıkan tutar" />
        <InfoCard title="Nakit Sonuç" value={formatMoney(cashBasisProfit)} hint={cashBasisProfit < 0 ? "Zarar görünümü" : "Pozitif sonuç"} />
        <InfoCard title="Açık Kalemler" value={formatMoney(openReceivableAmount + openPayableAmount)} hint="Açık alacak + açık borç" />
      </section>

      <section className="grid gap-5 xl:grid-cols-2">
        <ReportBlock
          title="Etkinlik Bilgisi"
          description={eventRows.length > 1 ? "Birden fazla etkinlik var. Detay için aşağıdan etkinlik seçin." : "Seçili etkinliğin operasyon özeti."}
        >
          <div className="grid gap-3">
            <ValueRow label="Etkinlik adı" value={selectedEvent?.eventTitle || "Henüz kayıt yok"} />
            <ValueRow label="Tarih" value={selectedEvent?.eventDate || "Henüz kayıt yok"} />
            <ValueRow label="Saat / salon" value={selectedEventSchedule || "Henüz kayıt yok"} />
            <ValueRow label="Beklenen misafir" value={selectedEvent?.expectedGuestCount ?? "Henüz kayıt yok"} />
            <ValueRow label="Rezervasyon sayısı" value={selectedEvent?.reservationCount ?? "Henüz kayıt yok"} />
            <ValueRow label="Kapora bekleyen" value={selectedEventDepositValue} />
            <ValueRow label="Kuver / müşteri sayısı" value={selectedEventGuestCount ?? "Henüz kayıt yok"} />
            <ValueRow label="Etkinlik durumu" value={eventStatusLabel(selectedEvent?.closingStatus || selectedEvent?.eventStatus)} />
          </div>
        </ReportBlock>

        <ReportBlock title="Gelir Özeti" description="Nakit, kart, kapora ve cari tahsilat kırılımı.">
          <div className="grid gap-3 md:grid-cols-2">
            <InfoCard title="Nakit gelir" value={formatMoney(cashIncome)} hint="Kasaya giren nakit" />
            <InfoCard title="Kredi kartı / POS" value={formatMoney(cardIncome)} hint="Kart ve banka gelirleri" />
            <InfoCard title="Kapora" value={formatMoney(caporaIncome)} hint="Rezervasyon kaporaları" />
            <InfoCard title="Cari tahsilat" value={formatMoney(contactIncome)} hint="Cari hesap tahsilatları" />
            <InfoCard title="Otopark geliri" value={formatMoney(parkingIncome)} hint="Varsa otopark geliri" />
            <InfoCard title="Diğer gelirler" value={formatMoney(otherIncome)} hint="Kalan gelir kalemleri" />
          </div>
        </ReportBlock>
      </section>

      <section className="grid gap-5 xl:grid-cols-2">
        <ReportBlock title="Kasa Özeti" description="Kasa açılışı, kasa çıkışı ve gün sonu farkı.">
          <div className="grid gap-3">
            <ValueRow label="Kasa açılışı" value={formatMoney(selectedCashReport?.openingCash)} />
            <ValueRow label="Yönetimden gelen tutar" value={formatMoney(selectedCashReport?.managementCashIn)} />
            <ValueRow
              label="Kasadan çıkan tutar"
              value={formatMoney(Number(selectedCashReport?.cashExpense || 0) + Number(selectedCashReport?.managementCashOut || 0))}
            />
            <ValueRow label="Reel kasa mevcudu" value={formatMoney(selectedCashReport?.actualCash)} />
            <ValueRow label="Kasada olması gereken tutar" value={formatMoney(selectedCashReport?.expectedCash)} />
            <ValueRow label="Kasa farkı" value={formatMoney(selectedCashReport?.cashDifference)} />
          </div>
        </ReportBlock>

        <ReportBlock title="Harcama Detayı" description="Ödenmiş ve açık gider kalemleri.">
          <DataTable
            headers={["Açıklama", "Kategori", "Durum", "Tutar"]}
            rows={expenseDetailRows.slice(0, 10).map((row) => [row.description, row.category, row.paymentStatus, formatMoney(row.amount)])}
            emptyText="Harcama kaydı yok."
          />
        </ReportBlock>
      </section>

      <section className="grid gap-5 xl:grid-cols-2">
        <ReportBlock title="Cari Durumu" description="Açık alacak, açık borç, tahsilat ve ödeme özeti.">
          <DataTable
            headers={["Cari", "Açık alacak", "Açık borç", "Tahsilat", "Ödeme"]}
            rows={contactRows.slice(0, 8).map((row) => [
              row.name,
              formatMoney(row.openReceivable),
              formatMoney(row.openPayable),
              formatMoney(row.collection),
              formatMoney(row.payment),
            ])}
            emptyText="Cari hareket yok."
          />
        </ReportBlock>

        <ReportBlock title="Servis Hakedişi" description="Personel servis dağıtımı ve ödeme durumu.">
          <div className="grid gap-3 md:grid-cols-2">
            <InfoCard title="Toplam hakediş" value={formatMoney(servicePayoutTotalAmount)} hint="Dağıtılan servis tutarı" />
            <InfoCard title="Ödenen" value={formatMoney(servicePayoutPaidAmount)} hint="Ödemesi yapılan" />
            <InfoCard title="Kalan" value={formatMoney(servicePayoutRemainingAmount)} hint="Ödeme bekleyen" />
            <InfoCard title="Belge durumu" value={`${servicePayoutOpenDocumentCount} açık`} hint={`${servicePayoutSettledDocumentCount} kapanan belge`} />
          </div>
        </ReportBlock>
      </section>

      <ReportBlock title="Kapanış Değerlendirmesi" description="Yönetime teslim edilecek kısa kapanış notu.">
        <div className="grid gap-3 md:grid-cols-3">
          <ValueBox label="Nakit sonuç" value={formatMoney(cashBasisProfit)} />
          <ValueBox label="Tahakkuk sonucu" value={formatMoney(accrualBasisProfit)} />
          <ValueBox label="Raporu hazırlayan" value="Sistem kullanıcısı" />
        </div>
        <div className="mt-4 rounded-2xl bg-stone-50 p-4 text-sm font-semibold text-slate-600">
          Henüz değerlendirme girilmedi.
        </div>
      </ReportBlock>

      {eventRows.length > 1 && (
        <section className="no-print rounded-[2rem] bg-white p-6 shadow-sm">
          <SectionTitle title="Tarih Aralığındaki Etkinlikler" description="Detayını görmek istediğiniz etkinliği seçin." />
          <div className="mt-5">
            <DataTable
              headers={["Etkinlik", "Tarih", "Gelir", "Gider", "Net", "Durum"]}
              rows={eventRows.map((row) => [
                <button
                  key={row.eventId}
                  type="button"
                  onClick={() => onSelectEvent(row.eventId)}
                  className={row.eventId === selectedEvent?.eventId ? "font-black text-orange-600" : "font-black text-slate-950"}
                >
                  {row.eventTitle}
                </button>,
                row.eventDate,
                formatMoney(row.totalIncome),
                formatMoney(row.totalExpense),
                formatMoney(row.netProfit),
                eventStatusLabel(row.closingStatus || row.eventStatus),
              ])}
            />
          </div>
        </section>
      )}
    </div>
  );
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1 block text-xs font-black uppercase tracking-[0.12em] text-slate-500">{label}</span>
      {children}
    </label>
  );
}

function Metric({
  title,
  value,
  hint,
  tone = "default",
}: {
  title: string;
  value: ReactNode;
  hint?: string;
  tone?: "default" | "good" | "bad";
}) {
  return (
    <div className="rounded-[2rem] bg-white p-5 shadow-sm">
      <div className="text-xs font-black uppercase tracking-[0.2em] text-slate-400">{title}</div>
      <div
        className={
          tone === "good"
            ? "mt-3 text-2xl font-black text-emerald-700"
            : tone === "bad"
              ? "mt-3 text-2xl font-black text-rose-700"
              : "mt-3 text-2xl font-black text-slate-950"
        }
      >
        {value}
      </div>
      {hint && <div className="mt-1 text-xs font-semibold text-slate-500">{hint}</div>}
    </div>
  );
}

function InfoCard({ title, value, hint }: { title: string; value: ReactNode; hint?: string }) {
  return (
    <div className="rounded-3xl border border-stone-200 bg-white p-4">
      <div className="text-sm font-black text-slate-950">{title}</div>
      <div className="mt-2 text-2xl font-black text-slate-950">{value}</div>
      {hint && <div className="mt-1 text-sm font-semibold text-slate-500">{hint}</div>}
    </div>
  );
}

function ValueBox({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="rounded-2xl border border-stone-200 bg-white px-4 py-3">
      <div className="text-xs font-black text-slate-500">{label}</div>
      <div className="mt-1 text-sm font-black text-slate-950">{value || "Henüz kayıt yok"}</div>
    </div>
  );
}

function ValueRow({ label, value }: DisplayRow) {
  return (
    <div className="flex items-center justify-between gap-4 rounded-2xl border border-stone-200 bg-white px-4 py-3">
      <span className="text-sm font-black text-slate-500">{label}</span>
      <span className="text-right text-sm font-black text-slate-950">{value || "Henüz kayıt yok"}</span>
    </div>
  );
}

function SectionTitle({ title, description }: { title: string; description: string }) {
  return (
    <div>
      <h2 className="text-xl font-black text-slate-950">{title}</h2>
      <p className="mt-1 text-sm font-semibold text-slate-500">{description}</p>
    </div>
  );
}

function ReportBlock({ title, description, children }: { title: string; description: string; children: ReactNode }) {
  return (
    <section className="rounded-[2rem] bg-white p-6 shadow-sm">
      <SectionTitle title={title} description={description} />
      <div className="mt-5">{children}</div>
    </section>
  );
}

function DataTable({
  headers,
  rows,
  emptyText = "Kayıt yok.",
}: {
  headers: string[];
  rows: ReactNode[][];
  emptyText?: string;
}) {
  if (rows.length === 0) return <EmptyState text={emptyText} />;

  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[640px] text-sm">
        <thead>
          <tr className="border-b border-stone-200 text-left text-xs uppercase tracking-[0.16em] text-slate-400">
            {headers.map((header) => (
              <th key={header} className="py-3 pr-4 font-black">
                {header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, rowIndex) => (
            <tr key={rowIndex} className="border-b border-stone-100">
              {row.map((cell, cellIndex) => (
                <td key={cellIndex} className="py-3 pr-4 font-bold text-slate-700">
                  {cell}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function EmptyState({ text }: { text: string }) {
  return (
    <div className="rounded-3xl border border-dashed border-stone-300 bg-stone-50 p-6 text-center text-sm font-bold text-slate-500">
      {text}
    </div>
  );
}

function HighlightCard({ title, event, tone }: { title: string; event: EventProfitReportRow | null; tone: "good" | "warn" }) {
  const className = tone === "good" ? "border-emerald-200 bg-emerald-50" : "border-amber-200 bg-amber-50";
  return (
    <div className={`rounded-3xl border p-5 ${className}`}>
      <div className="text-sm font-black text-slate-700">{title}</div>
      <div className="mt-2 text-lg font-black text-slate-950">{event?.eventTitle || "Veri yok"}</div>
      <div className="mt-2 text-2xl font-black text-slate-950">{event ? formatMoney(event.netProfit) : "-"}</div>
      <div className="mt-1 text-sm font-semibold text-slate-600">
        {event ? `${event.eventDate} • Gelir ${formatMoney(event.totalIncome)}` : "Bu aralıkta etkinlik raporu yok."}
      </div>
    </div>
  );
}

function documentStatusLabel(status?: FinanceDocumentStatus | string | null) {
  switch (status) {
    case "OPEN":
      return "Açık";
    case "PARTIALLY_SETTLED":
      return "Kısmi kapandı";
    case "SETTLED":
      return "Kapandı";
    case "VOIDED":
      return "İptal";
    default:
      return "Eski kayıt";
  }
}

function isOpenDocument(status?: FinanceDocumentStatus | string | null) {
  return status === "OPEN" || status === "PARTIALLY_SETTLED";
}

function eventStatusLabel(status?: string | null) {
  switch (status) {
    case "REPORTED":
    case "CLOSED":
      return "Raporlandı";
    case "COMPLETED":
      return "Tamamlandı";
    case "CANCELLED":
      return "İptal edildi";
    case "DRAFT":
      return "Taslak";
    case "PLANNED":
      return "Planlandı";
    case "ACTIVE":
      return "Aktif";
    case "OPEN":
      return "Açık";
    default:
      return status || "Henüz kayıt yok";
  }
}

function formatTime(value?: string | null) {
  if (!value) return "";
  if (value.length >= 5) return value.slice(0, 5);
  return value;
}