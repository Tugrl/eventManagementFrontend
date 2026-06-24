import { useEffect, useMemo, useState, type FormEvent, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { financeApi } from "../api/financeApi";
import { contactApi } from "../api/contactApi";
import { eventApi } from "../api/eventApi";
import { reservationApi } from "../api/reservationApi";
import type { ApiResponse } from "../types/api";
import { resolveApiError } from "../types/api";
import type { EventItem } from "../types/event";
import type { Contact } from "../types/contact";
import type { ReservationItem } from "../types/reservation";
import type {
  DailyCashCloseRequest,
  DailyCashReport,
  DailyCashSummary,
  FinancialAccount,
  FinancialCategory,
  FinancialTransaction,
  FinancialTransactionRequest,
  FinancialTransactionType,
  PaymentMethod,
  RevenueChannel,
} from "../types/finance";
import { formatMoney, pillClass, statusLabel } from "../utils";
import { Modal } from "../components/ui/Modal";

const today = () => new Date().toISOString().slice(0, 10);

const initialTransactionForm: FinancialTransactionRequest = {
  transactionType: "INCOME",
  transactionDate: today(),
  amount: 0,
  categoryId: 0,
  accountId: null,
  paymentMethodId: null,
  revenueChannelId: null,
  eventId: null,
  contactId: null,
  guestCount: null,
  description: "",
};

const initialCloseForm: DailyCashCloseRequest = {
  reportDate: today(),
  openingCash: 0,
  managementCashIn: 0,
  actualCash: 0,
  managementCashOut: 0,
  notes: "",
};

type DailyTab = "events" | "reservations" | "transactions" | "closing";

export function DailyCashPage() {
  const [date, setDate] = useState(today());

  const [summary, setSummary] = useState<DailyCashSummary | null>(null);
  const [cashReport, setCashReport] = useState<DailyCashReport | null>(null);
  const [transactions, setTransactions] = useState<FinancialTransaction[]>([]);
  const [accounts, setAccounts] = useState<FinancialAccount[]>([]);
  const [paymentMethods, setPaymentMethods] = useState<PaymentMethod[]>([]);
  const [categories, setCategories] = useState<FinancialCategory[]>([]);
  const [channels, setChannels] = useState<RevenueChannel[]>([]);
  const [events, setEvents] = useState<EventItem[]>([]);
  const [contacts, setContacts] = useState<Contact[]>([]);
  const [reservations, setReservations] = useState<ReservationItem[]>([]);

  const [form, setForm] = useState<FinancialTransactionRequest>(initialTransactionForm);
  const [closeForm, setCloseForm] = useState<DailyCashCloseRequest>(initialCloseForm);

  const [activeTab, setActiveTab] = useState<DailyTab>("events");
  const [transactionModalOpen, setTransactionModalOpen] = useState(false);
  const [closingModalOpen, setClosingModalOpen] = useState(false);

  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const selectedType = form.transactionType;

  const categoryMap = useMemo(
    () => new Map(categories.map((category) => [category.id, category])),
    [categories]
  );

  const filteredCategories = useMemo(
    () => categories.filter((category) => String(category.categoryType) === selectedType),
    [categories, selectedType]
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

  const todayActiveReservations = useMemo(
    () => todayReservations.filter((item) => item.reservationStatus === "ACTIVE"),
    [todayReservations]
  );

  const todayPendingReservations = useMemo(
    () => todayActiveReservations.filter((item) => item.depositStatus !== "PAID"),
    [todayActiveReservations]
  );

  const reservationDeposits = useMemo(
    () => transactions.filter((row) => row.operationSource === "RESERVATION_PAYMENT"),
    [transactions]
  );

  const companyExpenses = useMemo(
    () =>
      transactions.filter(
        (row) => categoryMap.get(row.categoryId)?.operationGroup === "GENERAL_EXPENSE"
      ),
    [categoryMap, transactions]
  );

  const staffExpenses = useMemo(
    () =>
      transactions.filter((row) => {
        const group = categoryMap.get(row.categoryId)?.operationGroup;
        return group === "FIXED_STAFF" || group === "EXTRA_STAFF";
      }),
    [categoryMap, transactions]
  );

  const inventoryExpenses = useMemo(
    () =>
      transactions.filter((row) => {
        const group = categoryMap.get(row.categoryId)?.operationGroup;
        return (
          row.operationSource === "INVENTORY_USAGE" ||
          row.operationSource === "INVENTORY_WASTE" ||
          group === "INVENTORY_CONSUMPTION" ||
          group === "INVENTORY_WASTE"
        );
      }),
    [categoryMap, transactions]
  );

  const criticalFinanceBlocks = useMemo(
    () => [
      {
        title: "Alınan Kapora",
        amount: reservationDeposits.reduce((sum, row) => sum + Number(row.amount || 0), 0),
        hint: `${reservationDeposits.length} hareket`,
      },
      {
        title: "Genel Gider",
        amount: companyExpenses.reduce((sum, row) => sum + Number(row.amount || 0), 0),
        hint: `${companyExpenses.length} hareket`,
      },
      {
        title: "Personel Gideri",
        amount: staffExpenses.reduce((sum, row) => sum + Number(row.amount || 0), 0),
        hint: `${staffExpenses.length} hareket`,
      },
      {
        title: "Stok Gideri",
        amount: inventoryExpenses.reduce((sum, row) => sum + Number(row.amount || 0), 0),
        hint: `${inventoryExpenses.length} hareket`,
      },
    ],
    [reservationDeposits, companyExpenses, staffExpenses, inventoryExpenses]
  );

  const load = async (targetDate = date) => {
    const [
      summaryRes,
      transactionRes,
      cashReportRes,
      accountRes,
      paymentRes,
      categoryRes,
      channelRes,
      eventRes,
      contactRes,
      reservationRes,
    ] = await Promise.all([
      financeApi.dailySummary(targetDate),
      financeApi.transactions(targetDate, targetDate),
      financeApi.cashReports(targetDate, targetDate),
      financeApi.accounts(),
      financeApi.paymentMethods(),
      financeApi.categories(),
      financeApi.revenueChannels(),
      eventApi.list(),
      contactApi.list(),
      reservationApi.listAll(),
    ]);

    const summaryData = (summaryRes.data as ApiResponse<DailyCashSummary>).data;
    const transactionRows = (transactionRes.data as ApiResponse<FinancialTransaction[]>).data;
    const cashReportRows = (cashReportRes.data as ApiResponse<DailyCashReport[]>).data;
    const accountRows = (accountRes.data as ApiResponse<FinancialAccount[]>).data;
    const paymentRows = (paymentRes.data as ApiResponse<PaymentMethod[]>).data;
    const categoryRows = (categoryRes.data as ApiResponse<FinancialCategory[]>).data;
    const channelRows = (channelRes.data as ApiResponse<RevenueChannel[]>).data;
    const eventRows = (eventRes.data as ApiResponse<EventItem[]>).data;
    const contactRows = (contactRes.data as ApiResponse<Contact[]>).data;
    const reservationRows = (reservationRes.data as ApiResponse<ReservationItem[]>).data;

    setSummary(summaryData);
    setCashReport(cashReportRows[0] ?? null);
    setTransactions(transactionRows);
    setAccounts(accountRows);
    setPaymentMethods(paymentRows);
    setCategories(categoryRows);
    setChannels(channelRows);
    setEvents(eventRows);
    setContacts(contactRows);
    setReservations(reservationRows);

    const firstCategory = categoryRows.find((category) => category.categoryType === form.transactionType);
    const cashMethod = paymentRows.find((item) => item.methodType === "CASH");

    setForm((prev) => ({
      ...prev,
      transactionDate: targetDate,
      categoryId: prev.categoryId || firstCategory?.id || 0,
      accountId: prev.accountId ?? accountRows[0]?.id ?? null,
      paymentMethodId: prev.paymentMethodId ?? cashMethod?.id ?? paymentRows[0]?.id ?? null,
      revenueChannelId: prev.revenueChannelId ?? channelRows[0]?.id ?? null,
    }));

    setCloseForm((prev) => ({
      ...prev,
      reportDate: targetDate,
    }));
  };

  useEffect(() => {
    load(date).catch((err) => setError(resolveApiError(err)));
  }, [date]);

  useEffect(() => {
    if (filteredCategories.length === 0) return;

    if (!filteredCategories.some((category) => category.id === form.categoryId)) {
      setForm((prev) => ({
        ...prev,
        categoryId: filteredCategories[0].id,
      }));
    }
  }, [filteredCategories, form.categoryId]);

  const setType = (type: FinancialTransactionType) => {
    const firstCategory = categories.find((category) => String(category.categoryType) === type);

    setForm((prev) => ({
      ...prev,
      transactionType: type,
      categoryId: firstCategory?.id || 0,
      revenueChannelId: type === "INCOME" ? prev.revenueChannelId ?? channels[0]?.id ?? null : null,
    }));
  };

  const openTransactionModal = (type: FinancialTransactionType) => {
    setType(type);
    setTransactionModalOpen(true);
  };

  const submitTransaction = async (e: FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError("");

    try {
      await financeApi.createTransaction({
        ...form,
        transactionDate: date,
        amount: Number(form.amount),
        guestCount: form.guestCount ? Number(form.guestCount) : null,
        revenueChannelId: form.transactionType === "INCOME" ? form.revenueChannelId : null,
        eventId: form.eventId || null,
        contactId: form.contactId || null,
        description: form.description || null,
      });

      const type = form.transactionType;

      setForm({
        ...initialTransactionForm,
        transactionType: type,
        transactionDate: date,
        accountId: accounts[0]?.id ?? null,
        paymentMethodId:
          paymentMethods.find((item) => item.methodType === "CASH")?.id ??
          paymentMethods[0]?.id ??
          null,
        categoryId: categories.find((category) => category.categoryType === type)?.id ?? 0,
        revenueChannelId: type === "INCOME" ? channels[0]?.id ?? null : null,
      });

      setTransactionModalOpen(false);
      await load(date);
    } catch (err) {
      setError(resolveApiError(err));
    } finally {
      setLoading(false);
    }
  };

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

  const voidTransaction = async (row: FinancialTransaction) => {
    const reason = window.prompt(`${row.description || row.categoryName || "Hareket"} iptal nedeni`);
    if (!reason) return;

    setError("");

    try {
      await financeApi.voidTransaction(row.id, reason);
      await load(date);
    } catch (err) {
      setError(resolveApiError(err));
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

  const expected = expectedCash(summary, closeForm);

  return (
    <div className="space-y-6">
      <div className="rounded-3xl bg-white p-6 shadow-sm">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
          <div>
            <p className="text-xs font-black uppercase tracking-[0.3em] text-orange-500">
              Günlük Operasyon
            </p>
            <h1 className="mt-2 text-3xl font-black text-slate-950">Bugün</h1>
            <p className="mt-1 text-sm text-slate-500">
              Etkinlik, rezervasyon, kasa ve kapanış işlemlerini tek yerden yönetin.
            </p>
          </div>

          <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
            <Field label="Tarih">
              <input
                className="input"
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
              />
            </Field>

            <button
              type="button"
              onClick={() => setClosingModalOpen(true)}
              className="rounded-2xl bg-emerald-700 px-5 py-3 text-sm font-black text-white hover:bg-emerald-800"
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
      </div>

      {summary && (
        <section className="grid gap-4 md:grid-cols-2 xl:grid-cols-5">
          <Metric title="Günlük Ciro" value={formatMoney(summary.totalIncome)} />
          <Metric title="Günlük Harcama" value={formatMoney(summary.totalExpense)} />
          <Metric
  title="Net Sonuç"
  value={formatMoney(Number(summary.totalIncome || 0) - Number(summary.totalExpense || 0))}
/>
          <Metric title="Nakit Kasa" value={formatMoney(summary.cashIncome - summary.cashExpense)} />
          <Metric
            title="Kapanış"
            value={summary.closed ? "Kapandı" : "Açık"}
            tone={summary.closed ? "success" : "warning"}
          />
        </section>
      )}

      <section className="rounded-3xl bg-white p-5 shadow-sm">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <h2 className="text-lg font-black text-slate-950">Hızlı İşlemler</h2>
            <p className="text-sm text-slate-500">
              Gün içinde en sık yapılan işlemleri buradan başlatın.
            </p>
          </div>

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
            <QuickAction label="Rezervasyon Al" to="/reservations" />
            <QuickAction label="Gelir Ekle" to="/finance" />
            <QuickAction label="Gider Ekle" to="/finance" />
            <QuickAction label="Etkinlik Aç" to="/events" />
            <QuickAction label="Raporlar" to="/reports" />
          </div>
        </div>
      </section>

      <section className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        <SmallInfo
          title="Bugünkü Etkinlik"
          value={todayEvents.length}
          hint={`${todayEvents.reduce((sum, item) => sum + Number(item.expectedGuestCount || 0), 0)} beklenen misafir`}
        />
        <SmallInfo
          title="Rezervasyon"
          value={todayActiveReservations.length}
          hint={`${todayPendingReservations.length} kapora bekliyor`}
        />
        {criticalFinanceBlocks.map((block) => (
          <SmallInfo
            key={block.title}
            title={block.title}
            value={formatMoney(block.amount)}
            hint={block.hint}
          />
        ))}
      </section>

      <section className="rounded-3xl bg-white p-5 shadow-sm">
        <div className="mb-5 flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <h2 className="text-lg font-black text-slate-950">Bugünkü İşler</h2>
            <p className="text-sm text-slate-500">
              Etkinlik, rezervasyon, hareket ve kapanış kontrolleri.
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            <TabButton active={activeTab === "events"} onClick={() => setActiveTab("events")}>
              Etkinlikler
            </TabButton>
            <TabButton
              active={activeTab === "reservations"}
              onClick={() => setActiveTab("reservations")}
            >
              Rezervasyonlar
            </TabButton>
            <TabButton
              active={activeTab === "transactions"}
              onClick={() => setActiveTab("transactions")}
            >
              Son Hareketler
            </TabButton>
            <TabButton active={activeTab === "closing"} onClick={() => setActiveTab("closing")}>
              Kapanış
            </TabButton>
          </div>
        </div>

        {activeTab === "events" && (
          <div className="space-y-3">
            {todayEvents.length === 0 ? (
              <EmptyState text="Bu tarih için etkinlik bulunmuyor." />
            ) : (
              todayEvents.map((event) => {
                const eventReservations = todayActiveReservations.filter(
                  (item) => item.eventId === event.id
                );
                const pendingCount = eventReservations.filter(
                  (item) => item.depositStatus !== "PAID"
                ).length;

                return (
                  <div
                    key={event.id}
                    className="flex flex-col gap-4 rounded-3xl border border-stone-200 p-4 lg:flex-row lg:items-center lg:justify-between"
                  >
                    <div>
                      <h3 className="font-black text-slate-950">{event.title}</h3>
                      <p className="mt-1 text-sm text-slate-500">
                        {event.startTime ? `${event.startTime} - ` : ""}
                        {event.venueName}
                      </p>
                    </div>

                    <div className="grid grid-cols-3 gap-2 text-center">
                      <MiniValue label="Rezervasyon" value={eventReservations.length} />
                      <MiniValue label="Kapora Bekleyen" value={pendingCount} />
                      <MiniValue label="Beklenen" value={event.expectedGuestCount || 0} />
                    </div>

                    <Link
                      to={`/events/${event.id}`}
                      className="rounded-2xl bg-slate-950 px-4 py-2 text-center text-sm font-black text-white"
                    >
                      Detay
                    </Link>
                  </div>
                );
              })
            )}
          </div>
        )}

        {activeTab === "reservations" && (
          <div className="space-y-3">
            {todayActiveReservations.length === 0 ? (
              <EmptyState text="Bu tarih için aktif rezervasyon yok." />
            ) : (
              todayActiveReservations.slice(0, 8).map((item) => (
                <div
                  key={item.id}
                  className="flex flex-col gap-3 rounded-3xl border border-stone-200 p-4 lg:flex-row lg:items-center lg:justify-between"
                >
                  <div>
                    <h3 className="font-black text-slate-950">{item.customerName}</h3>
                    <p className="mt-1 text-sm text-slate-500">{item.eventTitle}</p>
                  </div>

                  <div className="grid grid-cols-4 gap-2 text-center">
                    <MiniValue label="Kişi" value={item.guestCount} />
                    <MiniValue label="Masa" value={item.tableNumber || "-"} />
                    <MiniValue label="Ödenen" value={formatMoney(item.paidAmount)} />
                    <MiniValue label="Kalan" value={formatMoney(item.remainingAmount)} />
                  </div>

                  <span className={pillClass(item.depositStatus)}>
                    {statusLabel(item.depositStatus)}
                  </span>
                </div>
              ))
            )}

            <div className="pt-2">
              <Link
                to="/reservations"
                className="inline-flex rounded-2xl border border-stone-200 px-4 py-2 text-sm font-black text-slate-700 hover:bg-stone-50"
              >
                Tüm rezervasyonları aç
              </Link>
            </div>
          </div>
        )}

        {activeTab === "transactions" && (
          <div>
            {transactions.length === 0 ? (
              <EmptyState text="Bugün için gelir veya gider kaydı yok." />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[760px] text-sm">
                  <thead>
                    <tr className="border-b border-stone-200 text-left text-xs uppercase tracking-[0.16em] text-slate-400">
                      <th className="py-3">Tip</th>
                      <th>Kategori</th>
                      <th>Açıklama</th>
                      <th>Kanal</th>
                      <th>Yöntem</th>
                      <th className="text-right">Tutar</th>
                      <th className="text-right">İşlem</th>
                    </tr>
                  </thead>

                  <tbody>
                    {transactions.map((row) => (
                      <tr key={row.id} className="border-b border-stone-100">
                        <td className="py-3">
                          <span className={row.transactionType === "INCOME" ? "pill-success" : "pill-danger"}>
                            {row.transactionType === "INCOME" ? "Gelir" : "Gider"}
                          </span>
                        </td>
                        <td className="font-bold text-slate-700">{row.categoryName || "-"}</td>
                        <td className="text-slate-500">{row.description || "-"}</td>
                        <td>{row.revenueChannelName || "-"}</td>
                        <td>{row.paymentMethodName || "-"}</td>
                        <td className="text-right font-black text-slate-950">
                          {formatMoney(row.amount)}
                        </td>
                        <td className="text-right">
                          {!summary?.closed && (
                            <button
                              type="button"
                              onClick={() => voidTransaction(row)}
                              className="rounded-xl border border-stone-200 px-3 py-1 text-xs font-bold text-slate-600 hover:bg-stone-50"
                            >
                              İptal
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {activeTab === "closing" && (
          <div className="grid gap-4 lg:grid-cols-2">
            <div className="rounded-3xl border border-stone-200 p-5">
              <h3 className="font-black text-slate-950">Kapanış Durumu</h3>
              <p className="mt-1 text-sm text-slate-500">
                Gün sonu kapatıldığında günlük kasa farkı ve teslim bilgileri kaydedilir.
              </p>

              <div className="mt-4 grid gap-3 sm:grid-cols-2">
                <MiniValue label="Durum" value={summary?.closed ? "Kapalı" : "Açık"} />
                <MiniValue label="Kasa Raporu" value={cashReport ? "Oluştu" : "Yok"} />
              </div>
            </div>

            <div className="rounded-3xl border border-stone-200 p-5">
              <h3 className="font-black text-slate-950">Kasa İşlemi</h3>
              <p className="mt-1 text-sm text-slate-500">
                Kapanış işlemini ayrı adımda tamamlayın.
              </p>

              <div className="mt-4 flex flex-wrap gap-2">
                {summary?.closed ? (
                  <button
                    type="button"
                    onClick={reopenDay}
                    disabled={loading}
                    className="rounded-2xl border border-stone-200 px-4 py-2 text-sm font-black text-slate-700 hover:bg-stone-50"
                  >
                    {loading ? "Açılıyor..." : "Günü Tekrar Aç"}
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => setClosingModalOpen(true)}
                    className="rounded-2xl bg-emerald-700 px-4 py-2 text-sm font-black text-white hover:bg-emerald-800"
                  >
                    Gün Sonu Kapat
                  </button>
                )}
              </div>
            </div>
          </div>
        )}
      </section>

      <Modal
        open={transactionModalOpen}
        title={selectedType === "INCOME" ? "Gelir Ekle" : "Gider Ekle"}
        description="Günlük kasaya hızlı gelir veya gider hareketi ekleyin."
        onClose={() => setTransactionModalOpen(false)}
      >
        <form onSubmit={submitTransaction} className="grid gap-4 md:grid-cols-2">
          <div className="md:col-span-2 flex gap-2">
            <button
              type="button"
              className={toggleClass(selectedType === "INCOME")}
              onClick={() => setType("INCOME")}
            >
              Gelir
            </button>
            <button
              type="button"
              className={toggleClass(selectedType === "EXPENSE")}
              onClick={() => setType("EXPENSE")}
            >
              Gider
            </button>
          </div>

          <Field label="Tutar">
            <input
              className="input"
              type="number"
              min="0"
              step="0.01"
              value={form.amount}
              onChange={(e) => setForm({ ...form, amount: Number(e.target.value) })}
              required
            />
          </Field>

          <Field label="Kategori">
            <select
              className="input"
              value={form.categoryId}
              onChange={(e) => setForm({ ...form, categoryId: Number(e.target.value) })}
              required
            >
              {filteredCategories.map((category) => (
                <option key={category.id} value={category.id}>
                  {category.name}
                </option>
              ))}
            </select>
          </Field>

          {selectedType === "INCOME" && (
            <Field label="Gelir Kanalı">
              <select
                className="input"
                value={form.revenueChannelId ?? ""}
                onChange={(e) =>
                  setForm({ ...form, revenueChannelId: Number(e.target.value) || null })
                }
              >
                <option value="">Seçilmedi</option>
                {channels.map((channel) => (
                  <option key={channel.id} value={channel.id}>
                    {channel.name}
                  </option>
                ))}
              </select>
            </Field>
          )}

          <Field label="Ödeme Yöntemi">
            <select
              className="input"
              value={form.paymentMethodId ?? ""}
              onChange={(e) =>
                setForm({ ...form, paymentMethodId: Number(e.target.value) || null })
              }
            >
              <option value="">Seçilmedi</option>
              {paymentMethods.map((method) => (
                <option key={method.id} value={method.id}>
                  {method.name}
                </option>
              ))}
            </select>
          </Field>

          <Field label="Hesap">
            <select
              className="input"
              value={form.accountId ?? ""}
              onChange={(e) => setForm({ ...form, accountId: Number(e.target.value) || null })}
            >
              <option value="">Seçilmedi</option>
              {accounts.map((account) => (
                <option key={account.id} value={account.id}>
                  {account.name}
                </option>
              ))}
            </select>
          </Field>

          <Field label="Etkinlik Bağlantısı">
            <select
              className="input"
              value={form.eventId ?? ""}
              onChange={(e) => setForm({ ...form, eventId: Number(e.target.value) || null })}
            >
              <option value="">Bağlama</option>
              {events.map((event) => (
                <option key={event.id} value={event.id}>
                  {event.title}
                </option>
              ))}
            </select>
          </Field>

          <Field label="Cari Bağlantısı">
            <select
              className="input"
              value={form.contactId ?? ""}
              onChange={(e) => setForm({ ...form, contactId: Number(e.target.value) || null })}
            >
              <option value="">Bağlama</option>
              {contacts.map((contact) => (
                <option key={contact.id} value={contact.id}>
                  {contact.name}
                </option>
              ))}
            </select>
          </Field>

          <Field label="Kişi Sayısı">
            <input
              className="input"
              type="number"
              min="0"
              value={form.guestCount ?? ""}
              onChange={(e) =>
                setForm({ ...form, guestCount: e.target.value ? Number(e.target.value) : null })
              }
            />
          </Field>

          <div className="md:col-span-2">
            <Field label="Açıklama">
              <input
                className="input"
                value={form.description || ""}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
              />
            </Field>
          </div>

          <div className="md:col-span-2">
            <button
              disabled={loading || summary?.closed}
              className="w-full rounded-2xl bg-slate-950 py-3 text-sm font-black text-white disabled:opacity-50"
            >
              {summary?.closed
                ? "Bu gün kapatıldı"
                : loading
                  ? "Kaydediliyor..."
                  : selectedType === "INCOME"
                    ? "Gelir Ekle"
                    : "Gider Ekle"}
            </button>
          </div>
        </form>
      </Modal>

      <Modal
        open={closingModalOpen}
        title="Gün Sonu Kapat"
        description="Reel kasa ve teslim bilgilerini girerek günü kapatın."
        onClose={() => setClosingModalOpen(false)}
      >
        {summary?.closed ? (
          <div className="rounded-3xl border border-emerald-200 bg-emerald-50 p-5">
            <h3 className="font-black text-emerald-900">Bu gün kapatılmış durumda.</h3>
            <p className="mt-1 text-sm text-emerald-700">
              Gerekirse günü tekrar açarak düzeltme yapabilirsiniz.
            </p>

            <button
              type="button"
              onClick={reopenDay}
              disabled={loading}
              className="mt-4 rounded-2xl bg-emerald-700 px-4 py-2 text-sm font-black text-white"
            >
              {loading ? "Açılıyor..." : "Günü Tekrar Aç"}
            </button>
          </div>
        ) : (
          <form onSubmit={closeDay} className="grid gap-4 md:grid-cols-2">
            <Field label="Kasa Açılışı">
              <input
                className="input"
                type="number"
                step="0.01"
                value={closeForm.openingCash}
                onChange={(e) =>
                  setCloseForm({ ...closeForm, openingCash: Number(e.target.value) })
                }
              />
            </Field>

            <Field label="Yönetimden Gelen">
              <input
                className="input"
                type="number"
                step="0.01"
                value={closeForm.managementCashIn}
                onChange={(e) =>
                  setCloseForm({ ...closeForm, managementCashIn: Number(e.target.value) })
                }
              />
            </Field>

            <Field label="Yönetime Teslim">
              <input
                className="input"
                type="number"
                step="0.01"
                value={closeForm.managementCashOut}
                onChange={(e) =>
                  setCloseForm({ ...closeForm, managementCashOut: Number(e.target.value) })
                }
              />
            </Field>

            <Field label="Reel Kasa">
              <input
                className="input"
                type="number"
                step="0.01"
                value={closeForm.actualCash}
                onChange={(e) =>
                  setCloseForm({ ...closeForm, actualCash: Number(e.target.value) })
                }
                required
              />
            </Field>

            <div className="rounded-3xl border border-stone-200 bg-stone-50 p-4 md:col-span-2">
              <div className="text-xs font-black uppercase tracking-[0.18em] text-slate-400">
                Beklenen Kasa
              </div>
              <div className="mt-1 text-2xl font-black text-slate-950">{formatMoney(expected)}</div>
              <div className="mt-1 text-sm text-slate-500">
                Reel kasa ile beklenen kasa arasındaki fark kapanış raporuna yansır.
              </div>
            </div>

            <div className="md:col-span-2">
              <Field label="Kapanış Notu">
                <textarea
                  className="input min-h-28"
                  value={closeForm.notes || ""}
                  onChange={(e) => setCloseForm({ ...closeForm, notes: e.target.value })}
                />
              </Field>
            </div>

            <div className="md:col-span-2">
              <button
                disabled={loading}
                className="w-full rounded-2xl bg-emerald-700 py-3 text-sm font-black text-white disabled:opacity-50"
              >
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

function toggleClass(active: boolean) {
  return active
    ? "rounded-xl bg-slate-950 px-4 py-2 text-sm font-bold text-white"
    : "rounded-xl px-4 py-2 text-sm font-bold text-slate-600 hover:bg-stone-100";
}

function Metric({
  title,
  value,
  tone,
}: {
  title: string;
  value: string | number;
  tone?: "success" | "warning";
}) {
  const toneClass =
    tone === "success"
      ? "text-emerald-700"
      : tone === "warning"
        ? "text-orange-600"
        : "text-slate-950";

  return (
    <div className="rounded-3xl bg-white p-5 shadow-sm">
      <div className="text-xs font-black uppercase tracking-[0.18em] text-slate-400">{title}</div>
      <div className={`mt-2 text-2xl font-black ${toneClass}`}>{value}</div>
    </div>
  );
}

function SmallInfo({ title, value, hint }: { title: string; value: string | number; hint: string }) {
  return (
    <div className="rounded-3xl bg-white p-5 shadow-sm">
      <div className="text-xs font-black uppercase tracking-[0.18em] text-slate-400">{title}</div>
      <div className="mt-2 text-xl font-black text-slate-950">{value}</div>
      <div className="mt-1 text-sm text-slate-500">{hint}</div>
    </div>
  );
}

function MiniValue({ label, value }: { label: string; value: string | number }) {
  return (
    <div className="rounded-2xl bg-stone-50 px-3 py-3">
      <div className="text-xs font-bold uppercase tracking-[0.18em] text-slate-400">{label}</div>
      <div className="mt-1 text-sm font-black text-slate-950">{value}</div>
    </div>
  );
}

function QuickAction({
  label,
  to,
  onClick,
}: {
  label: string;
  to?: string;
  onClick?: () => void;
}) {
  const className =
    "rounded-2xl border border-stone-200 bg-white px-4 py-3 text-center text-sm font-black text-slate-800 transition hover:-translate-y-0.5 hover:shadow-md";

  if (to) {
    return (
      <Link to={to} className={className}>
        {label}
      </Link>
    );
  }

  return (
    <button type="button" onClick={onClick} className={className}>
      {label}
    </button>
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

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="block">
      <span className="field-label">{label}</span>
      {children}
    </label>
  );
}

function EmptyState({ text }: { text: string }) {
  return (
    <div className="rounded-3xl border border-dashed border-stone-300 p-8 text-center text-sm font-bold text-slate-500">
      {text}
    </div>
  );
}