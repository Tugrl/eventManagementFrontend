import { useEffect, useMemo, useState, type FormEvent, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { eventApi } from "../api/eventApi";
import { financeApi } from "../api/financeApi";
import { reservationApi } from "../api/reservationApi";
import { Modal } from "../components/ui/Modal";
import type { ApiResponse } from "../types/api";
import { resolveApiError } from "../types/api";
import type { EventItem } from "../types/event";
import type { DailyCashCloseRequest, DailyCashReport, DailyCashSummary, FinancialCategory, FinancialTransaction } from "../types/finance";
import type { ReservationItem } from "../types/reservation";
import { formatMoney, pillClass, statusLabel } from "../utils";

const today = () => new Date().toISOString().slice(0, 10);

const initialCloseForm: DailyCashCloseRequest = {
  reportDate: today(),
  openingCash: 0,
  managementCashIn: 0,
  actualCash: 0,
  managementCashOut: 0,
  notes: "",
};

type DailyTab = "events" | "reservations" | "movements" | "closing";

export function DailyCashPage() {
  const [date, setDate] = useState(today());

  const [summary, setSummary] = useState<DailyCashSummary | null>(null);
  const [cashReport, setCashReport] = useState<DailyCashReport | null>(null);
  const [transactions, setTransactions] = useState<FinancialTransaction[]>([]);
  const [categories, setCategories] = useState<FinancialCategory[]>([]);
  const [events, setEvents] = useState<EventItem[]>([]);
  const [reservations, setReservations] = useState<ReservationItem[]>([]);

  const [closeForm, setCloseForm] = useState<DailyCashCloseRequest>(initialCloseForm);
  const [activeTab, setActiveTab] = useState<DailyTab>("events");
  const [closingModalOpen, setClosingModalOpen] = useState(false);

  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const categoryMap = useMemo(
    () => new Map(categories.map((category) => [category.id, category])),
    [categories]
  );

  const todayEvents = useMemo(
    () =>
      events
        .filter((event) => event.eventDate === date)
        .sort((a, b) =>
          `${a.startTime || "99:99"}${a.title}`.localeCompare(`${b.startTime || "99:99"}${b.title}`)
        ),
    [date, events]
  );

  const todayReservations = useMemo(
    () =>
      reservations
        .filter((item) => item.eventDate === date)
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    [date, reservations]
  );

  const activeReservations = useMemo(
    () => todayReservations.filter((item) => item.reservationStatus === "ACTIVE"),
    [todayReservations]
  );

  const pendingDeposits = useMemo(
    () => activeReservations.filter((item) => item.depositStatus !== "PAID"),
    [activeReservations]
  );

  const completedReservations = useMemo(
    () => todayReservations.filter((item) => item.reservationStatus === "COMPLETED"),
    [todayReservations]
  );

  const expectedGuestCount = useMemo(
    () => todayEvents.reduce((sum, event) => sum + Number(event.expectedGuestCount || 0), 0),
    [todayEvents]
  );

  const reservedGuestCount = useMemo(
    () => activeReservations.reduce((sum, item) => sum + Number(item.guestCount || 0), 0),
    [activeReservations]
  );

  const depositCollectedAmount = useMemo(
    () => activeReservations.reduce((sum, item) => sum + Number(item.paidAmount || 0), 0),
    [activeReservations]
  );

  const depositRemainingAmount = useMemo(
    () => activeReservations.reduce((sum, item) => sum + Number(item.remainingAmount || 0), 0),
    [activeReservations]
  );

  const reservationDepositTransactions = useMemo(
    () => transactions.filter((row) => row.operationSource === "RESERVATION_PAYMENT"),
    [transactions]
  );

  const companyExpenses = useMemo(
    () =>
      transactions.filter(
        (row) => row.transactionType === "EXPENSE" && categoryMap.get(row.categoryId)?.operationGroup === "GENERAL_EXPENSE"
      ),
    [categoryMap, transactions]
  );

  const staffExpenses = useMemo(
    () =>
      transactions.filter((row) => {
        const group = categoryMap.get(row.categoryId)?.operationGroup;
        return row.transactionType === "EXPENSE" && (group === "FIXED_STAFF" || group === "EXTRA_STAFF" || row.operationSource === "STAFF_PAYOUT");
      }),
    [categoryMap, transactions]
  );

  const inventoryExpenses = useMemo(
    () =>
      transactions.filter((row) => {
        const group = categoryMap.get(row.categoryId)?.operationGroup;
        return (
          row.transactionType === "EXPENSE" &&
          (row.operationSource === "INVENTORY_USAGE" ||
            row.operationSource === "INVENTORY_WASTE" ||
            group === "INVENTORY_CONSUMPTION" ||
            group === "INVENTORY_WASTE")
        );
      }),
    [categoryMap, transactions]
  );

  const recentMovements = useMemo(
    () => [...transactions].sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 12),
    [transactions]
  );

  const cashNet = Number(summary?.cashIncome || 0) - Number(summary?.cashExpense || 0);
  const totalIncome = Number(summary?.totalIncome || 0);
  const totalExpense = Number(summary?.totalExpense || 0);
  const netResult = totalIncome - totalExpense;
  const expected = expectedCash(summary, closeForm);

  const openWorkItems = useMemo(() => {
    const items: Array<{ title: string; description: string; to?: string; tone: "warning" | "success" | "default" }> = [];

    if (todayEvents.length === 0) {
      items.push({
        title: "Bugün etkinlik yok",
        description: "Etkinlik takviminden yeni etkinlik oluşturabilir veya farklı tarih seçebilirsiniz.",
        to: "/events",
        tone: "default",
      });
    }

    if (pendingDeposits.length > 0) {
      items.push({
        title: `${pendingDeposits.length} kapora bekliyor`,
        description: `${formatMoney(depositRemainingAmount)} tutarında bekleyen rezervasyon ödemesi var.`,
        to: "/reservations",
        tone: "warning",
      });
    }

    if (!summary?.closed) {
      items.push({
        title: "Gün açık",
        description: "Gün sonunda reel kasa tutarını girerek günü kapatın.",
        tone: "warning",
      });
    }

    if (summary?.closed) {
      items.push({
        title: "Gün kapandı",
        description: "Kasa raporu oluşturuldu. Raporlar ekranından gün sonu çıktısını alabilirsiniz.",
        to: "/reports",
        tone: "success",
      });
    }

    return items;
  }, [depositRemainingAmount, pendingDeposits.length, summary?.closed, todayEvents.length]);

  const load = async (targetDate = date) => {
    const [summaryRes, transactionRes, cashReportRes, categoryRes, eventRes, reservationRes] = await Promise.all([
      financeApi.dailySummary(targetDate),
      financeApi.transactions(targetDate, targetDate),
      financeApi.cashReports(targetDate, targetDate),
      financeApi.categories(),
      eventApi.list(),
      reservationApi.listAll(),
    ]);

    const summaryData = (summaryRes.data as ApiResponse<DailyCashSummary>).data;
    const transactionRows = (transactionRes.data as ApiResponse<FinancialTransaction[]>).data ?? [];
    const cashReportRows = (cashReportRes.data as ApiResponse<DailyCashReport[]>).data ?? [];
    const categoryRows = (categoryRes.data as ApiResponse<FinancialCategory[]>).data ?? [];
    const eventRows = (eventRes.data as ApiResponse<EventItem[]>).data ?? [];
    const reservationRows = (reservationRes.data as ApiResponse<ReservationItem[]>).data ?? [];

    setSummary(summaryData);
    setTransactions(transactionRows);
    setCashReport(cashReportRows[0] ?? null);
    setCategories(categoryRows);
    setEvents(eventRows);
    setReservations(reservationRows);

    setCloseForm((prev) => ({
      ...prev,
      reportDate: targetDate,
      openingCash: cashReportRows[0]?.openingCash ?? prev.openingCash ?? 0,
      managementCashIn: cashReportRows[0]?.managementCashIn ?? prev.managementCashIn ?? 0,
      actualCash: cashReportRows[0]?.actualCash ?? prev.actualCash ?? 0,
      managementCashOut: cashReportRows[0]?.managementCashOut ?? prev.managementCashOut ?? 0,
      notes: cashReportRows[0]?.notes ?? prev.notes ?? "",
    }));
  };

  useEffect(() => {
    setError("");
    load(date).catch((err) => setError(resolveApiError(err)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [date]);

  const closeDay = async (e: FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError("");

    try {
      await financeApi.closeDailyCash({
        ...closeForm,
        reportDate: date,
        openingCash: Number(closeForm.openingCash || 0),
        managementCashIn: Number(closeForm.managementCashIn || 0),
        actualCash: Number(closeForm.actualCash || 0),
        managementCashOut: Number(closeForm.managementCashOut || 0),
        notes: closeForm.notes || null,
      });

      setClosingModalOpen(false);
      await load(date);
    } catch (err) {
      setError(resolveApiError(err));
    } finally {
      setLoading(false);
    }
  };

  const reopenDay = async () => {
    if (!cashReport) return;
    if (!window.confirm(`${cashReport.reportDate} tarihli gün tekrar açılsın mı?`)) return;

    setLoading(true);
    setError("");

    try {
      await financeApi.reopenDailyCash(cashReport.id);
      await load(date);
    } catch (err) {
      setError(resolveApiError(err));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-5">
      <section className="rounded-[2rem] bg-white p-6 shadow-sm">
        <div className="flex flex-col gap-5 xl:flex-row xl:items-start xl:justify-between">
          <div>
            <p className="text-xs font-black uppercase tracking-[0.3em] text-orange-500">Günlük Operasyon</p>
            <h1 className="mt-2 text-3xl font-black text-slate-950">Bugün</h1>
            <p className="mt-1 max-w-3xl text-sm font-semibold text-slate-500">
              Bugünkü etkinlikleri, rezervasyonları, kasa hareketlerini ve gün sonu kapanışını tek ekrandan takip edin.
            </p>
          </div>

          <div className="grid w-full gap-3 sm:grid-cols-[1fr_auto] xl:w-[420px]">
            <Field label="Tarih">
              <input className="input" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
            </Field>
            <button
              type="button"
              onClick={() => setClosingModalOpen(true)}
              className="self-end rounded-2xl bg-emerald-700 px-5 py-3 text-sm font-black text-white transition hover:bg-emerald-800"
            >
              Gün Sonu Kapat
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
        <Metric title="Günlük Ciro" value={formatMoney(totalIncome)} hint="Tahsil edilen gelir" />
        <Metric title="Günlük Harcama" value={formatMoney(totalExpense)} hint="Ödenmiş gider" />
        <Metric title="Net Sonuç" value={formatMoney(netResult)} tone={netResult < 0 ? "bad" : "good"} hint="Gelir - gider" />
        <Metric title="Nakit Kasa" value={formatMoney(cashNet)} hint="Nakit giriş - nakit çıkış" />
        <Metric title="Kapanış" value={summary?.closed ? "Kapandı" : "Açık"} tone={summary?.closed ? "good" : "warn"} hint={cashReport ? "Kasa raporu var" : "Kasa raporu yok"} />
      </section>

      <section className="grid gap-4 xl:grid-cols-[1.4fr_1fr]">
        <div className="rounded-[2rem] bg-white p-6 shadow-sm">
          <SectionTitle title="Bugünkü Durum" description="Müşteri tarafında hızlı anlaşılması gereken operasyon özeti." />
          <div className="mt-5 grid gap-3 md:grid-cols-2 xl:grid-cols-4">
            <InfoCard title="Etkinlik" value={todayEvents.length} hint={`${expectedGuestCount} beklenen misafir`} />
            <InfoCard title="Rezervasyon" value={activeReservations.length} hint={`${reservedGuestCount} kişi`} />
            <InfoCard title="Kapora Bekleyen" value={pendingDeposits.length} hint={formatMoney(depositRemainingAmount)} />
            <InfoCard title="Alınan Kapora" value={formatMoney(depositCollectedAmount)} hint="Aktif rezervasyonlardan" />
          </div>
        </div>

        <div className="rounded-[2rem] bg-white p-6 shadow-sm">
          <SectionTitle title="Hızlı İşlemler" description="Yeni kayıtlar belge ve operasyon ekranlarından açılır." />
          <div className="mt-5 grid gap-3 sm:grid-cols-2">
            <QuickAction label="Rezervasyon Al" to="/reservations" />
            <QuickAction label="Etkinlik Aç" to="/events" />
            <QuickAction label="Alacak / Borç " to="/finance" />
            <QuickAction label="Cari Hesaplar" to="/contacts" />
          </div>
        </div>
      </section>

      <section className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        <SmallInfo title="Kapora Hareketi" value={formatMoney(sumAmount(reservationDepositTransactions))} hint={`${reservationDepositTransactions.length} tahsilat`} />
        <SmallInfo title="Genel Gider" value={formatMoney(sumAmount(companyExpenses))} hint={`${companyExpenses.length} ödeme`} />
        <SmallInfo title="Personel Gideri" value={formatMoney(sumAmount(staffExpenses))} hint={`${staffExpenses.length} ödeme`} />
        <SmallInfo title="Stok Gideri" value={formatMoney(sumAmount(inventoryExpenses))} hint={`${inventoryExpenses.length} ödeme`} />
      </section>

      {openWorkItems.length > 0 && (
        <section className="rounded-[2rem] bg-white p-6 shadow-sm">
          <SectionTitle title="Açık İşler" description="Bugün dikkat edilmesi gereken kısa görev listesi." />
          <div className="mt-5 grid gap-3 lg:grid-cols-3">
            {openWorkItems.map((item) => (
              <OpenWorkCard key={item.title} item={item} onCloseDay={() => setClosingModalOpen(true)} />
            ))}
          </div>
        </section>
      )}

      <section className="rounded-[2rem] bg-white p-6 shadow-sm">
        <div className="mb-5 flex flex-col gap-4 xl:flex-row xl:items-center xl:justify-between">
          <SectionTitle title="Bugünkü İşler" description="Detaya boğmadan günlük operasyonu kontrol edin." />

          <div className="flex flex-wrap gap-2">
            <TabButton active={activeTab === "events"} onClick={() => setActiveTab("events")}>Etkinlikler</TabButton>
            <TabButton active={activeTab === "reservations"} onClick={() => setActiveTab("reservations")}>Rezervasyonlar</TabButton>
            <TabButton active={activeTab === "movements"} onClick={() => setActiveTab("movements")}>Kasa/Banka Hareketleri</TabButton>
            <TabButton active={activeTab === "closing"} onClick={() => setActiveTab("closing")}>Kapanış</TabButton>
          </div>
        </div>

        {activeTab === "events" && (
          <div className="space-y-3">
            {todayEvents.length === 0 ? (
              <EmptyState text="Bu tarih için etkinlik bulunmuyor." />
            ) : (
              todayEvents.map((event) => {
                const eventReservations = activeReservations.filter((item) => item.eventId === event.id);
                const eventPendingDeposits = eventReservations.filter((item) => item.depositStatus !== "PAID");
                const eventGuestCount = eventReservations.reduce((sum, item) => sum + Number(item.guestCount || 0), 0);

                return (
                  <div key={event.id} className="rounded-3xl border border-stone-200 p-4">
                    <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="text-lg font-black text-slate-950">{event.title}</h3>
                          <span className={pillClass(event.status)}>{statusLabel(event.status)}</span>
                        </div>
                        <p className="mt-1 text-sm font-semibold text-slate-500">
                          {formatTime(event.startTime)}{event.endTime ? ` - ${formatTime(event.endTime)}` : ""}
                          {event.venueName ? ` · ${event.venueName}` : ""}
                        </p>
                      </div>

                      <div className="grid grid-cols-3 gap-2 text-center">
                        <MiniValue label="Rezervasyon" value={eventReservations.length} />
                        <MiniValue label="Kapora Bekleyen" value={eventPendingDeposits.length} />
                        <MiniValue label="Kişi" value={`${eventGuestCount}/${event.expectedGuestCount || 0}`} />
                      </div>

                      <div className="flex flex-wrap gap-2">
                        <Link to={`/events/${event.id}`} className="rounded-2xl bg-slate-950 px-4 py-2 text-center text-sm font-black text-white">Detay</Link>
                        <Link to={`/events/${event.id}/closing-report`} className="rounded-2xl border border-stone-200 px-4 py-2 text-center text-sm font-black text-slate-700 hover:bg-stone-50">Kapanış</Link>
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        )}

        {activeTab === "reservations" && (
          <div className="space-y-3">
            {todayReservations.length === 0 ? (
              <EmptyState text="Bu tarih için rezervasyon bulunmuyor." />
            ) : (
              todayReservations.slice(0, 12).map((item) => (
                <div key={item.id} className="flex flex-col gap-3 rounded-3xl border border-stone-200 p-4 xl:flex-row xl:items-center xl:justify-between">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="font-black text-slate-950">{item.customerName}</h3>
                      <span className={pillClass(item.reservationStatus)}>{statusLabel(item.reservationStatus)}</span>
                    </div>
                    <p className="mt-1 text-sm font-semibold text-slate-500">{item.eventTitle}</p>
                  </div>

                  <div className="grid grid-cols-4 gap-2 text-center">
                    <MiniValue label="Kişi" value={item.guestCount} />
                    <MiniValue label="Masa" value={item.tableNumber || "-"} />
                    <MiniValue label="Ödenen" value={formatMoney(item.paidAmount)} />
                    <MiniValue label="Kalan" value={formatMoney(item.remainingAmount)} />
                  </div>

                  <span className={pillClass(item.depositStatus)}>{statusLabel(item.depositStatus)}</span>
                </div>
              ))
            )}

            <div className="pt-2">
              <Link to="/reservations" className="inline-flex rounded-2xl border border-stone-200 px-4 py-2 text-sm font-black text-slate-700 hover:bg-stone-50">
                Tüm rezervasyonları aç
              </Link>
            </div>
          </div>
        )}

        {activeTab === "movements" && (
          <div>
            {recentMovements.length === 0 ? (
              <EmptyState text="Bugün için kasa/banka hareketi yok." />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[760px] text-sm">
                  <thead>
                    <tr className="border-b border-stone-200 text-left text-xs uppercase tracking-[0.16em] text-slate-400">
                      <th className="py-3 pr-4 font-black">Tip</th>
                      <th className="pr-4 font-black">Açıklama</th>
                      <th className="pr-4 font-black">Kaynak</th>
                      <th className="pr-4 font-black">Yöntem</th>
                      <th className="pr-4 font-black">Hesap</th>
                      <th className="pr-4 text-right font-black">Tutar</th>
                    </tr>
                  </thead>
                  <tbody>
                    {recentMovements.map((row) => (
                      <tr key={row.id} className="border-b border-stone-100">
                        <td className="py-3 pr-4">
                          <span className={row.transactionType === "INCOME" ? "pill-success" : "pill-danger"}>
                            {row.transactionType === "INCOME" ? "Giriş" : "Çıkış"}
                          </span>
                        </td>
                        <td className="pr-4 font-bold text-slate-700">{row.description || row.categoryName || "Finans hareketi"}</td>
                        <td className="pr-4 text-slate-500">{operationSourceLabel(row.operationSource)}</td>
                        <td className="pr-4 text-slate-500">{row.paymentMethodName || "-"}</td>
                        <td className="pr-4 text-slate-500">{row.accountName || "-"}</td>
                        <td className="pr-4 text-right font-black text-slate-950">{formatMoney(row.amount)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            <div className="mt-4 flex flex-wrap gap-2">
              <Link to="/finance" className="rounded-2xl bg-slate-950 px-4 py-2 text-sm font-black text-white">Kasa & Banka Ekranını Aç</Link>
              <Link to="/contacts" className="rounded-2xl border border-stone-200 px-4 py-2 text-sm font-black text-slate-700 hover:bg-stone-50">Cari Hesaplara Git</Link>
            </div>
          </div>
        )}

        {activeTab === "closing" && (
          <div className="grid gap-4 lg:grid-cols-2">
            <div className="rounded-3xl border border-stone-200 p-5">
              <h3 className="font-black text-slate-950">Kapanış Durumu</h3>
              <p className="mt-1 text-sm font-semibold text-slate-500">Gün sonu kapatıldığında kasa farkı ve teslim bilgileri kaydedilir.</p>

              <div className="mt-4 grid gap-3 sm:grid-cols-2">
                <MiniValue label="Durum" value={summary?.closed ? "Kapalı" : "Açık"} />
                <MiniValue label="Kasa Raporu" value={cashReport ? "Oluştu" : "Yok"} />
                <MiniValue label="Beklenen Kasa" value={formatMoney(expectedCash(summary, closeForm))} />
                <MiniValue label="Kasa Farkı" value={cashReport ? formatMoney(cashReport.cashDifference) : "-"} />
              </div>
            </div>

            <div className="rounded-3xl border border-stone-200 p-5">
              <h3 className="font-black text-slate-950">Gün Sonu İşlemi</h3>
              <p className="mt-1 text-sm font-semibold text-slate-500">Günü kapatmadan önce kasa/banka hareketlerini ve rezervasyonları kontrol edin.</p>

              <div className="mt-4 flex flex-wrap gap-2">
                {summary?.closed ? (
                  <button type="button" onClick={reopenDay} disabled={loading} className="rounded-2xl border border-stone-200 px-4 py-2 text-sm font-black text-slate-700 hover:bg-stone-50 disabled:opacity-50">
                    {loading ? "Açılıyor..." : "Günü Tekrar Aç"}
                  </button>
                ) : (
                  <button type="button" onClick={() => setClosingModalOpen(true)} className="rounded-2xl bg-emerald-700 px-4 py-2 text-sm font-black text-white hover:bg-emerald-800">
                    Gün Sonu Kapat
                  </button>
                )}
                <Link to="/reports" className="rounded-2xl border border-stone-200 px-4 py-2 text-sm font-black text-slate-700 hover:bg-stone-50">Gün Sonu Raporu</Link>
              </div>
            </div>
          </div>
        )}
      </section>

      <Modal
        open={closingModalOpen}
        title="Gün Sonu Kapat"
        description="Reel kasa ve teslim bilgilerini girerek günü kapatın. Gelir/gider kayıtları belge ve ödeme akışlarından oluşur."
        onClose={() => setClosingModalOpen(false)}
      >
        {summary?.closed ? (
          <div className="rounded-3xl border border-emerald-200 bg-emerald-50 p-5">
            <h3 className="font-black text-emerald-900">Bu gün kapatılmış durumda.</h3>
            <p className="mt-1 text-sm font-semibold text-emerald-700">Gerekirse günü tekrar açarak düzeltme yapabilirsiniz.</p>

            <button type="button" onClick={reopenDay} disabled={loading} className="mt-4 rounded-2xl bg-emerald-700 px-4 py-2 text-sm font-black text-white disabled:opacity-50">
              {loading ? "Açılıyor..." : "Günü Tekrar Aç"}
            </button>
          </div>
        ) : (
          <form onSubmit={closeDay} className="grid gap-4 md:grid-cols-2">
            <Field label="Kasa Açılışı">
              <input className="input" type="number" step="0.01" value={closeForm.openingCash} onChange={(e) => setCloseForm({ ...closeForm, openingCash: Number(e.target.value) })} />
            </Field>

            <Field label="Yönetimden Gelen">
              <input className="input" type="number" step="0.01" value={closeForm.managementCashIn} onChange={(e) => setCloseForm({ ...closeForm, managementCashIn: Number(e.target.value) })} />
            </Field>

            <Field label="Yönetime Teslim">
              <input className="input" type="number" step="0.01" value={closeForm.managementCashOut} onChange={(e) => setCloseForm({ ...closeForm, managementCashOut: Number(e.target.value) })} />
            </Field>

            <Field label="Reel Kasa">
              <input className="input" type="number" step="0.01" value={closeForm.actualCash} onChange={(e) => setCloseForm({ ...closeForm, actualCash: Number(e.target.value) })} required />
            </Field>

            <div className="rounded-3xl border border-stone-200 bg-stone-50 p-4 md:col-span-2">
              <div className="text-xs font-black uppercase tracking-[0.18em] text-slate-400">Beklenen Kasa</div>
              <div className="mt-1 text-2xl font-black text-slate-950">{formatMoney(expected)}</div>
              <div className="mt-1 text-sm font-semibold text-slate-500">Reel kasa ile beklenen kasa arasındaki fark kapanış raporuna yansır.</div>
            </div>

            <div className="md:col-span-2">
              <Field label="Kapanış Notu">
                <textarea className="input min-h-28" value={closeForm.notes || ""} onChange={(e) => setCloseForm({ ...closeForm, notes: e.target.value })} />
              </Field>
            </div>

            <div className="md:col-span-2">
              <button disabled={loading} className="w-full rounded-2xl bg-emerald-700 py-3 text-sm font-black text-white disabled:opacity-50">
                {loading ? "Kapatılıyor..." : "Günü Kapat"}
              </button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}

function expectedCash(summary: DailyCashSummary | null, form: DailyCashCloseRequest) {
  if (!summary) return 0;

  return (
    Number(form.openingCash || 0) +
    Number(form.managementCashIn || 0) +
    Number(summary.cashIncome || 0) -
    Number(summary.cashExpense || 0) -
    Number(form.managementCashOut || 0)
  );
}

function sumAmount(rows: FinancialTransaction[]) {
  return rows.reduce((sum, row) => sum + Number(row.amount || 0), 0);
}

function operationSourceLabel(source: string) {
  switch (source) {
    case "FINANCE_DOCUMENT_SETTLEMENT":
      return "Belge tahsilat/ödeme";
    case "RESERVATION_PAYMENT":
      return "Rezervasyon kaporası";
    case "EVENT_REVENUE":
      return "Etkinlik geliri";
    case "COMPANY_EXPENSE":
      return "Genel gider";
    case "EVENT_CLOSING_COST":
      return "Etkinlik kapanış gideri";
    case "STAFF_PAYOUT":
      return "Personel hakedişi";
    case "INVENTORY_USAGE":
      return "Stok tüketimi";
    case "INVENTORY_WASTE":
      return "Fire";
    case "CONTACT_COLLECTION":
      return "Cari tahsilat";
    case "CONTACT_PAYMENT":
      return "Cari ödeme";
    case "MANUAL":
      return "Manuel hareket";
    default:
      return "Finans hareketi";
  }
}

function formatTime(value?: string | null) {
  if (!value) return "";
  return value.length >= 5 ? value.slice(0, 5) : value;
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="block">
      <span className="field-label">{label}</span>
      {children}
    </label>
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

function Metric({
  title,
  value,
  hint,
  tone = "default",
}: {
  title: string;
  value: ReactNode;
  hint?: string;
  tone?: "default" | "good" | "bad" | "warn";
}) {
  const toneClass =
    tone === "good"
      ? "text-emerald-700"
      : tone === "bad"
        ? "text-rose-700"
        : tone === "warn"
          ? "text-orange-600"
          : "text-slate-950";

  return (
    <div className="rounded-[2rem] bg-white p-5 shadow-sm">
      <div className="text-xs font-black uppercase tracking-[0.18em] text-slate-400">{title}</div>
      <div className={`mt-2 text-2xl font-black ${toneClass}`}>{value}</div>
      {hint && <div className="mt-1 text-sm font-semibold text-slate-500">{hint}</div>}
    </div>
  );
}

function InfoCard({ title, value, hint }: { title: string; value: ReactNode; hint: string }) {
  return (
    <div className="rounded-3xl border border-stone-200 bg-white p-4">
      <div className="text-sm font-black text-slate-700">{title}</div>
      <div className="mt-2 text-2xl font-black text-slate-950">{value}</div>
      <div className="mt-1 text-sm font-semibold text-slate-500">{hint}</div>
    </div>
  );
}

function SmallInfo({ title, value, hint }: { title: string; value: ReactNode; hint: string }) {
  return (
    <div className="rounded-[2rem] bg-white p-5 shadow-sm">
      <div className="text-xs font-black uppercase tracking-[0.18em] text-slate-400">{title}</div>
      <div className="mt-2 text-xl font-black text-slate-950">{value}</div>
      <div className="mt-1 text-sm font-semibold text-slate-500">{hint}</div>
    </div>
  );
}

function MiniValue({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="rounded-2xl bg-stone-50 px-3 py-3">
      <div className="text-xs font-bold uppercase tracking-[0.16em] text-slate-400">{label}</div>
      <div className="mt-1 text-sm font-black text-slate-950">{value}</div>
    </div>
  );
}

function QuickAction({ label, to }: { label: string; to: string }) {
  return (
    <Link
      to={to}
      className="rounded-2xl border border-stone-200 bg-white px-4 py-3 text-center text-sm font-black text-slate-800 transition hover:-translate-y-0.5 hover:shadow-md"
    >
      {label}
    </Link>
  );
}

function OpenWorkCard({
  item,
  onCloseDay,
}: {
  item: { title: string; description: string; to?: string; tone: "warning" | "success" | "default" };
  onCloseDay: () => void;
}) {
  const cardClass =
    item.tone === "success"
      ? "border-emerald-200 bg-emerald-50"
      : item.tone === "warning"
        ? "border-amber-200 bg-amber-50"
        : "border-stone-200 bg-stone-50";

  const content = (
    <div className={`rounded-3xl border p-4 ${cardClass}`}>
      <h3 className="font-black text-slate-950">{item.title}</h3>
      <p className="mt-1 text-sm font-semibold text-slate-600">{item.description}</p>
    </div>
  );

  if (item.to) {
    return <Link to={item.to}>{content}</Link>;
  }

  return (
    <button type="button" onClick={onCloseDay} className="text-left">
      {content}
    </button>
  );
}

function TabButton({ active, onClick, children }: { active: boolean; onClick: () => void; children: ReactNode }) {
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

function EmptyState({ text }: { text: string }) {
  return (
    <div className="rounded-3xl border border-dashed border-stone-300 bg-stone-50 p-8 text-center text-sm font-bold text-slate-500">
      {text}
    </div>
  );
}
