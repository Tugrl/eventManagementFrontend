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
  RevenueChannel
} from "../types/finance";
import { formatMoney, pillClass, statusLabel } from "../utils";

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
  guestCount: null,
  description: ""
};

const initialCloseForm: DailyCashCloseRequest = {
  reportDate: today(),
  openingCash: 0,
  managementCashIn: 0,
  actualCash: 0,
  managementCashOut: 0,
  notes: ""
};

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
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const selectedType = form.transactionType;
  const categoryMap = useMemo(() => new Map(categories.map((category) => [category.id, category])), [categories]);
  const filteredCategories = useMemo(
    () => categories.filter((category) => String(category.categoryType) === selectedType),
    [categories, selectedType]
  );
  const reservationDeposits = useMemo(
    () => transactions.filter((row) => row.operationSource === "RESERVATION_PAYMENT"),
    [transactions]
  );
  const companyExpenses = useMemo(
    () => transactions.filter((row) => categoryMap.get(row.categoryId)?.operationGroup === "GENERAL_EXPENSE"),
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
  const contactCollections = useMemo(
    () => transactions.filter((row) => row.operationSource === "CONTACT_COLLECTION"),
    [transactions]
  );
  const contactPayments = useMemo(
    () => transactions.filter((row) => row.operationSource === "CONTACT_PAYMENT"),
    [transactions]
  );
  const todayEvents = useMemo(
    () => events
      .filter((event) => event.eventDate === date)
      .sort((a, b) => `${a.startTime || "99:99"}${a.title}`.localeCompare(`${b.startTime || "99:99"}${b.title}`)),
    [date, events]
  );
  const todayReservations = useMemo(
    () => reservations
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
  const operationBlocks = useMemo(() => [
    { title: "Rezervasyon kaporalari", amount: reservationDeposits.reduce((sum, row) => sum + Number(row.amount || 0), 0), hint: `${reservationDeposits.length} hareket` },
    { title: "Genel giderler", amount: companyExpenses.reduce((sum, row) => sum + Number(row.amount || 0), 0), hint: `${companyExpenses.length} hareket` },
    { title: "Sabit personel", amount: fixedStaffTransactions.reduce((sum, row) => sum + Number(row.amount || 0), 0), hint: `${fixedStaffTransactions.length} hareket` },
    { title: "Ek personel", amount: extraStaffTransactions.reduce((sum, row) => sum + Number(row.amount || 0), 0), hint: `${extraStaffTransactions.length} hareket` },
    { title: "Stok tuketim", amount: inventoryConsumptionTransactions.reduce((sum, row) => sum + Number(row.amount || 0), 0), hint: `${inventoryConsumptionTransactions.length} hareket` },
    { title: "Stok fire", amount: inventoryWasteTransactions.reduce((sum, row) => sum + Number(row.amount || 0), 0), hint: `${inventoryWasteTransactions.length} hareket` }
  ], [companyExpenses, extraStaffTransactions, fixedStaffTransactions, inventoryConsumptionTransactions, inventoryWasteTransactions, reservationDeposits]);

  const load = async (targetDate = date) => {
    const [summaryRes, transactionRes, cashReportRes, accountRes, paymentRes, categoryRes, channelRes, eventRes, contactRes, reservationRes] = await Promise.all([
      financeApi.dailySummary(targetDate),
      financeApi.transactions(targetDate, targetDate),
      financeApi.cashReports(targetDate, targetDate),
      financeApi.accounts(),
      financeApi.paymentMethods(),
      financeApi.categories(),
      financeApi.revenueChannels(),
      eventApi.list(),
      contactApi.list(),
      reservationApi.listAll()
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
    setForm((prev) => ({
      ...prev,
      transactionDate: targetDate,
      categoryId: prev.categoryId || firstCategory?.id || 0,
      accountId: prev.accountId ?? accountRows[0]?.id ?? null,
      paymentMethodId: prev.paymentMethodId ?? paymentRows.find((item) => item.methodType === "CASH")?.id ?? paymentRows[0]?.id ?? null,
      revenueChannelId: prev.revenueChannelId ?? channelRows[0]?.id ?? null
    }));
    setCloseForm((prev) => ({ ...prev, reportDate: targetDate }));
  };

  useEffect(() => {
    load(date).catch((err) => setError(resolveApiError(err)));
  }, [date]);

  useEffect(() => {
    if (filteredCategories.length === 0) return;
    if (!filteredCategories.some((category) => category.id === form.categoryId)) {
      setForm((prev) => ({ ...prev, categoryId: filteredCategories[0].id }));
    }
  }, [filteredCategories, form.categoryId]);

  const setType = (type: FinancialTransactionType) => {
    const firstCategory = categories.find((category) => String(category.categoryType) === type);
    setForm((prev) => ({
      ...prev,
      transactionType: type,
      categoryId: firstCategory?.id || 0,
      revenueChannelId: type === "INCOME" ? prev.revenueChannelId ?? channels[0]?.id ?? null : null
    }));
  };

  const submitTransaction = async (e: FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError("");
    try {
      await financeApi.createTransaction({
        ...form,
        amount: Number(form.amount),
        guestCount: form.guestCount ? Number(form.guestCount) : null,
        revenueChannelId: form.transactionType === "INCOME" ? form.revenueChannelId : null,
        eventId: form.eventId || null,
        contactId: form.contactId || null,
        description: form.description || null
      });
      const type = form.transactionType;
      setForm({
        ...initialTransactionForm,
        transactionType: type,
        transactionDate: date,
        accountId: accounts[0]?.id ?? null,
        paymentMethodId: paymentMethods.find((item) => item.methodType === "CASH")?.id ?? paymentMethods[0]?.id ?? null,
        categoryId: categories.find((category) => category.categoryType === type)?.id ?? 0,
        revenueChannelId: type === "INCOME" ? channels[0]?.id ?? null : null
      });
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
        notes: closeForm.notes || null
      });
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

  return (
    <div className="page-stack">
      <div className="page-heading">
        <div>
          <div className="eyebrow">Bugün</div>
          <h2 className="page-title">Günlük operasyon merkezi</h2>
          <p className="page-subtitle">Gelir, gider, personel, stok ve kapanış akışını tek yerden yönetin.</p>
        </div>
        <label className="block min-w-52">
          <span className="field-label">Tarih</span>
          <input className="input-field" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
        </label>
      </div>

      {error && <p className="error-box">{error}</p>}

      {summary && (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-5">
          <Metric title="Toplam gelir" value={formatMoney(summary.totalIncome)} />
          <Metric title="Toplam gider" value={formatMoney(summary.totalExpense)} />
          <Metric title="Nakit gelir" value={formatMoney(summary.cashIncome)} />
          <Metric title="Kart / banka" value={formatMoney(summary.cardIncome + summary.bankIncome)} />
          <Metric title="Net" value={formatMoney(summary.netTotal)} />
        </div>
      )}

      <section className="section-card">
        <div className="mb-4">
          <h3 className="text-xl font-black">Bugünün mekan akışı</h3>
          <p className="text-sm text-slate-500">Etkinlik, rezervasyon ve kapora tarafını muhasebe akışıyla birlikte aynı yerden görün.</p>
        </div>
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-4">
          <Metric title="Bugünkü etkinlik" value={todayEvents.length} />
          <Metric title="Aktif rezervasyon" value={todayActiveReservations.length} />
          <Metric title="Bekleyen kapora" value={todayPendingReservations.length} />
          <Metric title="Rezervasyon kişi" value={todayActiveReservations.reduce((sum, item) => sum + item.guestCount, 0)} />
        </div>
      </section>

      <section className="section-card">
        <div className="mb-4">
          <h3 className="text-xl font-black">Gunluk muhasebe bloklari</h3>
          <p className="text-sm text-slate-500">Kapora, genel gider, personel ve stok maliyetleri gunluk operasyon diliyle ayrildi.</p>
        </div>
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
          {operationBlocks.map((block) => (
            <div key={block.title} className="rounded-3xl border border-stone-200 bg-white p-4">
              <div className="font-black text-slate-950">{block.title}</div>
              <div className="mt-2 text-2xl font-black text-slate-950">{formatMoney(block.amount)}</div>
              <div className="mt-1 text-xs text-slate-500">{block.hint}</div>
            </div>
          ))}
        </div>
      </section>

      <section className="section-card">
        <div className="mb-4">
          <h3 className="text-xl font-black">Bugünün operasyon akışı</h3>
          <p className="text-sm text-slate-500">Gün içinde en sık kullanılacak alanlara buradan hızlı geçin.</p>
        </div>
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
          <QuickLink to="/reservations" title="Rezervasyonlar" hint="Kapora, tahsilat ve rezervasyon listesi" />
          <QuickLink to="/company-expenses" title="Genel giderler" hint="Etkinliğe bağlı olmayan şirket giderleri" />
          <QuickLink to="/staff" title="Personel" hint="Sabit ekip, ek personel ve servis puanları" />
          <QuickLink to="/staff/inventory" title="Stok" hint="Ürünler, güncel miktarlar ve stok hareketleri" />
          <QuickLink to="/contacts" title="Cari hareketler" hint="Tahsilat ve ödemeleri bağlayın" />
          <QuickLink to="/reports" title="Raporlar" hint="Gün sonu, toplamlar ve karlılık" />
        </div>
      </section>

      <section className="section-card">
        <div className="mb-4 flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
          <div>
            <h3 className="text-xl font-black">Hızlı finans hareketi</h3>
            <p className="text-sm text-slate-500">Gelir veya gider kaydını günlük kasaya ekleyin.</p>
          </div>
          <div className="flex rounded-2xl border border-stone-200 bg-white p-1">
            <button type="button" className={toggleClass(selectedType === "INCOME")} onClick={() => setType("INCOME")}>Gelir</button>
            <button type="button" className={toggleClass(selectedType === "EXPENSE")} onClick={() => setType("EXPENSE")}>Gider</button>
          </div>
        </div>
        <form onSubmit={submitTransaction} className="form-grid">
          <Field label="Tutar">
            <input className="input-field" type="number" step="0.01" value={form.amount} onChange={(e) => setForm({ ...form, amount: Number(e.target.value) })} required />
          </Field>
          <Field label="Kategori">
            <select className="input-field" value={form.categoryId} onChange={(e) => setForm({ ...form, categoryId: Number(e.target.value) })} required>
              {filteredCategories.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}
            </select>
          </Field>
          {selectedType === "INCOME" && (
            <Field label="Gelir kanalı">
              <select className="input-field" value={form.revenueChannelId ?? ""} onChange={(e) => setForm({ ...form, revenueChannelId: Number(e.target.value) || null })}>
                {channels.map((channel) => <option key={channel.id} value={channel.id}>{channel.name}</option>)}
              </select>
            </Field>
          )}
          <Field label="Ödeme yöntemi">
            <select className="input-field" value={form.paymentMethodId ?? ""} onChange={(e) => setForm({ ...form, paymentMethodId: Number(e.target.value) || null })}>
              {paymentMethods.map((method) => <option key={method.id} value={method.id}>{method.name}</option>)}
            </select>
          </Field>
          <Field label="Hesap">
            <select className="input-field" value={form.accountId ?? ""} onChange={(e) => setForm({ ...form, accountId: Number(e.target.value) || null })}>
              {accounts.map((account) => <option key={account.id} value={account.id}>{account.name}</option>)}
            </select>
          </Field>
          <Field label="Etkinlik">
            <select className="input-field" value={form.eventId ?? ""} onChange={(e) => setForm({ ...form, eventId: Number(e.target.value) || null })}>
              <option value="">Bağlama</option>
              {events.map((event) => <option key={event.id} value={event.id}>{event.title}</option>)}
            </select>
          </Field>
          <Field label="Cari">
            <select className="input-field" value={form.contactId ?? ""} onChange={(e) => setForm({ ...form, contactId: Number(e.target.value) || null })}>
              <option value="">Bağlama</option>
              {contacts.map((contact) => <option key={contact.id} value={contact.id}>{contact.name}</option>)}
            </select>
          </Field>
          <Field label="Kişi sayısı">
            <input className="input-field" type="number" value={form.guestCount ?? ""} onChange={(e) => setForm({ ...form, guestCount: e.target.value ? Number(e.target.value) : null })} />
          </Field>
          <Field label="Açıklama">
            <input className="input-field" value={form.description ?? ""} onChange={(e) => setForm({ ...form, description: e.target.value })} />
          </Field>
          <button disabled={loading || summary?.closed} className="btn-primary xl:col-span-4">
            {summary?.closed ? "Bu gün kapatıldı" : loading ? "Kaydediliyor..." : selectedType === "INCOME" ? "Gelir ekle" : "Gider ekle"}
          </button>
        </form>
      </section>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        <section className="section-card">
          <div className="mb-4 flex items-center justify-between gap-3">
            <div>
              <h3 className="text-xl font-black">Bugünkü etkinlik planı</h3>
              <p className="text-sm text-slate-500">Bugün sahada takip edilecek etkinlikler ve rezervasyon yoğunluğu.</p>
            </div>
            <Link to="/events" className="btn-secondary">Tüm etkinlikler</Link>
          </div>
          {todayEvents.length === 0 ? (
            <div className="empty-state">Bu tarih için etkinlik bulunmuyor.</div>
          ) : (
            <div className="space-y-3">
              {todayEvents.map((event) => {
                const eventReservations = todayActiveReservations.filter((item) => item.eventId === event.id);
                const pendingCount = eventReservations.filter((item) => item.depositStatus !== "PAID").length;
                return (
                  <div key={event.id} className="rounded-3xl border border-stone-200 bg-white p-4">
                    <div className="flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
                      <div>
                        <div className="font-black text-slate-950">{event.title}</div>
                        <div className="mt-1 text-sm text-slate-500">{event.startTime ? `${event.startTime} - ${event.venueName}` : event.venueName}</div>
                      </div>
                      <Link to={`/events/${event.id}`} className="btn-secondary !px-3 !py-2">Detay</Link>
                    </div>
                    <div className="mt-4 grid grid-cols-2 gap-3 md:grid-cols-4">
                      <MiniValue label="Durum" value={statusLabel(event.status)} />
                      <MiniValue label="Rezervasyon" value={eventReservations.length} />
                      <MiniValue label="Kapora bekleyen" value={pendingCount} />
                      <MiniValue label="Beklenen kişi" value={event.expectedGuestCount} />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        <section className="section-card">
          <div className="mb-4 flex items-center justify-between gap-3">
            <div>
              <h3 className="text-xl font-black">Bugünkü rezervasyon listesi</h3>
              <p className="text-sm text-slate-500">Telefon, otomatik ve diğer kanallardan gelen günlük rezervasyon akışı.</p>
            </div>
            <Link to="/reservations" className="btn-secondary">Rezervasyon ekranı</Link>
          </div>
          {todayActiveReservations.length === 0 ? (
            <div className="empty-state">Bu tarih için aktif rezervasyon yok.</div>
          ) : (
            <div className="space-y-3">
              {todayActiveReservations.slice(0, 6).map((item) => (
                <div key={item.id} className="rounded-3xl border border-stone-200 bg-white p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="font-black text-slate-950">{item.customerName}</div>
                      <div className="mt-1 text-sm text-slate-500">{item.eventTitle}</div>
                    </div>
                    <span className={pillClass(item.depositStatus)}>{statusLabel(item.depositStatus)}</span>
                  </div>
                  <div className="mt-4 grid grid-cols-2 gap-3 md:grid-cols-4">
                    <MiniValue label="Kişi" value={item.guestCount} />
                    <MiniValue label="Masa" value={item.tableNumber || "-"} />
                    <MiniValue label="Ödenen" value={formatMoney(item.paidAmount)} />
                    <MiniValue label="Kalan" value={formatMoney(item.remainingAmount)} />
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        <section className="section-card">
          <h3 className="mb-4 text-xl font-black">Bugunun kapora ve cari akisi</h3>
          {reservationDeposits.length + contactCollections.length + contactPayments.length === 0 ? (
            <div className="empty-state">Bugun kapora veya cari hareket yok.</div>
          ) : (
            <div className="space-y-3">
              {[...reservationDeposits, ...contactCollections, ...contactPayments]
                .sort((a, b) => b.id - a.id)
                .slice(0, 8)
                .map((row) => (
                  <div key={row.id} className="rounded-lg border border-stone-200 bg-white p-4">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <div className="flex items-center gap-2">
                          <div className="font-black text-slate-950">{row.categoryName || "-"}</div>
                          <span className={row.operationSource === "RESERVATION_PAYMENT" ? "status-pill bg-emerald-100 text-emerald-800" : row.operationSource === "CONTACT_COLLECTION" ? "status-pill bg-slate-100 text-slate-800" : "status-pill bg-red-100 text-red-800"}>
                            {row.operationSource === "RESERVATION_PAYMENT" ? "Kapora" : row.operationSource === "CONTACT_COLLECTION" ? "Cari tahsilat" : "Cari odeme"}
                          </span>
                        </div>
                        <div className="text-sm text-slate-500">{row.description || "-"}</div>
                      </div>
                      <div className="font-black text-slate-950">{formatMoney(row.amount)}</div>
                    </div>
                  </div>
                ))}
            </div>
          )}
        </section>

        <section className="section-card">
          <h3 className="mb-4 text-xl font-black">Bugunun maliyet akisi</h3>
          {companyExpenses.length + fixedStaffTransactions.length + extraStaffTransactions.length + inventoryConsumptionTransactions.length + inventoryWasteTransactions.length === 0 ? (
            <div className="empty-state">Bugun maliyet hareketi yok.</div>
          ) : (
            <div className="space-y-3">
              {[...companyExpenses, ...fixedStaffTransactions, ...extraStaffTransactions, ...inventoryConsumptionTransactions, ...inventoryWasteTransactions]
                .sort((a, b) => b.id - a.id)
                .slice(0, 8)
                .map((row) => (
                  <div key={row.id} className="rounded-lg border border-stone-200 bg-white p-4">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <div className="flex items-center gap-2">
                          <div className="font-black text-slate-950">{row.categoryName || "-"}</div>
                          <span className="status-pill bg-slate-100 text-slate-800">{blockLabel(row, categoryMap)}</span>
                        </div>
                        <div className="text-sm text-slate-500">{row.description || "-"}</div>
                      </div>
                      <div className="font-black text-slate-950">{formatMoney(row.amount)}</div>
                    </div>
                  </div>
                ))}
            </div>
          )}
        </section>
      </div>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-[1fr_380px]">
        <section className="section-card">
          <div className="mb-4">
            <h3 className="text-xl font-black">Günün hareketleri</h3>
            <p className="text-sm text-slate-500">Kapatılmamış günlerde hatalı hareketleri iptal edebilirsiniz.</p>
          </div>
          {transactions.length === 0 ? (
            <div className="empty-state">Bugün için gelir veya gider kaydı yok.</div>
          ) : (
            <div className="data-table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Tip</th>
                    <th>Kategori</th>
                    <th>Kanal</th>
                    <th>Yöntem</th>
                    <th>Tutar</th>
                    <th>İşlem</th>
                  </tr>
                </thead>
                <tbody>
                  {transactions.map((row) => (
                    <tr key={row.id}>
                      <td><span className={row.transactionType === "INCOME" ? "status-pill bg-emerald-100 text-emerald-800" : "status-pill bg-red-100 text-red-800"}>{row.transactionType === "INCOME" ? "Gelir" : "Gider"}</span></td>
                      <td><div className="font-bold text-slate-950">{row.categoryName || "-"}</div><div className="text-xs text-slate-500">{row.description || "-"}</div></td>
                      <td>{row.revenueChannelName || "-"}</td>
                      <td>{row.paymentMethodName || "-"}</td>
                      <td className="font-black">{formatMoney(row.amount)}</td>
                      <td><button className="btn-secondary !px-3 !py-2" disabled={summary?.closed} onClick={() => voidTransaction(row)}>İptal</button></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <section className="section-card">
          <div className="mb-4">
            <h3 className="text-xl font-black">Kasayı kapat</h3>
            <p className="text-sm text-slate-500">Reel kasa girildiğinde fark otomatik hesaplanır.</p>
          </div>
          {summary?.closed ? (
            <div className="empty-state space-y-3">
              <div>Bu gün kapatılmış durumda.</div>
              <button type="button" className="btn-secondary" disabled={loading || !cashReport} onClick={reopenDay}>
                {loading ? "Açılıyor..." : "Günü tekrar aç"}
              </button>
            </div>
          ) : (
            <form onSubmit={closeDay} className="space-y-3">
              <Field label="Kasa açılışı">
                <input className="input-field" type="number" step="0.01" value={closeForm.openingCash} onChange={(e) => setCloseForm({ ...closeForm, openingCash: Number(e.target.value) })} />
              </Field>
              <Field label="Yönetimden gelen">
                <input className="input-field" type="number" step="0.01" value={closeForm.managementCashIn ?? 0} onChange={(e) => setCloseForm({ ...closeForm, managementCashIn: Number(e.target.value) })} />
              </Field>
              <Field label="Yönetime teslim">
                <input className="input-field" type="number" step="0.01" value={closeForm.managementCashOut ?? 0} onChange={(e) => setCloseForm({ ...closeForm, managementCashOut: Number(e.target.value) })} />
              </Field>
              <Field label="Reel kasa">
                <input className="input-field" type="number" step="0.01" value={closeForm.actualCash} onChange={(e) => setCloseForm({ ...closeForm, actualCash: Number(e.target.value) })} required />
              </Field>
              <div className="rounded-2xl bg-stone-50 px-4 py-3">
                <div className="field-label">Beklenen kasa</div>
                <div className="text-lg font-black text-slate-950">{formatMoney(expectedCash(summary, closeForm))}</div>
              </div>
              <Field label="Not">
                <textarea className="input-field min-h-24" value={closeForm.notes ?? ""} onChange={(e) => setCloseForm({ ...closeForm, notes: e.target.value })} />
              </Field>
              <button disabled={loading} className="btn-success w-full">{loading ? "Kapatılıyor..." : "Günü kapat"}</button>
            </form>
          )}
        </section>
      </div>
    </div>
  );
}

function expectedCash(summary: DailyCashSummary | null, form: DailyCashCloseRequest) {
  if (!summary) return 0;
  return Number(form.openingCash || 0) + Number(form.managementCashIn || 0) + Number(summary.cashIncome || 0) - Number(summary.cashExpense || 0) - Number(form.managementCashOut || 0);
}

function toggleClass(active: boolean) {
  return active ? "rounded-xl bg-slate-950 px-4 py-2 text-sm font-bold text-white" : "rounded-xl px-4 py-2 text-sm font-bold text-slate-600 hover:bg-stone-100";
}

function Metric({ title, value }: { title: string; value: string | number }) {
  return <div className="metric-card"><div className="metric-label">{title}</div><div className="metric-value">{value}</div></div>;
}

function MiniValue({ label, value }: { label: string; value: string | number }) {
  return (
    <div className="rounded-2xl bg-stone-50 px-3 py-3">
      <div className="text-xs font-bold uppercase tracking-[0.18em] text-slate-400">{label}</div>
      <div className="mt-1 text-sm font-black text-slate-950">{value}</div>
    </div>
  );
}

function QuickLink({ to, title, hint }: { to: string; title: string; hint: string }) {
  return (
    <Link to={to} className="rounded-3xl border border-stone-200 bg-white p-4 transition hover:-translate-y-0.5 hover:shadow-md">
      <div className="font-black text-slate-950">{title}</div>
      <div className="mt-1 text-sm text-slate-500">{hint}</div>
    </Link>
  );
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return <label className="block"><span className="field-label">{label}</span>{children}</label>;
}

function blockLabel(row: FinancialTransaction, categoryMap: Map<number, FinancialCategory>) {
  const group = categoryMap.get(row.categoryId)?.operationGroup;
  if (group === "GENERAL_EXPENSE") return "Genel gider";
  if (group === "FIXED_STAFF") return "Sabit personel";
  if (group === "EXTRA_STAFF") return "Ek personel";
  if (row.operationSource === "INVENTORY_WASTE" || group === "INVENTORY_WASTE") return "Stok fire";
  if (row.operationSource === "INVENTORY_USAGE" || group === "INVENTORY_CONSUMPTION") return "Stok tuketim";
  return "Maliyet";
}
