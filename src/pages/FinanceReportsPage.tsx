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
  FinanceDocument,
  FinanceDocumentStatus,
  FinanceDashboardSummary,
  FinanceOverviewReport,
  FinancialCategory,
  FinancialTransaction,
  RevenueChannelReportRow,
} from "../types/finance";
import type { ServicePayout } from "../types/staff";
import { formatMoney } from "../utils";
import { SelectBox, type SelectBoxOption } from "../components/ui/SelectBox";

const now = new Date();
const monthStart = new Date(now.getFullYear(), now.getMonth(), 1)
  .toISOString()
  .slice(0, 10);
const monthEnd = new Date(now.getFullYear(), now.getMonth() + 1, 0)
  .toISOString()
  .slice(0, 10);

type ReportTab =
  | "summary"
  | "daily"
  | "events"
  | "contacts"
  | "staff"
  | "inventory"
  | "categories";

const reportTabOptions: SelectBoxOption<ReportTab>[] = [
  {
    value: "summary",
    label: "Genel Özet",
    description: "Gelir, gider, net sonuç ve yönetici özeti",
  },
  {
    value: "daily",
    label: "Gün Sonu",
    description: "Kasa kapanışları, reel kasa ve kasa farkı",
  },
  {
    value: "events",
    label: "Etkinlik Kârlılığı",
    description: "Etkinlik bazlı gelir, gider ve net kâr",
  },
  {
    value: "contacts",
    label: "Cari Hareketler",
    description: "Cari tahsilat ve ödeme hareketleri",
  },
  {
    value: "staff",
    label: "Personel",
    description: "Personel maliyetleri ve servis hakedişleri",
  },
  {
    value: "inventory",
    label: "Stok",
    description: "Stok tüketim ve fire maliyetleri",
  },
  {
    value: "categories",
    label: "Kategori / Kanal",
    description: "Kategori ve gelir kanalı kırılımları",
  },
];

export function FinanceReportsPage() {
  const [startDate, setStartDate] = useState(monthStart);
  const [endDate, setEndDate] = useState(monthEnd);
  const [activeTab, setActiveTab] = useState<ReportTab>("daily");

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

  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const contactMap = useMemo(
    () => new Map(contacts.map((contact) => [contact.id, contact.name])),
    [contacts]
  );

  const categoryMap = useMemo(
    () => new Map(categories.map((category) => [category.id, category])),
    [categories]
  );

  const isSingleDay = startDate === endDate;
  const selectedCashReport = useMemo(
    () => cashReports.find((row) => row.reportDate === endDate) ?? cashReports[0] ?? null,
    [cashReports, endDate]
  );

  const incomeDocuments = useMemo(
    () => documents.filter((row) => row.documentType === "INCOME"),
    [documents]
  );

  const expenseDocuments = useMemo(
    () => documents.filter((row) => row.documentType === "EXPENSE"),
    [documents]
  );

  const openReceivableDocuments = useMemo(
    () =>
      incomeDocuments.filter(
        (row) => row.status === "OPEN" || row.status === "PARTIALLY_SETTLED"
      ),
    [incomeDocuments]
  );

  const openPayableDocuments = useMemo(
    () =>
      expenseDocuments.filter(
        (row) => row.status === "OPEN" || row.status === "PARTIALLY_SETTLED"
      ),
    [expenseDocuments]
  );

  const openReceivableAmount = useMemo(
    () =>
      openReceivableDocuments.reduce((sum, row) => sum + Number(row.remainingAmount || 0), 0),
    [openReceivableDocuments]
  );

  const openPayableAmount = useMemo(
    () =>
      openPayableDocuments.reduce((sum, row) => sum + Number(row.remainingAmount || 0), 0),
    [openPayableDocuments]
  );

  const collectedRevenueAmount = Number(overview?.totalIncome || 0);
  const paidCostAmount = Number(overview?.totalExpense || 0);
  const totalAccruedRevenueAmount = collectedRevenueAmount + openReceivableAmount;
  const totalAccruedCostAmount = paidCostAmount + openPayableAmount;
  const cashBasisProfit = collectedRevenueAmount - paidCostAmount;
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

  const otherIncome = Math.max(
    0,
    collectedRevenueAmount - caporaIncome - contactIncome - parkingIncome
  );

  const expenseDetailRows = useMemo(() => {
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
      .filter((row) => row.remainingAmount > 0)
      .map((row) => ({
        id: `doc-${row.id}`,
        description: row.description || categoryMap.get(row.categoryId)?.name || "Açık gider",
        category: categoryMap.get(row.categoryId)?.name || "Genel gider",
        paymentStatus: "Açık",
        amount: Number(row.remainingAmount || 0),
      }));

    return [...paidExpenses, ...openExpenses].sort((a, b) => b.amount - a.amount);
  }, [categoryMap, expenseDocuments, transactions]);

  const contactRows = useMemo(() => {
    return contacts
      .map((contact) => {
        const contactDocuments = documents.filter((row) => row.contactId === contact.id);
        const contactTxIncome = transactions
          .filter((row) => row.contactId === contact.id && row.transactionType === "INCOME")
          .reduce((sum, row) => sum + Number(row.amount || 0), 0);
        const contactTxExpense = transactions
          .filter((row) => row.contactId === contact.id && row.transactionType === "EXPENSE")
          .reduce((sum, row) => sum + Number(row.amount || 0), 0);
        const openReceivable = contactDocuments
          .filter((row) => row.documentType === "INCOME" && (row.status === "OPEN" || row.status === "PARTIALLY_SETTLED"))
          .reduce((sum, row) => sum + Number(row.remainingAmount || 0), 0);
        const openPayable = contactDocuments
          .filter((row) => row.documentType === "EXPENSE" && (row.status === "OPEN" || row.status === "PARTIALLY_SETTLED"))
          .reduce((sum, row) => sum + Number(row.remainingAmount || 0), 0);
        if (
          openReceivable <= 0 &&
          openPayable <= 0 &&
          contactTxIncome <= 0 &&
          contactTxExpense <= 0
        ) {
          return null;
        }
        const status =
          openReceivable > 0
            ? "Tahsil edilecek alacak var"
            : openPayable > 0
              ? "Ödenecek borç var"
              : "Dengede";
        return {
          id: contact.id,
          name: contact.name,
          openReceivable,
          openPayable,
          collection: contactTxIncome,
          payment: contactTxExpense,
          status,
        };
      })
      .filter((row): row is NonNullable<typeof row> => Boolean(row))
      .sort((a, b) => b.openReceivable + b.openPayable - (a.openReceivable + a.openPayable));
  }, [contacts, documents, transactions]);

  const companyExpenses = useMemo(
    () =>
      transactions.filter(
        (row) => categoryMap.get(row.categoryId)?.operationGroup === "GENERAL_EXPENSE"
      ),
    [categoryMap, transactions]
  );

  const reservationDeposits = useMemo(
    () =>
      transactions.filter(
        (row) =>
          row.operationSource === "RESERVATION_PAYMENT" ||
          categoryMap.get(row.categoryId)?.operationGroup === "RESERVATION_DEPOSIT"
      ),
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

  const fixedStaffTransactions = useMemo(
    () =>
      transactions.filter(
        (row) => categoryMap.get(row.categoryId)?.operationGroup === "FIXED_STAFF"
      ),
    [categoryMap, transactions]
  );

  const extraStaffTransactions = useMemo(
    () =>
      transactions.filter(
        (row) => categoryMap.get(row.categoryId)?.operationGroup === "EXTRA_STAFF"
      ),
    [categoryMap, transactions]
  );

  const inventoryConsumptionTransactions = useMemo(
    () =>
      transactions.filter(
        (row) =>
          row.operationSource === "INVENTORY_USAGE" ||
          categoryMap.get(row.categoryId)?.operationGroup === "INVENTORY_CONSUMPTION"
      ),
    [categoryMap, transactions]
  );

  const inventoryWasteTransactions = useMemo(
    () =>
      transactions.filter(
        (row) =>
          row.operationSource === "INVENTORY_WASTE" ||
          categoryMap.get(row.categoryId)?.operationGroup === "INVENTORY_WASTE"
      ),
    [categoryMap, transactions]
  );

  const topEvent = useMemo(
    () =>
      [...eventRows].sort(
        (a, b) => Number(b.netProfit || 0) - Number(a.netProfit || 0)
      )[0] ?? null,
    [eventRows]
  );

  const worstEvent = useMemo(
    () =>
      [...eventRows].sort(
        (a, b) => Number(a.netProfit || 0) - Number(b.netProfit || 0)
      )[0] ?? null,
    [eventRows]
  );

  const [selectedEventId, setSelectedEventId] = useState<number | null>(null);

  const selectedEvent = useMemo(
    () =>
      eventRows.find((row) => row.eventId === selectedEventId) ??
      eventRows[0] ??
      topEvent ??
      null,
    [eventRows, selectedEventId, topEvent]
  );

  useEffect(() => {
    if (eventRows.length > 0 && !eventRows.some((row) => row.eventId === selectedEventId)) {
      setSelectedEventId(eventRows[0].eventId);
    }
  }, [eventRows, selectedEventId]);

  const hasMultipleEvents = eventRows.length > 1;
  const selectedEventSchedule = useMemo(() => {
    if (!selectedEvent) return "Henüz kayıt yok";
    const parts = [selectedEvent.eventStartTime, selectedEvent.eventEndTime]
      .filter(Boolean)
      .join(" - ");
    const schedule = [parts, selectedEvent.venueName].filter(Boolean).join(" • ");
    return schedule || "Henüz kayıt yok";
  }, [selectedEvent]);

  const selectedEventGuestCount =
    selectedEvent?.actualGuestCount ?? selectedEvent?.coverCount ?? null;
  const selectedEventReservationCount = selectedEvent?.reservationCount ?? null;
  const selectedEventDepositValue =
    selectedEvent?.pendingDepositAmount != null
      ? `${formatMoney(selectedEvent.pendingDepositAmount)}${
          selectedEvent.pendingDepositCount != null ? ` (${selectedEvent.pendingDepositCount} kayıt)` : ""
        }`
      : selectedEvent?.pendingDepositCount != null
        ? `${selectedEvent.pendingDepositCount} kayıt`
        : "Henüz kayıt yok";
  const selectedEventStatus =
    selectedEvent?.closingStatus || selectedEvent?.eventStatus || "Henüz kayıt yok";
  const selectedEventStatusLabel = (() => {
    switch (selectedEventStatus) {
      case "PLANNING":
        return "Planlama";
      case "ON_SALE":
        return "Satışta";
      case "COMPLETED":
        return "Tamamlandı";
      case "CANCELLED":
        return "İptal";
      case "FINALIZED":
        return "Kapanış tamamlandı";
      case "Henüz kayıt yok":
        return selectedEventStatus;
      default:
        return selectedEventStatus;
    }
  })();

  const totals = useMemo(() => {
    const totalCompanyExpense = companyExpenses.reduce(
      (sum, row) => sum + Number(row.amount || 0),
      0
    );

    const totalReservationDeposit = reservationDeposits.reduce(
      (sum, row) => sum + Number(row.amount || 0),
      0
    );

    const totalContactCollection = contactCollections.reduce(
      (sum, row) => sum + Number(row.amount || 0),
      0
    );

    const totalContactPayment = contactPayments.reduce(
      (sum, row) => sum + Number(row.amount || 0),
      0
    );

    const totalFixedStaff = fixedStaffTransactions.reduce(
      (sum, row) => sum + Number(row.amount || 0),
      0
    );

    const totalExtraStaff = extraStaffTransactions.reduce(
      (sum, row) => sum + Number(row.amount || 0),
      0
    );

    const totalInventoryConsumption = inventoryConsumptionTransactions.reduce(
      (sum, row) => sum + Number(row.amount || 0),
      0
    );

    const totalInventoryWaste = inventoryWasteTransactions.reduce(
      (sum, row) => sum + Number(row.amount || 0),
      0
    );

    const totalServicePayout = payouts.reduce(
      (sum, row) => sum + Number(row.totalServiceAmount || 0),
      0
    );

    const paidServicePayout = payouts
      .filter((row) => row.paymentStatus === "PAID")
      .reduce((sum, row) => sum + Number(row.totalServiceAmount || 0), 0);

    const waitingServicePayout = payouts
      .filter((row) => row.closingStatus === "FINALIZED" && row.paymentStatus === "UNPAID")
      .reduce((sum, row) => sum + Number(row.totalServiceAmount || 0), 0);

    return {
      totalCompanyExpense,
      totalReservationDeposit,
      totalContactCollection,
      totalContactPayment,
      totalFixedStaff,
      totalExtraStaff,
      totalInventoryConsumption,
      totalInventoryWaste,
      totalServicePayout,
      paidServicePayout,
      waitingServicePayout,
    };
  }, [
    companyExpenses,
    contactCollections,
    contactPayments,
    extraStaffTransactions,
    fixedStaffTransactions,
    inventoryConsumptionTransactions,
    inventoryWasteTransactions,
    payouts,
    reservationDeposits,
  ]);

  const managerCards = useMemo(
    () => [
      {
        title: "Kasaya Giren",
        value: formatMoney(
          Number(overview?.totalIncome || 0) +
            totals.totalContactCollection +
            totals.totalReservationDeposit
        ),
        hint: "Gelir + cari tahsilat + kapora",
      },
      {
        title: "Çıkan Toplam",
        value: formatMoney(Number(overview?.totalExpense || 0) + totals.totalContactPayment),
        hint: "Gider + cari ödemeler",
      },
      {
        title: "Personel Yükü",
        value: formatMoney(totals.totalFixedStaff + totals.totalExtraStaff),
        hint: `${fixedStaffTransactions.length + extraStaffTransactions.length} personel hareketi`,
      },
      {
        title: "Stok Baskısı",
        value: formatMoney(totals.totalInventoryConsumption + totals.totalInventoryWaste),
        hint: `${
          inventoryConsumptionTransactions.length + inventoryWasteTransactions.length
        } stok hareketi`,
      },
    ],
    [
      extraStaffTransactions.length,
      fixedStaffTransactions.length,
      inventoryConsumptionTransactions.length,
      inventoryWasteTransactions.length,
      overview?.totalExpense,
      overview?.totalIncome,
      totals,
    ]
  );

  const servicePayoutRows = useMemo(
    () =>
      payouts.flatMap((payout) =>
        payout.items.map((item) => ({
          ...item,
          payoutDate: payout.payoutDate,
          paymentStatus: payout.paymentStatus,
          closingStatus: payout.closingStatus,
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
          sum +
          Number(item.paidAmount ?? (item.documentStatus === "SETTLED" ? item.payoutAmount : 0) ?? 0),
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
        (item) =>
          Boolean(item.financeDocumentId) &&
          (item.documentStatus === "OPEN" ||
            item.documentStatus === "PARTIALLY_SETTLED" ||
            Number(item.remainingAmount || 0) > 0)
      ).length,
    [servicePayoutRows]
  );

  const servicePayoutSettledDocumentCount = useMemo(
    () =>
      servicePayoutRows.filter(
        (item) =>
          Boolean(item.financeDocumentId) &&
          item.documentStatus === "SETTLED" && Number(item.remainingAmount || 0) <= 0
      ).length,
    [servicePayoutRows]
  );

  const documentStatusLabel = (status?: FinanceDocumentStatus | string | null) => {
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
  };

  const currentSystemDate = new Intl.DateTimeFormat("tr-TR", {
    dateStyle: "long",
    timeStyle: "short",
  }).format(new Date());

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
      setCashReports((cashRes.data as ApiResponse<DailyCashReport[]>).data);
      setCategoryRows((categoryRes.data as ApiResponse<CategoryReportRow[]>).data);
      setChannelRows((channelRes.data as ApiResponse<RevenueChannelReportRow[]>).data);
      setEventRows((eventRes.data as ApiResponse<EventProfitReportRow[]>).data);
      setTransactions((transactionRes.data as ApiResponse<FinancialTransaction[]>).data);
      setDocuments((documentRes.data as ApiResponse<FinanceDocument[]>).data);
      setContacts((contactRes.data as ApiResponse<Contact[]>).data);
      setPayouts((payoutRes.data as ApiResponse<ServicePayout[]>).data);
      setCategories((financeCategoryRes.data as ApiResponse<FinancialCategory[]>).data);
      setDashboardSummary(
        (dashboardSummaryRes.data as ApiResponse<FinanceDashboardSummary>).data
      );
    } catch (err) {
      setError(resolveApiError(err));
    } finally {
      setLoading(false);
    }
  };

  const reopenDay = async (row: DailyCashReport) => {
    if (!window.confirm(`${row.reportDate} tarihli gün tekrar açılsın mı?`)) return;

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
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const netAmount = Number(overview?.netTotal || 0);
  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="space-y-6">
      <section className="no-print rounded-3xl bg-white p-6 shadow-sm">
        <div className="flex flex-col gap-5 lg:flex-row lg:items-start lg:justify-between">
          <div>
            <p className="text-xs font-black uppercase tracking-[0.3em] text-orange-500">
              Raporlar
            </p>
            <h1 className="mt-2 text-3xl font-black text-slate-950">Yönetici Raporları</h1>
            <p className="mt-1 text-sm text-slate-500">
              Gün sonu, gelir-gider, etkinlik kârlılığı, cari, personel ve stok raporlarını
              sade şekilde takip edin.
            </p>
          </div>

          <div className="grid w-full gap-3 md:grid-cols-2 lg:w-[520px]">
            <Field label="Başlangıç">
              <input
                className="input"
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
              />
            </Field>

            <Field label="Bitiş">
              <input
                className="input"
                type="date"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
              />
            </Field>

            <div className="md:col-span-2">
              <SelectBox
                label="Rapor Tipi"
                value={activeTab}
                options={reportTabOptions}
                onChange={(value) => setActiveTab(value)}
              />
            </div>

            <button
              type="button"
              onClick={() => void load()}
              disabled={loading}
              className="md:col-span-2 rounded-2xl bg-slate-950 px-4 py-3 text-sm font-black text-white disabled:opacity-50"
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

      <section className="grid gap-4 md:grid-cols-2 xl:grid-cols-5">
        <Metric title="Toplam Gelir" value={formatMoney(overview?.totalIncome)} />
        <Metric title="Toplam Gider" value={formatMoney(overview?.totalExpense)} />
        <Metric title="Net Sonuç" value={formatMoney(netAmount)} />
        <Metric title="Kasa Farkı" value={formatMoney(overview?.cashDifference)} />
        <Metric title="Açık Alacak" value={formatMoney(dashboardSummary?.openReceivables)} />
      </section>

      <section className="grid gap-3 md:grid-cols-2 xl:grid-cols-6">
        {reportTabOptions.slice(0, 6).map((option) => (
          <button
            key={option.value}
            type="button"
            onClick={() => setActiveTab(option.value)}
            className={
              activeTab === option.value
                ? "rounded-3xl bg-slate-950 p-4 text-left text-white shadow-sm"
                : "rounded-3xl bg-white p-4 text-left shadow-sm transition hover:-translate-y-0.5 hover:shadow-md"
            }
          >
            <div
              className={
                activeTab === option.value
                  ? "text-sm font-black text-white"
                  : "text-sm font-black text-slate-950"
              }
            >
              {option.label}
            </div>
            <div
              className={
                activeTab === option.value
                  ? "mt-1 text-xs font-bold text-slate-300"
                  : "mt-1 text-xs font-bold text-slate-500"
              }
            >
              {option.description}
            </div>
          </button>
        ))}
      </section>

      {activeTab === "summary" && (
        <div className="space-y-6">
          <section className="rounded-3xl bg-white p-5 shadow-sm">
            <div className="mb-5">
              <h2 className="text-xl font-black text-slate-950">Yönetici Özeti</h2>
              <p className="text-sm text-slate-500">
                Raporu açan kişinin önce bakması gereken ana sonuçlar.
              </p>
            </div>

            <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
              {managerCards.map((card) => (
                <InfoCard key={card.title} title={card.title} value={card.value} hint={card.hint} />
              ))}
            </div>
          </section>

          <section className="grid gap-4 xl:grid-cols-2">
            <div className="rounded-3xl bg-white p-5 shadow-sm">
              <h2 className="text-xl font-black text-slate-950">Etkinlik Performansı</h2>
              <p className="mt-1 text-sm text-slate-500">
                Tarih aralığındaki en iyi ve en dikkat isteyen etkinlikler.
              </p>

              <div className="mt-5 space-y-3">
                <HighlightCard
                  title="En İyi Etkinlik"
                  eventTitle={topEvent?.eventTitle || "Veri yok"}
                  amount={topEvent ? formatMoney(topEvent.netProfit) : "-"}
                  meta={
                    topEvent
                      ? `${topEvent.eventDate} • Gelir ${formatMoney(topEvent.totalIncome)}`
                      : "Bu aralıkta etkinlik raporu yok."
                  }
                  tone="good"
                />

                <HighlightCard
                  title="Dikkat İsteyen Etkinlik"
                  eventTitle={worstEvent?.eventTitle || "Veri yok"}
                  amount={worstEvent ? formatMoney(worstEvent.netProfit) : "-"}
                  meta={
                    worstEvent
                      ? `${worstEvent.eventDate} • Gider ${formatMoney(worstEvent.totalExpense)}`
                      : "Bu aralıkta etkinlik raporu yok."
                  }
                  tone="warn"
                />
              </div>
            </div>

            <div className="rounded-3xl bg-white p-5 shadow-sm">
              <h2 className="text-xl font-black text-slate-950">Finansal Durum</h2>
              <p className="mt-1 text-sm text-slate-500">
                Kasa, banka/POS, açık alacak ve açık borç özeti.
              </p>

              <div className="mt-5 grid gap-3">
                <ValueRow label="Kasa Bakiyesi" value={formatMoney(dashboardSummary?.cashBalance)} />
                <ValueRow
                  label="Banka + POS"
                  value={formatMoney(
                    Number(dashboardSummary?.bankBalance || 0) +
                      Number(dashboardSummary?.cardBalance || 0)
                  )}
                />
                <ValueRow label="Açık Alacak" value={formatMoney(dashboardSummary?.openReceivables)} />
                <ValueRow label="Açık Borç" value={formatMoney(dashboardSummary?.openPayables)} />
              </div>
            </div>
          </section>
        </div>
      )}

      {activeTab === "daily" && (
        <div className="day-end-report-print-area space-y-6">
          <div className="print-only mb-4 rounded-3xl border border-stone-200 bg-white p-5">
            <p className="text-xs font-black uppercase tracking-[0.3em] text-orange-500">
              DADA SALON KABARETT GÜN SONU RAPORU
            </p>
            <div className="mt-3 grid gap-2 text-sm text-slate-700 md:grid-cols-3">
              <div>
                <span className="font-bold text-slate-500">Tarih:</span> {startDate} - {endDate}
              </div>
              <div>
                <span className="font-bold text-slate-500">Etkinlik:</span>{" "}
                {selectedEvent?.eventTitle || "Henüz kayıt yok"}
              </div>
              <div>
                <span className="font-bold text-slate-500">Rapor oluşturma zamanı:</span>{" "}
                {currentSystemDate}
              </div>
            </div>
          </div>
          <section className="rounded-3xl bg-white p-5 shadow-sm">
            <div className="no-print flex flex-col gap-5 lg:flex-row lg:items-start lg:justify-between">
              <div>
                <p className="text-xs font-black uppercase tracking-[0.3em] text-orange-500">
                  Gün Sonu Raporu
                </p>
                <h2 className="mt-2 text-3xl font-black text-slate-950">
                  DADA SALON KABARETT GÜN SONU RAPORU
                </h2>
                <p className="mt-2 text-sm text-slate-500">
                  {isSingleDay
                    ? "Bugün seçili olduğu için rapor tek gün sonu görünümünde hazırlanır."
                    : "Seçili tarih aralığı için gün sonu görünümüne yakın özet rapor."}
                </p>
              </div>

              <div className="no-print grid gap-3 md:grid-cols-2 lg:w-[560px]">
                <ValueRow label="Tarih aralığı" value={`${startDate} - ${endDate}`} />
                <ValueRow label="Rapor tipi" value={isSingleDay ? "Gün sonu" : "Aralık raporu"} />
                <ValueRow label="Hazırlanma" value={currentSystemDate} />
                <div className="flex items-center gap-3 md:col-span-2">
                  <button
                    type="button"
                    onClick={() => void load()}
                    disabled={loading}
                    className="flex-1 rounded-2xl bg-slate-950 px-4 py-3 text-sm font-black text-white disabled:opacity-50"
                  >
                    {loading ? "Yükleniyor..." : "Raporu Yenile"}
                  </button>
                  <button
                    type="button"
                    onClick={handlePrint}
                    className="rounded-2xl border border-stone-200 px-4 py-3 text-sm font-black text-slate-700 hover:bg-stone-50"
                  >
                    Yazdır / PDF Kaydet
                  </button>
                  <Link
                    to="/"
                    className="rounded-2xl border border-stone-200 px-4 py-3 text-sm font-black text-slate-700 hover:bg-stone-50"
                  >
                    Bugün Ekranına Git
                  </Link>
                </div>
              </div>
            </div>

            <div className="mt-5 rounded-3xl bg-stone-50 p-4">
              <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
                <InfoCard
                  title="Günlük Toplam Ciro"
                  value={formatMoney(collectedRevenueAmount)}
                  hint="Tahsil edilen gelirlerin toplamı"
                />
                <InfoCard
                  title="Nakit Sonuç"
                  value={formatMoney(cashBasisProfit)}
                  hint={cashBasisProfit < 0 ? "Zarar görünümü" : "Pozitif nakit sonuç"}
                />
                <InfoCard
                  title="Tahakkuk Sonucu"
                  value={formatMoney(accrualBasisProfit)}
                  hint={accrualBasisProfit < 0 ? "Zarar görünümü" : "Tahakkuk bazlı sonuç"}
                />
                <InfoCard
                  title="Açık Kalemler"
                  value={formatMoney(openReceivableAmount + openPayableAmount)}
                  hint="Açık alacak ve borç toplamı"
                />
              </div>
            </div>
          </section>

          <section className="grid gap-4 xl:grid-cols-2">
            <div className="rounded-3xl bg-white p-5 shadow-sm">
              <h3 className="text-xl font-black text-slate-950">Etkinlik Bilgisi</h3>
              <p className="mt-1 text-sm text-slate-500">
                {hasMultipleEvents
                  ? "Tarih aralığında birden fazla etkinlik var. Detay için listeden etkinlik seçin."
                  : "Kapanışa bağlı etkinlik özeti ve raporlanan performans."}
              </p>

              <div className="mt-4 grid gap-3">
                <ValueRow label="Seçili etkinlik" value={selectedEvent?.eventTitle || "Henüz kayıt yok"} />
                <ValueRow label="Tarih" value={selectedEvent?.eventDate || "Henüz kayıt yok"} />
                <ValueRow label="Saat / salon" value={selectedEventSchedule} />
                <ValueRow
                  label="Beklenen misafir"
                  value={selectedEvent?.expectedGuestCount ?? "Henüz kayıt yok"}
                />
                <ValueRow
                  label="Rezervasyon sayısı"
                  value={selectedEventReservationCount ?? "Henüz kayıt yok"}
                />
                <ValueRow label="Kapora bekleyen" value={selectedEventDepositValue} />
                <ValueRow
                  label="Kuver / müşteri sayısı"
                  value={selectedEventGuestCount ?? "Henüz kayıt yok"}
                />
                <ValueRow label="Etkinlik durumu" value={selectedEventStatusLabel} />
              </div>

              <div className="no-print mt-5">
                {eventRows.length === 0 ? (
                  <EmptyState text="Bu tarih aralığında etkinlik özeti bulunmuyor." />
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full min-w-[760px] text-sm">
                      <thead>
                        <tr className="border-b border-stone-200 text-left text-xs uppercase tracking-[0.16em] text-slate-400">
                          <th className="py-3">Etkinlik</th>
                          <th className="py-3">Tarih</th>
                          <th className="py-3">Gelir</th>
                          <th className="py-3">Gider</th>
                          <th className="py-3">Net</th>
                        </tr>
                      </thead>
                      <tbody>
                        {eventRows.slice(0, 5).map((row) => {
                          const isSelected = row.eventId === selectedEvent?.eventId;
                          return (
                            <tr
                              key={row.eventId}
                              role="button"
                              tabIndex={0}
                              onClick={() => setSelectedEventId(row.eventId)}
                              onKeyDown={(e) => {
                                if (e.key === "Enter" || e.key === " ") {
                                  e.preventDefault();
                                  setSelectedEventId(row.eventId);
                                }
                              }}
                              className={
                                isSelected
                                  ? "cursor-pointer border-b border-stone-100 bg-orange-50"
                                  : "cursor-pointer border-b border-stone-100 hover:bg-stone-50"
                              }
                            >
                              <td className="py-3 font-black text-slate-950">{row.eventTitle}</td>
                              <td className="py-3 font-bold text-slate-700">{row.eventDate}</td>
                              <td className="py-3 font-bold text-slate-700">
                                {formatMoney(row.totalIncome)}
                              </td>
                              <td className="py-3 font-bold text-slate-700">
                                {formatMoney(row.totalExpense)}
                              </td>
                              <td className="py-3 font-bold text-slate-700">
                                {formatMoney(row.netProfit)}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>

            <div className="rounded-3xl bg-white p-5 shadow-sm">
              <h3 className="text-xl font-black text-slate-950">Gelir Özeti</h3>
              <p className="mt-1 text-sm text-slate-500">
                Günlük nakit, kart, kapora ve cari tahsilat kırılımı.
              </p>

              <div className="mt-4 grid gap-3 md:grid-cols-2 xl:grid-cols-3">
                <InfoCard
                  title="Nakit gelir"
                  value={formatMoney(selectedCashReport?.cashIncome)}
                  hint="Kasaya giren nakit"
                />
                <InfoCard
                  title="Kredi kartı / POS"
                  value={formatMoney(selectedCashReport?.cardIncome)}
                  hint="Kart ve POS gelirleri"
                />
                <InfoCard title="Kapora" value={formatMoney(caporaIncome)} hint="Rezervasyon kaporaları" />
                <InfoCard
                  title="Cari tahsilat"
                  value={formatMoney(contactIncome)}
                  hint="Cari hesaplardan gelen tahsilatlar"
                />
                <InfoCard
                  title="Otopark geliri"
                  value={formatMoney(parkingIncome)}
                  hint="Varsa otopark gelirleri"
                />
                <InfoCard
                  title="Diğer gelirler"
                  value={formatMoney(otherIncome)}
                  hint="Kalan diğer gelir kalemleri"
                />
              </div>
            </div>
          </section>

          <section className="grid gap-4 xl:grid-cols-2">
            <div className="rounded-3xl bg-white p-5 shadow-sm">
              <h3 className="text-xl font-black text-slate-950">Kasa Özeti</h3>
              <p className="mt-1 text-sm text-slate-500">
                Kasa açılışı, girişler, çıkışlar ve gün sonu farkı.
              </p>

              <div className="mt-4 grid gap-3">
                <ValueRow label="Kasa açılışı" value={formatMoney(selectedCashReport?.openingCash)} />
                <ValueRow
                  label="Yönetimden gelen tutar"
                  value={formatMoney(selectedCashReport?.managementCashIn)}
                />
                <ValueRow
                  label="Kasadan çıkan tutar"
                  value={formatMoney(
                    Number(selectedCashReport?.cashExpense || 0) +
                      Number(selectedCashReport?.managementCashOut || 0)
                  )}
                />
                <ValueRow
                  label="Reel kasa mevcudu"
                  value={formatMoney(selectedCashReport?.actualCash)}
                />
                <ValueRow
                  label="Kasada olması gereken tutar"
                  value={formatMoney(selectedCashReport?.expectedCash)}
                />
                <ValueRow label="Kasa farkı" value={formatMoney(selectedCashReport?.cashDifference)} />
              </div>

              <div className="mt-4 rounded-2xl bg-slate-50 p-4 text-sm text-slate-600">
                {selectedCashReport
                  ? `${selectedCashReport.reportDate} gününe ait kasa kapanışı kullanıldı.`
                  : "Henüz kayıt yok."}
              </div>
            </div>

            <div className="rounded-3xl bg-white p-5 shadow-sm">
              <h3 className="text-xl font-black text-slate-950">Harcama Detayı</h3>
              <p className="mt-1 text-sm text-slate-500">
                Günlük kasa, işletme gideri, personel ve stok kırılımı.
              </p>

              {expenseDetailRows.length === 0 ? (
                <div className="mt-5">
                  <EmptyState text="Bu tarih aralığında harcama detayı yok." />
                </div>
              ) : (
                <div className="mt-5 space-y-4">
                  <DataTable
                    headers={["Açıklama", "Kategori", "Ödeme durumu", "Tutar"]}
                    rows={expenseDetailRows.slice(0, 12).map((row) => [
                      row.description,
                      row.category,
                      row.paymentStatus,
                      formatMoney(row.amount),
                    ])}
                  />

                  <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
                    <InfoCard
                      title="Günlük kasadan harcamalar"
                      value={formatMoney(paidCostAmount)}
                      hint="Ödenmiş günlük giderler"
                    />
                    <InfoCard
                      title="İşletme giderleri"
                      value={formatMoney(totals.totalCompanyExpense)}
                      hint="Genel işletme maliyetleri"
                    />
                    <InfoCard
                      title="Personel gideri"
                      value={formatMoney(totals.totalFixedStaff + totals.totalExtraStaff)}
                      hint="Sabit ve ek personel"
                    />
                    <InfoCard
                      title="Stok gideri"
                      value={formatMoney(
                        totals.totalInventoryConsumption + totals.totalInventoryWaste
                      )}
                      hint="Tüketim ve fire"
                    />
                  </div>
                </div>
              )}
            </div>
          </section>

          <section className="grid gap-4 xl:grid-cols-2">
            <div className="rounded-3xl bg-white p-5 shadow-sm">
              <h3 className="text-xl font-black text-slate-950">Cari Durumu</h3>
              <p className="mt-1 text-sm text-slate-500">
                Açık alacak, açık borç ve son durum özeti.
              </p>

              {contactRows.length === 0 ? (
                <div className="mt-5">
                  <EmptyState text="Bu tarih aralığında cari özeti yok." />
                </div>
              ) : (
                <div className="mt-5 overflow-x-auto">
                  <table className="w-full min-w-[760px] text-sm">
                    <thead>
                      <tr className="border-b border-stone-200 text-left text-xs uppercase tracking-[0.16em] text-slate-400">
                        <th className="py-3">Cari adı</th>
                        <th className="py-3">Açık alacak</th>
                        <th className="py-3">Açık borç</th>
                        <th className="py-3">Tahsilat</th>
                        <th className="py-3">Ödeme</th>
                        <th className="py-3">Son durum</th>
                      </tr>
                    </thead>
                    <tbody>
                      {contactRows.map((row) => (
                        <tr key={row.id} className="border-b border-stone-100">
                          <td className="py-3 font-black text-slate-950">{row.name}</td>
                          <td className="py-3 font-bold text-slate-700">
                            {formatMoney(row.openReceivable)}
                          </td>
                          <td className="py-3 font-bold text-slate-700">
                            {formatMoney(row.openPayable)}
                          </td>
                          <td className="py-3 font-bold text-emerald-700">
                            {formatMoney(row.collection)}
                          </td>
                          <td className="py-3 font-bold text-red-700">{formatMoney(row.payment)}</td>
                          <td className="py-3 font-bold text-slate-700">{row.status}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            <div className="rounded-3xl bg-white p-5 shadow-sm">
              <h3 className="text-xl font-black text-slate-950">Servis Hakedişi</h3>
              <p className="mt-1 text-sm text-slate-500">
                Finalize edilen servis hakedişleri ve ödeme durumu.
              </p>

              <div className="mt-4 grid gap-3 md:grid-cols-2 xl:grid-cols-5">
                <InfoCard
                  title="Servis hakedişi toplamı"
                  value={formatMoney(servicePayoutTotalAmount)}
                  hint="Oluşan toplam hakediş"
                />
                <InfoCard
                  title="Ödenen"
                  value={formatMoney(servicePayoutPaidAmount)}
                  hint="Ödeme işlenen tutar"
                />
                <InfoCard
                  title="Kalan"
                  value={formatMoney(servicePayoutRemainingAmount)}
                  hint="Bekleyen ödeme tutarı"
                />
                <InfoCard
                  title="Açık belge"
                  value={servicePayoutOpenDocumentCount}
                  hint="Ödeme bekleyen belgeler"
                />
                <InfoCard
                  title="Kapanan belge"
                  value={servicePayoutSettledDocumentCount}
                  hint="Tamamı kapatılan belgeler"
                />
              </div>

              <div className="mt-4 rounded-2xl bg-slate-50 p-4 text-sm text-slate-600">
                Servis hakedişleri final edilince cari borç olarak açılır, ödeme yapıldıkça kapanır.
              </div>

              {servicePayoutRows.length === 0 ? (
                <div className="mt-5">
                  <EmptyState text="Bu tarih aralığında servis hakedişi kaydı yok." />
                </div>
              ) : (
                <div className="mt-5 space-y-3">
                  {servicePayoutRows.slice(0, 10).map((item) => {
                    const tags = [
                      item.financeDocumentId ? "Belge oluşturuldu" : "Eski kayıt",
                      item.paymentSettlementId ? "Ödeme işlendi" : null,
                      Number(item.remainingAmount || 0) > 0 ? "Kalan ödeme var" : null,
                    ].filter(Boolean) as string[];

                    return (
                      <div
                        key={`${item.employeeId}-${item.contactMovementId ?? item.payoutAmount}-${item.payoutDate}`}
                        className="rounded-3xl border border-stone-200 bg-white p-4"
                      >
                        <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
                          <div>
                            <div className="flex flex-wrap items-center gap-2">
                              <h4 className="font-black text-slate-950">{item.employeeName}</h4>
                              <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-black text-slate-700">
                                {documentStatusLabel(item.documentStatus)}
                              </span>
                            </div>
                            <div className="mt-1 text-sm text-slate-500">
                              Cari: {item.contactName || "Bağlı cari yok"} • Tarih: {item.payoutDate}
                            </div>
                          </div>

                          <div className="text-lg font-black text-slate-950">
                            {formatMoney(item.payoutAmount)}
                          </div>
                        </div>

                        <div className="mt-4 grid gap-2 md:grid-cols-3">
                          <MiniValue label="Ödenen" value={formatMoney(item.paidAmount)} />
                          <MiniValue label="Kalan" value={formatMoney(item.remainingAmount)} />
                          <MiniValue
                            label="Belge"
                            value={item.financeDocumentId ? `#${item.financeDocumentId}` : "Yok"}
                          />
                        </div>

                        <div className="mt-3 flex flex-wrap gap-2">
                          {tags.map((tag) => (
                            <span
                              key={tag}
                              className="rounded-full bg-slate-100 px-3 py-1 text-xs font-black text-slate-700"
                            >
                              {tag}
                            </span>
                          ))}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </section>

          <section className="rounded-3xl bg-white p-5 shadow-sm">
            <h3 className="text-xl font-black text-slate-950">Kapanış Değerlendirmesi</h3>
            <p className="mt-1 text-sm text-slate-500">
              Raporun sonunda yöneticinin kısa notu ve sistem bilgisi yer alır.
            </p>

            <div className="mt-4 grid gap-3 md:grid-cols-2">
              <ValueRow label="Kapanış notu" value="Henüz değerlendirme girilmedi." />
              <ValueRow label="Raporu hazırlayan" value="Sistem" />
              <ValueRow label="Sistem tarihi" value={currentSystemDate} />
              <ValueRow
                label="Durum"
                value={isSingleDay ? "Tek gün raporu" : "Tarih aralığı raporu"}
              />
            </div>
          </section>

          <section className="no-print rounded-3xl bg-white p-5 shadow-sm">
            <div className="mb-5 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
              <div>
                <h2 className="text-xl font-black text-slate-950">Gün Sonu Kapanış Geçmişi</h2>
                <p className="text-sm text-slate-500">
                  Kasa kapanışı, beklenen kasa, reel kasa ve kasa farkı.
                </p>
              </div>

              <Link
                to="/"
                className="rounded-2xl border border-stone-200 px-4 py-2 text-sm font-black text-slate-700 hover:bg-stone-50"
              >
                Bugün Ekranına Git
              </Link>
            </div>

            {cashReports.length === 0 ? (
              <EmptyState text="Bu tarih aralığında gün sonu kapanışı yok." />
            ) : (
              <div className="space-y-3">
                {cashReports.map((row) => (
                  <div key={row.id} className="rounded-3xl border border-stone-200 p-4">
                    <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="font-black text-slate-950">{row.reportDate}</h3>
                          <span
                            className={
                              row.status === "CLOSED"
                                ? "rounded-full bg-slate-100 px-3 py-1 text-xs font-black text-slate-800"
                                : "rounded-full bg-amber-100 px-3 py-1 text-xs font-black text-amber-800"
                            }
                          >
                            {row.status === "CLOSED" ? "Kapalı" : "Tekrar Açıldı"}
                          </span>
                        </div>

                        <div className="mt-4 grid gap-3 md:grid-cols-5">
                          <MiniValue label="Gelir" value={formatMoney(row.totalIncome)} />
                          <MiniValue label="Gider" value={formatMoney(row.totalExpense)} />
                          <MiniValue label="Reel Kasa" value={formatMoney(row.actualCash)} />
                          <MiniValue label="Beklenen" value={formatMoney(row.expectedCash)} />
                          <MiniValue label="Fark" value={formatMoney(row.cashDifference)} strong />
                        </div>
                      </div>

                      <button
                        type="button"
                        disabled={loading || row.status === "REOPENED"}
                        onClick={() => reopenDay(row)}
                        className="rounded-2xl border border-stone-200 px-4 py-2 text-sm font-black text-slate-700 hover:bg-stone-50 disabled:opacity-50"
                      >
                        {row.status === "REOPENED" ? "Açık" : "Tekrar Aç"}
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      {false && (
        <section className="rounded-3xl bg-white p-5 shadow-sm">
          <div className="mb-5 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <div>
              <h2 className="text-xl font-black text-slate-950">Gün Sonu Kapanışları</h2>
              <p className="text-sm text-slate-500">
                Kasa kapanışı, beklenen kasa, reel kasa ve kasa farkı.
              </p>
            </div>

            <Link
              to="/"
              className="rounded-2xl border border-stone-200 px-4 py-2 text-sm font-black text-slate-700 hover:bg-stone-50"
            >
              Bugün Ekranına Git
            </Link>
          </div>

          {cashReports.length === 0 ? (
            <EmptyState text="Bu tarih aralığında gün sonu kapanışı yok." />
          ) : (
            <div className="space-y-3">
              {cashReports.map((row) => (
                <div key={row.id} className="rounded-3xl border border-stone-200 p-4">
                  <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="font-black text-slate-950">{row.reportDate}</h3>
                        <span
                          className={
                            row.status === "CLOSED"
                              ? "rounded-full bg-slate-100 px-3 py-1 text-xs font-black text-slate-800"
                              : "rounded-full bg-amber-100 px-3 py-1 text-xs font-black text-amber-800"
                          }
                        >
                          {row.status === "CLOSED" ? "Kapalı" : "Tekrar Açıldı"}
                        </span>
                      </div>

                      <div className="mt-4 grid gap-3 md:grid-cols-5">
                        <MiniValue label="Gelir" value={formatMoney(row.totalIncome)} />
                        <MiniValue label="Gider" value={formatMoney(row.totalExpense)} />
                        <MiniValue label="Reel Kasa" value={formatMoney(row.actualCash)} />
                        <MiniValue label="Beklenen" value={formatMoney(row.expectedCash)} />
                        <MiniValue label="Fark" value={formatMoney(row.cashDifference)} strong />
                      </div>
                    </div>

                    <button
                      type="button"
                      disabled={loading || row.status === "REOPENED"}
                      onClick={() => reopenDay(row)}
                      className="rounded-2xl border border-stone-200 px-4 py-2 text-sm font-black text-slate-700 hover:bg-stone-50 disabled:opacity-50"
                    >
                      {row.status === "REOPENED" ? "Açık" : "Tekrar Aç"}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {activeTab === "events" && (
        <section className="rounded-3xl bg-white p-5 shadow-sm">
          <div className="mb-5 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <div>
              <h2 className="text-xl font-black text-slate-950">Etkinlik Kâr / Zarar</h2>
              <p className="text-sm text-slate-500">
                Finans hareketi bağlanmış etkinliklerin gelir, gider ve net sonucu.
              </p>
            </div>

            <Link
              to="/events"
              className="rounded-2xl border border-stone-200 px-4 py-2 text-sm font-black text-slate-700 hover:bg-stone-50"
            >
              Etkinliklere Git
            </Link>
          </div>

          {eventRows.length === 0 ? (
            <EmptyState text="Bu tarih aralığında etkinliğe bağlı gelir-gider kaydı yok." />
          ) : (
            <DataTable
              headers={["Etkinlik", "Tarih", "Gelir", "Gider", "Net Kâr"]}
              rows={eventRows.map((row) => [
                row.eventTitle,
                row.eventDate,
                formatMoney(row.totalIncome),
                formatMoney(row.totalExpense),
                formatMoney(row.netProfit),
              ])}
            />
          )}
        </section>
      )}

      {activeTab === "contacts" && (
        <section className="rounded-3xl bg-white p-5 shadow-sm">
          <div className="mb-5">
            <h2 className="text-xl font-black text-slate-950">Cari Tahsilat / Ödeme</h2>
            <p className="text-sm text-slate-500">
              Cari hesaplara bağlı tahsilat ve ödeme hareketleri.
            </p>
          </div>

          {contactCollections.length + contactPayments.length === 0 ? (
            <EmptyState text="Bu tarih aralığında cari hareket yok." />
          ) : (
            <div className="space-y-3">
              {[...contactCollections, ...contactPayments]
                .sort(
                  (a, b) => b.transactionDate.localeCompare(a.transactionDate) || b.id - a.id
                )
                .map((row) => (
                  <MovementCard
                    key={row.id}
                    title={contactMap.get(row.contactId ?? 0) || "Cari"}
                    date={row.transactionDate}
                    description={row.description || "-"}
                    amount={formatMoney(row.amount)}
                    badge={row.transactionType === "INCOME" ? "Tahsilat" : "Ödeme"}
                    tone={row.transactionType === "INCOME" ? "good" : "bad"}
                  />
                ))}
            </div>
          )}
        </section>
      )}

      {activeTab === "staff" && (
        <section className="rounded-3xl bg-white p-5 shadow-sm">
          <div className="mb-5">
            <h2 className="text-xl font-black text-slate-950">Personel ve Servis Hakedişi</h2>
            <p className="text-sm text-slate-500">
              Sabit personel, ek personel ve servis hakedişi hareketleri.
            </p>
          </div>

          <div className="mb-5 grid gap-4 md:grid-cols-3">
            <InfoCard
              title="Personel Maliyeti"
              value={formatMoney(totals.totalFixedStaff + totals.totalExtraStaff)}
              hint={`${fixedStaffTransactions.length + extraStaffTransactions.length} hareket`}
            />
            <InfoCard
              title="Servis Hakedişi"
              value={formatMoney(totals.totalServicePayout)}
              hint={`${payouts.length} hakediş kaydı`}
            />
            <InfoCard
              title="Bekleyen Servis"
              value={formatMoney(totals.waitingServicePayout)}
              hint="Kapanışı yapılmış ama ödenmemiş servisler"
            />
          </div>

          {fixedStaffTransactions.length + extraStaffTransactions.length === 0 ? (
            <EmptyState text="Bu tarih aralığında personel maliyeti yok." />
          ) : (
            <div className="space-y-3">
              {[...fixedStaffTransactions, ...extraStaffTransactions]
                .sort(
                  (a, b) => b.transactionDate.localeCompare(a.transactionDate) || b.id - a.id
                )
                .map((row) => (
                  <MovementCard
                    key={row.id}
                    title={row.categoryName || "Personel Maliyeti"}
                    date={row.transactionDate}
                    description={row.description || "-"}
                    amount={formatMoney(row.amount)}
                    badge={
                      categoryMap.get(row.categoryId)?.operationGroup === "FIXED_STAFF"
                        ? "Sabit"
                        : "Ek"
                    }
                    tone="neutral"
                  />
                ))}
            </div>
          )}
        </section>
      )}

      {activeTab === "inventory" && (
        <section className="rounded-3xl bg-white p-5 shadow-sm">
          <div className="mb-5">
            <h2 className="text-xl font-black text-slate-950">Stok Tüketim / Fire</h2>
            <p className="text-sm text-slate-500">
              Etkinlik veya günlük operasyon kaynaklı stok tüketim ve fire maliyetleri.
            </p>
          </div>

          <div className="mb-5 grid gap-4 md:grid-cols-2">
            <InfoCard
              title="Stok Tüketim"
              value={formatMoney(totals.totalInventoryConsumption)}
              hint={`${inventoryConsumptionTransactions.length} tüketim hareketi`}
            />
            <InfoCard
              title="Stok Fire"
              value={formatMoney(totals.totalInventoryWaste)}
              hint={`${inventoryWasteTransactions.length} fire hareketi`}
            />
          </div>

          {inventoryConsumptionTransactions.length + inventoryWasteTransactions.length === 0 ? (
            <EmptyState text="Bu tarih aralığında stok tüketim/fire kaydı yok." />
          ) : (
           <div className="space-y-3">
            {[...inventoryConsumptionTransactions, ...inventoryWasteTransactions]
              .sort(
                (a, b) => b.transactionDate.localeCompare(a.transactionDate) || b.id - a.id
              )
              .map((row) => (
                <MovementCard
                  key={row.id}
                  title={row.categoryName || "Stok Maliyeti"}
                  date={row.transactionDate}
                  description={row.description || "-"}
                  amount={formatMoney(row.amount)}
                  badge={row.operationSource === "INVENTORY_WASTE" ? "Fire" : "Tüketim"}
                  tone={row.operationSource === "INVENTORY_WASTE" ? "bad" : "good"}
                />
              ))}
          </div>
          )}
        </section>
      )}

      {activeTab === "categories" && (
        <div className="grid gap-4 xl:grid-cols-2">
          <section className="rounded-3xl bg-white p-5 shadow-sm">
            <h2 className="mb-5 text-xl font-black text-slate-950">Gelir Kanalları</h2>

            {channelRows.length === 0 ? (
              <EmptyState text="Bu tarih aralığında gelir kanalı verisi yok." />
            ) : (
              <DataTable
                headers={["Kanal", "Kişi", "Gelir"]}
                rows={channelRows.map((row) => [
                  row.revenueChannelName,
                  row.guestCount || "-",
                  formatMoney(row.amount),
                ])}
              />
            )}
          </section>

          <section className="rounded-3xl bg-white p-5 shadow-sm">
            <h2 className="mb-5 text-xl font-black text-slate-950">
              Kategori Bazlı Gelir-Gider
            </h2>

            {categoryRows.length === 0 ? (
              <EmptyState text="Bu tarih aralığında kategori hareketi yok." />
            ) : (
              <DataTable
                headers={["Kategori", "Gelir", "Gider", "Net"]}
                rows={categoryRows.map((row) => [
                  row.categoryName,
                  formatMoney(row.income),
                  formatMoney(row.expense),
                  formatMoney(row.netTotal),
                ])}
              />
            )}
          </section>
        </div>
      )}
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

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="block">
      <span className="field-label">{label}</span>
      {children}
    </label>
  );
}

function InfoCard({
  title,
  value,
  hint,
}: {
  title: string;
  value: string | number;
  hint: string;
}) {
  return (
    <div className="rounded-3xl border border-stone-200 bg-white p-4">
      <div className="font-black text-slate-950">{title}</div>
      <div className="mt-2 text-2xl font-black text-slate-950">{value}</div>
      <div className="mt-1 text-sm text-slate-500">{hint}</div>
    </div>
  );
}

function HighlightCard({
  title,
  eventTitle,
  amount,
  meta,
  tone,
}: {
  title: string;
  eventTitle: string;
  amount: string;
  meta: string;
  tone: "good" | "warn";
}) {
  return (
    <div
      className={
        tone === "good"
          ? "rounded-3xl border border-emerald-200 bg-emerald-50 p-4"
          : "rounded-3xl border border-amber-200 bg-amber-50 p-4"
      }
    >
      <div className="text-sm font-bold text-slate-600">{title}</div>
      <div className="mt-2 font-black text-slate-950">{eventTitle}</div>
      <div className="mt-2 text-2xl font-black text-slate-950">{amount}</div>
      <div className="mt-1 text-sm text-slate-600">{meta}</div>
    </div>
  );
}

function ValueRow({ label, value }: { label: string; value: string | number }) {
  return (
    <div className="flex items-center justify-between gap-4 rounded-2xl border border-stone-200 px-4 py-3">
      <span className="text-sm font-bold text-slate-500">{label}</span>
      <span className="text-right text-sm font-black text-slate-950">{value}</span>
    </div>
  );
}

function MiniValue({
  label,
  value,
  strong,
}: {
  label: string;
  value: string | number;
  strong?: boolean;
}) {
  return (
    <div className="rounded-2xl bg-stone-50 px-3 py-3">
      <div className="text-xs font-black uppercase tracking-[0.16em] text-slate-400">
        {label}
      </div>
      <div
        className={
          strong
            ? "mt-1 text-sm font-black text-slate-950"
            : "mt-1 text-sm font-bold text-slate-700"
        }
      >
        {value}
      </div>
    </div>
  );
}

function MovementCard({
  title,
  date,
  description,
  amount,
  badge,
  tone,
}: {
  title: string;
  date: string;
  description: string;
  amount: string;
  badge: string;
  tone: "good" | "bad" | "neutral";
}) {
  const badgeClass =
    tone === "good"
      ? "bg-emerald-100 text-emerald-800"
      : tone === "bad"
        ? "bg-red-100 text-red-800"
        : "bg-slate-100 text-slate-800";

  return (
    <div className="rounded-3xl border border-stone-200 bg-white p-4">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="font-black text-slate-950">{title}</h3>
            <span className={`rounded-full px-3 py-1 text-xs font-black ${badgeClass}`}>
              {badge}
            </span>
          </div>
          <div className="mt-1 text-sm text-slate-500">
            {date} • {description}
          </div>
        </div>

        <div className="text-lg font-black text-slate-950">{amount}</div>
      </div>
    </div>
  );
}

function EmptyState({ text }: { text: string }) {
  return (
    <div className="rounded-3xl border border-dashed border-stone-300 p-8 text-center text-sm font-bold text-slate-500">
      {text}
    </div>
  );
}

function DataTable({
  headers,
  rows,
}: {
  headers: string[];
  rows: Array<Array<string | number>>;
}) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[760px] text-sm">
        <thead>
          <tr className="border-b border-stone-200 text-left text-xs uppercase tracking-[0.16em] text-slate-400">
            {headers.map((header) => (
              <th key={header} className="py-3">
                {header}
              </th>
            ))}
          </tr>
        </thead>

        <tbody>
          {rows.map((row, index) => (
            <tr key={index} className="border-b border-stone-100">
              {row.map((cell, cellIndex) => (
                <td
                  key={`${index}-${cellIndex}`}
                  className={
                    cellIndex === 0
                      ? "py-3 font-black text-slate-950"
                      : "py-3 font-bold text-slate-700"
                  }
                >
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
