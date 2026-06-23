import { useEffect, useMemo, useState } from "react";
import { authApi } from "../api/authApi";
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
  FinancialTransaction
} from "../types/finance";
import type { EventInventoryUsage } from "../types/inventory";
import type { ServicePayout } from "../types/staff";
import { formatMoney } from "../utils";

type ReportMode = "daily" | "events" | "totals";
type SectionKey =
  | "daily_summary"
  | "daily_rows"
  | "contact_moves"
  | "daily_extras"
  | "event_summary"
  | "event_rows"
  | "totals_summary"
  | "totals_rows"
  | "category_distribution";
type SectionPreferences = Record<ReportMode, SectionKey[]>;

const today = () => new Date().toISOString().slice(0, 10);
const monthStart = () => new Date(new Date().getFullYear(), new Date().getMonth(), 1).toISOString().slice(0, 10);

const defaultPreferences: SectionPreferences = {
  daily: ["daily_summary", "daily_rows", "contact_moves", "daily_extras"],
  events: ["event_summary", "event_rows"],
  totals: ["totals_summary", "totals_rows", "category_distribution"]
};

export function OperationsReportPage() {
  const [mode, setMode] = useState<ReportMode>("daily");
  const [startDate, setStartDate] = useState(monthStart());
  const [endDate, setEndDate] = useState(today());
  const [overview, setOverview] = useState<FinanceOverviewReport | null>(null);
  const [cashReports, setCashReports] = useState<DailyCashReport[]>([]);
  const [categoryRows, setCategoryRows] = useState<CategoryReportRow[]>([]);
  const [eventRows, setEventRows] = useState<EventProfitReportRow[]>([]);
  const [transactions, setTransactions] = useState<FinancialTransaction[]>([]);
  const [contacts, setContacts] = useState<Contact[]>([]);
  const [payouts, setPayouts] = useState<ServicePayout[]>([]);
  const [usages, setUsages] = useState<EventInventoryUsage[]>([]);
  const [preferences, setPreferences] = useState<SectionPreferences>(defaultPreferences);
  const [preferencesLoaded, setPreferencesLoaded] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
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
  const usageTotal = useMemo(
    () => usages.reduce((sum, row) => sum + Number(row.totalConsumptionCost || 0) + Number(row.totalWasteCost || 0), 0),
    [usages]
  );
  const payoutTotal = useMemo(
    () => payouts.reduce((sum, row) => sum + Number(row.totalServiceAmount || 0), 0),
    [payouts]
  );

  const load = async () => {
    setLoading(true);
    setError("");
    try {
      const [overviewRes, cashRes, categoryRes, eventRes, transactionRes, contactRes, payoutRes, usageRes] = await Promise.all([
        financeApi.overviewReport(startDate, endDate),
        financeApi.cashReports(startDate, endDate),
        financeApi.categoryReport(startDate, endDate),
        financeApi.eventProfitReport(startDate, endDate),
        financeApi.transactions(startDate, endDate),
        contactApi.list(),
        staffApi.payouts(startDate, endDate),
        inventoryApi.usageReport(startDate, endDate)
      ]);
      setOverview((overviewRes.data as ApiResponse<FinanceOverviewReport>).data);
      setCashReports((cashRes.data as ApiResponse<DailyCashReport[]>).data);
      setCategoryRows((categoryRes.data as ApiResponse<CategoryReportRow[]>).data);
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

  useEffect(() => {
    load().catch((err) => setError(resolveApiError(err)));
  }, []);

  useEffect(() => {
    const loadPreferences = async () => {
      try {
        const res = await authApi.operationsReportPreferences();
        const data = (res.data as ApiResponse<SectionPreferences>).data;
        setPreferences({
          daily: data.daily?.length ? data.daily : defaultPreferences.daily,
          events: data.events?.length ? data.events : defaultPreferences.events,
          totals: data.totals?.length ? data.totals : defaultPreferences.totals
        });
      } catch {
        setPreferences(defaultPreferences);
      } finally {
        setPreferencesLoaded(true);
      }
    };
    void loadPreferences();
  }, []);

  useEffect(() => {
    if (!preferencesLoaded) return;
    void authApi.updateOperationsReportPreferences(preferences);
  }, [preferences, preferencesLoaded]);

  const printReport = () => {
    window.print();
  };

  const exportReport = () => {
    const rows = buildExportRows({
      mode,
      cashReports,
      eventRows,
      categoryRows,
      companyExpenses,
      contactCollections,
      contactPayments,
      payouts,
      usages,
      contactMap,
      overview
    });
    const csv = toCsv(rows);
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = window.URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `operasyon-raporu-${mode}-${startDate}-${endDate}.csv`;
    link.click();
    window.URL.revokeObjectURL(url);
  };

  const moveSection = (section: SectionKey, direction: -1 | 1) => {
    setPreferences((prev) => {
      const list = [...prev[mode]];
      const index = list.indexOf(section);
      const nextIndex = index + direction;
      if (index < 0 || nextIndex < 0 || nextIndex >= list.length) return prev;
      [list[index], list[nextIndex]] = [list[nextIndex], list[index]];
      return { ...prev, [mode]: list };
    });
  };

  const toggleSection = (section: SectionKey) => {
    setPreferences((prev) => {
      const current = prev[mode];
      const enabled = current.includes(section);
      const base = defaultPreferences[mode];
      const next = enabled
        ? current.filter((item) => item !== section)
        : base.filter((item) => current.includes(item) || item === section);
      return { ...prev, [mode]: next };
    });
  };

  const resetSections = () => {
    setPreferences((prev) => ({ ...prev, [mode]: defaultPreferences[mode] }));
  };

  const sectionDefinitions = getSectionDefinitions({
    cashReports,
    payoutTotal,
    usageTotal,
    contactCollections,
    contactPayments,
    companyExpenses,
    payouts,
    usages,
    contactMap,
    eventRows,
    overview,
    categoryRows
  });

  const modeSections = sectionDefinitions[mode];
  const orderedSections = preferences[mode]
    .map((key) => modeSections.find((section) => section.key === key))
    .filter((section): section is NonNullable<typeof section> => Boolean(section));
  const hiddenSections = defaultPreferences[mode].filter((key) => !preferences[mode].includes(key));

  return (
    <div className="page-stack print-report">
      <div className="hidden print:block">
        <div className="text-2xl font-black text-slate-950">Operasyon Raporu</div>
        <div className="mt-1 text-sm text-slate-600">
          Donem: {startDate} - {endDate} | Gorunum: {modeLabel(mode)}
        </div>
      </div>

      <div className="page-heading no-print">
        <div>
          <div className="eyebrow">Operasyon Raporu</div>
          <h2 className="page-title">Gun sonu, organizasyon ve genel toplam</h2>
          <p className="page-subtitle">Musterinin kullandigi excel mantigina yakin sekilde gun sonu raporu, organizasyon bazli degerlendirme ve genel toplam tek ekranda toplandi.</p>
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
          <button className="btn-secondary col-span-2" disabled={loading} onClick={() => void load()}>
            {loading ? "Yukleniyor..." : "Raporu yenile"}
          </button>
          <button className="btn-secondary col-span-2" disabled={loading} onClick={printReport}>
            Yazdir / PDF
          </button>
          <button className="btn-primary col-span-2" disabled={loading} onClick={exportReport}>
            CSV indir
          </button>
        </div>
      </div>

      {error && <p className="error-box">{error}</p>}

      <div className="no-print flex flex-wrap gap-2 rounded-2xl border border-stone-200 bg-white p-2">
        <ModeButton active={mode === "daily"} onClick={() => setMode("daily")} label="Gun Sonu Raporu" />
        <ModeButton active={mode === "events"} onClick={() => setMode("events")} label="Organizasyon Bazli" />
        <ModeButton active={mode === "totals"} onClick={() => setMode("totals")} label="Genel Toplam" />
        <button className="btn-secondary ml-auto !px-4 !py-2" type="button" onClick={() => setShowSettings((prev) => !prev)}>
          {showSettings ? "Ayarları gizle" : "Gorunum ayarlari"}
        </button>
      </div>

      {showSettings && (
        <section className="section-card no-print">
          <div className="mb-4 flex items-center justify-between gap-3">
            <div>
              <h3 className="text-xl font-black">Bolum duzeni</h3>
              <p className="text-sm text-slate-500">Bu gorunumde hangi bloklar gorunsun ve hangi sirada olsun buradan ayarlayabilirsiniz.</p>
            </div>
            <button className="btn-secondary !px-4 !py-2" type="button" onClick={resetSections}>Varsayilana don</button>
          </div>
          <div className="space-y-3">
            {defaultPreferences[mode].map((key) => {
              const section = modeSections.find((item) => item.key === key);
              if (!section) return null;
              const enabled = preferences[mode].includes(key);
              const index = preferences[mode].indexOf(key);
              return (
                <div key={key} className="flex flex-col gap-3 rounded-lg border border-stone-200 bg-white p-4 md:flex-row md:items-center md:justify-between">
                  <div>
                    <div className="font-black text-slate-950">{section.title}</div>
                    <div className="text-sm text-slate-500">{enabled ? `Sira: ${index + 1}` : "Gizli"}</div>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button className={enabled ? "btn-primary !px-4 !py-2" : "btn-secondary !px-4 !py-2"} type="button" onClick={() => toggleSection(key)}>
                      {enabled ? "Gosteriliyor" : "Goster"}
                    </button>
                    <button className="btn-secondary !px-4 !py-2" type="button" disabled={!enabled || index <= 0} onClick={() => moveSection(key, -1)}>Yukari</button>
                    <button className="btn-secondary !px-4 !py-2" type="button" disabled={!enabled || index === preferences[mode].length - 1} onClick={() => moveSection(key, 1)}>Asagi</button>
                  </div>
                </div>
              );
            })}
          </div>
          {hiddenSections.length > 0 && (
            <div className="mt-4 text-sm text-slate-500">
              Gizli bolumler: {hiddenSections.map((key) => modeSections.find((item) => item.key === key)?.title).filter(Boolean).join(", ")}
            </div>
          )}
        </section>
      )}

      {orderedSections.map((section) => (
        <div key={section.key}>{section.render()}</div>
      ))}
    </div>
  );
}

function getSectionDefinitions({
  cashReports,
  payoutTotal,
  usageTotal,
  contactCollections,
  contactPayments,
  companyExpenses,
  payouts,
  usages,
  contactMap,
  eventRows,
  overview,
  categoryRows
}: {
  cashReports: DailyCashReport[];
  payoutTotal: number;
  usageTotal: number;
  contactCollections: FinancialTransaction[];
  contactPayments: FinancialTransaction[];
  companyExpenses: FinancialTransaction[];
  payouts: ServicePayout[];
  usages: EventInventoryUsage[];
  contactMap: Map<number, string>;
  eventRows: EventProfitReportRow[];
  overview: FinanceOverviewReport | null;
  categoryRows: CategoryReportRow[];
}): Record<ReportMode, Array<{ key: SectionKey; title: string; render: () => JSX.Element }>> {
  const paidPayouts = payouts.filter((row) => row.paymentStatus === "PAID");
  const waitingPayouts = payouts.filter((row) => row.closingStatus === "FINALIZED" && row.paymentStatus === "UNPAID");
  const paidPayoutTotal = paidPayouts.reduce((sum, row) => sum + Number(row.totalServiceAmount || 0), 0);
  const waitingPayoutTotal = waitingPayouts.reduce((sum, row) => sum + Number(row.totalServiceAmount || 0), 0);
  return {
    daily: [
      {
        key: "daily_summary",
        title: "Gun sonu ust ozet",
        render: () => (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
            <Metric title="Kapanis adedi" value={cashReports.length} />
            <Metric title="Kasa farki" value={formatMoney(cashReports.reduce((sum, row) => sum + Number(row.cashDifference || 0), 0))} />
            <Metric title="Servis hakediş toplamı" value={formatMoney(payoutTotal)} />
            <Metric title="Ödenen servis" value={formatMoney(paidPayoutTotal)} />
            <Metric title="Bekleyen servis" value={formatMoney(waitingPayoutTotal)} />
            <Metric title="Stok tuketim / fire" value={formatMoney(usageTotal)} />
          </div>
        )
      },
      {
        key: "daily_rows",
        title: "Gun sonu raporu",
        render: () => (
          <section className="section-card">
            <h3 className="mb-4 text-xl font-black">Gun Sonu Raporu</h3>
            {cashReports.length === 0 ? (
              <div className="empty-state">Bu aralikta gun sonu kapanisi yok.</div>
            ) : (
              <div className="space-y-3">
                {cashReports.map((row) => (
                  <div key={row.id} className="rounded-lg border border-stone-200 bg-white p-4">
                    <div className="grid grid-cols-2 gap-3 lg:grid-cols-6">
                      <Value label="Tarih" value={row.reportDate} />
                      <Value label="Durum" value={row.status === "CLOSED" ? "Kapali" : "Acildi"} />
                      <Value label="Gelir" value={formatMoney(row.totalIncome)} />
                      <Value label="Gider" value={formatMoney(row.totalExpense)} />
                      <Value label="Reel kasa" value={formatMoney(row.actualCash)} />
                      <Value label="Fark" value={formatMoney(row.cashDifference)} strong />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        )
      },
      {
        key: "contact_moves",
        title: "Cari tahsilatlar ve odemeler",
        render: () => (
          <section className="section-card">
            <h3 className="mb-4 text-xl font-black">Cari Tahsilatlar ve Odemeler</h3>
            {contactCollections.length + contactPayments.length === 0 ? (
              <div className="empty-state">Bu aralikta cari hareket yok.</div>
            ) : (
              <div className="space-y-3">
                {[...contactCollections, ...contactPayments]
                  .sort((a, b) => b.transactionDate.localeCompare(a.transactionDate) || b.id - a.id)
                  .slice(0, 10)
                  .map((row) => (
                    <div key={row.id} className="rounded-lg border border-stone-200 bg-white p-4">
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <div className="font-black text-slate-950">{contactMap.get(row.contactId ?? 0) || "Cari"}</div>
                          <div className="text-sm text-slate-500">{row.transactionDate} - {row.description || "-"}</div>
                        </div>
                        <div className="text-right">
                          <div className="font-black text-slate-950">{formatMoney(row.amount)}</div>
                          <div className="text-xs text-slate-500">{row.transactionType === "INCOME" ? "Tahsilat" : "Odeme"}</div>
                        </div>
                      </div>
                    </div>
                  ))}
              </div>
            )}
          </section>
        )
      },
      {
        key: "daily_extras",
        title: "Kasa nakit cikislari ve ek kalemler",
        render: () => (
          <section className="section-card">
            <h3 className="mb-4 text-xl font-black">Kasa Nakit Cikislari ve Ek Kalemler</h3>
            <div className="space-y-3">
              <SummaryRow label="Sirket giderleri" value={formatMoney(companyExpenses.reduce((sum, row) => sum + Number(row.amount || 0), 0))} detail={`${companyExpenses.length} hareket`} />
              <SummaryRow label="Ödenen servis hakedişi" value={formatMoney(paidPayoutTotal)} detail={`${paidPayouts.length} kayıt`} />
              <SummaryRow label="Bekleyen servis hakedişi" value={formatMoney(waitingPayoutTotal)} detail={`${waitingPayouts.length} kayıt`} />
              <SummaryRow label="Stok tuketim / fire" value={formatMoney(usageTotal)} detail={`${usages.length} kayit`} />
            </div>
          </section>
        )
      }
    ],
    events: [
      {
        key: "event_summary",
        title: "Organizasyon ust ozet",
        render: () => (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            <Metric title="Etkinlik sayisi" value={eventRows.length} />
            <Metric title="Toplam gelir" value={formatMoney(eventRows.reduce((sum, row) => sum + Number(row.totalIncome || 0), 0))} />
            <Metric title="Toplam gider" value={formatMoney(eventRows.reduce((sum, row) => sum + Number(row.totalExpense || 0), 0))} />
          </div>
        )
      },
      {
        key: "event_rows",
        title: "Organizasyon bazli degerlendirme",
        render: () => (
          <section className="section-card">
            <h3 className="mb-4 text-xl font-black">Organizasyon Bazli Degerlendirme</h3>
            {eventRows.length === 0 ? (
              <div className="empty-state">Bu aralikta etkinlik bazli finans kaydi yok.</div>
            ) : (
              <div className="space-y-3">
                {eventRows.map((row) => (
                  <div key={row.eventId} className="rounded-lg border border-stone-200 bg-white p-4">
                    <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
                      <div>
                        <div className="font-black text-slate-950">{row.eventTitle}</div>
                        <div className="text-sm text-slate-500">{row.eventDate}</div>
                      </div>
                      <div className="grid grid-cols-3 gap-4 text-sm">
                        <Value label="Gelir" value={formatMoney(row.totalIncome)} />
                        <Value label="Gider" value={formatMoney(row.totalExpense)} />
                        <Value label="Net" value={formatMoney(row.netProfit)} strong />
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        )
      }
    ],
    totals: [
      {
        key: "totals_summary",
        title: "Genel toplam ust ozet",
        render: () => (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
            <Metric title="Toplam gelir" value={formatMoney(overview?.totalIncome)} />
            <Metric title="Toplam gider" value={formatMoney(overview?.totalExpense)} />
            <Metric title="Net toplam" value={formatMoney(overview?.netTotal)} />
            <Metric title="Kasa farki" value={formatMoney(overview?.cashDifference)} />
          </div>
        )
      },
      {
        key: "totals_rows",
        title: "Genel toplam ana kalemler",
        render: () => (
          <section className="section-card">
            <h3 className="mb-4 text-xl font-black">Genel Toplam Ana Kalemler</h3>
            <div className="space-y-3">
              <SummaryRow label="Sirket giderleri" value={formatMoney(companyExpenses.reduce((sum, row) => sum + Number(row.amount || 0), 0))} detail={`${companyExpenses.length} hareket`} />
              <SummaryRow label="Cari tahsilat" value={formatMoney(contactCollections.reduce((sum, row) => sum + Number(row.amount || 0), 0))} detail={`${contactCollections.length} hareket`} />
              <SummaryRow label="Cari odeme" value={formatMoney(contactPayments.reduce((sum, row) => sum + Number(row.amount || 0), 0))} detail={`${contactPayments.length} hareket`} />
              <SummaryRow label="Ödenen servis hakedişi" value={formatMoney(paidPayoutTotal)} detail={`${paidPayouts.length} kayıt`} />
              <SummaryRow label="Bekleyen servis hakedişi" value={formatMoney(waitingPayoutTotal)} detail={`${waitingPayouts.length} kayıt`} />
              <SummaryRow label="Stok tuketim / fire" value={formatMoney(usageTotal)} detail={`${usages.length} kayit`} />
            </div>
          </section>
        )
      },
      {
        key: "category_distribution",
        title: "Genel toplam kategori dagilimi",
        render: () => (
          <section className="section-card">
            <h3 className="mb-4 text-xl font-black">Genel Toplam Kategori Dagilimi</h3>
            {categoryRows.length === 0 ? (
              <div className="empty-state">Bu aralikta kategori dagilimi yok.</div>
            ) : (
              <div className="space-y-3">
                {categoryRows.slice(0, 10).map((row) => (
                  <div key={row.categoryId} className="rounded-lg border border-stone-200 bg-white p-4">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <div className="font-black text-slate-950">{row.categoryName}</div>
                        <div className="text-sm text-slate-500">Gelir: {formatMoney(row.income)} / Gider: {formatMoney(row.expense)}</div>
                      </div>
                      <div className="font-black text-slate-950">{formatMoney(row.netTotal)}</div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        )
      }
    ]
  };
}

function modeLabel(mode: ReportMode) {
  if (mode === "daily") return "Gun Sonu Raporu";
  if (mode === "events") return "Organizasyon Bazli Degerlendirme";
  return "Genel Toplam";
}

function ModeButton({ active, onClick, label }: { active: boolean; onClick: () => void; label: string }) {
  return (
    <button
      type="button"
      className={active ? "rounded-xl bg-slate-950 px-4 py-2 text-sm font-bold text-white" : "rounded-xl px-4 py-2 text-sm font-bold text-slate-600 hover:bg-stone-100"}
      onClick={onClick}
    >
      {label}
    </button>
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

function SummaryRow({ label, value, detail }: { label: string; value: string; detail: string }) {
  return (
    <div className="rounded-lg border border-stone-200 bg-white p-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <div className="font-black text-slate-950">{label}</div>
          <div className="text-sm text-slate-500">{detail}</div>
        </div>
        <div className="font-black text-slate-950">{value}</div>
      </div>
    </div>
  );
}

type ExportRow = Record<string, string | number>;

function buildExportRows({
  mode,
  cashReports,
  eventRows,
  categoryRows,
  companyExpenses,
  contactCollections,
  contactPayments,
  payouts,
  usages,
  contactMap,
  overview
}: {
  mode: ReportMode;
  cashReports: DailyCashReport[];
  eventRows: EventProfitReportRow[];
  categoryRows: CategoryReportRow[];
  companyExpenses: FinancialTransaction[];
  contactCollections: FinancialTransaction[];
  contactPayments: FinancialTransaction[];
  payouts: ServicePayout[];
  usages: EventInventoryUsage[];
  contactMap: Map<number, string>;
  overview: FinanceOverviewReport | null;
}): ExportRow[] {
  if (mode === "daily") {
    const dayRows = cashReports.map((row) => ({
      bolum: "Gun Sonu Raporu",
      tarih: row.reportDate,
      durum: row.status === "CLOSED" ? "Kapali" : "Acildi",
      gelir: row.totalIncome,
      gider: row.totalExpense,
      reel_kasa: row.actualCash,
      fark: row.cashDifference
    }));
    const contactRows = [...contactCollections, ...contactPayments].map((row) => ({
      bolum: "Cari Tahsilat Odeme",
      tarih: row.transactionDate,
      tip: row.transactionType === "INCOME" ? "Tahsilat" : "Odeme",
      cari: contactMap.get(row.contactId ?? 0) || "Cari",
      kategori: row.categoryName || "",
      tutar: row.amount,
      aciklama: row.description || ""
    }));
    return [...dayRows, ...contactRows];
  }

  if (mode === "events") {
    return eventRows.map((row) => ({
      bolum: "Organizasyon Bazli Degerlendirme",
      etkinlik: row.eventTitle,
      tarih: row.eventDate,
      gelir: row.totalIncome,
      gider: row.totalExpense,
      net_kar: row.netProfit
    }));
  }

  const totalRows: ExportRow[] = [
    {
      bolum: "Genel Toplam",
      toplam_gelir: overview?.totalIncome ?? 0,
      toplam_gider: overview?.totalExpense ?? 0,
      net_toplam: overview?.netTotal ?? 0,
      kasa_farki: overview?.cashDifference ?? 0
    }
  ];

  const categoryExportRows = categoryRows.map((row) => ({
    bolum: "Genel Toplam Kategori Dagilimi",
    kategori: row.categoryName,
    gelir: row.income,
    gider: row.expense,
    net: row.netTotal
  }));

  const extraRows: ExportRow[] = [
    { bolum: "Sirket Giderleri", kayit_sayisi: companyExpenses.length, toplam: companyExpenses.reduce((sum, row) => sum + Number(row.amount || 0), 0) },
    { bolum: "Cari Tahsilatlar", kayit_sayisi: contactCollections.length, toplam: contactCollections.reduce((sum, row) => sum + Number(row.amount || 0), 0) },
    { bolum: "Cari Odemeler", kayit_sayisi: contactPayments.length, toplam: contactPayments.reduce((sum, row) => sum + Number(row.amount || 0), 0) },
    { bolum: "Odenen Servis Hakedisleri", kayit_sayisi: payouts.filter((row) => row.paymentStatus === "PAID").length, toplam: payouts.filter((row) => row.paymentStatus === "PAID").reduce((sum, row) => sum + Number(row.totalServiceAmount || 0), 0) },
    { bolum: "Bekleyen Servis Hakedisleri", kayit_sayisi: payouts.filter((row) => row.closingStatus === "FINALIZED" && row.paymentStatus === "UNPAID").length, toplam: payouts.filter((row) => row.closingStatus === "FINALIZED" && row.paymentStatus === "UNPAID").reduce((sum, row) => sum + Number(row.totalServiceAmount || 0), 0) },
    { bolum: "Stok Tuketim Fire", kayit_sayisi: usages.length, toplam: usages.reduce((sum, row) => sum + Number(row.totalConsumptionCost || 0) + Number(row.totalWasteCost || 0), 0) }
  ];

  return [...totalRows, ...extraRows, ...categoryExportRows];
}

function toCsv(rows: ExportRow[]) {
  if (rows.length === 0) {
    return "veri_yok\n";
  }
  const headers = Array.from(rows.reduce((set, row) => {
    Object.keys(row).forEach((key) => set.add(key));
    return set;
  }, new Set<string>()));
  const lines = [
    headers.join(","),
    ...rows.map((row) =>
      headers
        .map((header) => escapeCsvValue(row[header] ?? ""))
        .join(",")
    )
  ];
  return "\uFEFF" + lines.join("\n");
}

function escapeCsvValue(value: string | number) {
  const text = String(value);
  if (text.includes(",") || text.includes("\"") || text.includes("\n")) {
    return `"${text.replace(/"/g, "\"\"")}"`;
  }
  return text;
}
