import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { Link, useParams } from "react-router-dom";
import { contactApi } from "../api/contactApi";
import { eventApi } from "../api/eventApi";
import { financeApi } from "../api/financeApi";
import type { ApiResponse } from "../types/api";
import { resolveApiError } from "../types/api";
import type { Contact } from "../types/contact";
import type { EventItem, EventRevenueRequest, EventRevenueType, EventSummary } from "../types/event";
import type { FinancialAccount, FinancialCategory, FinancialTransaction, PaymentMethod, RevenueChannel } from "../types/finance";
import { formatMoney, pillClass, statusLabel } from "../utils";

const revenueTypes: { value: EventRevenueType; label: string }[] = [
  { value: "CUSTOMER_PAYMENT", label: "Musteri tahsilati" },
  { value: "TICKET_SALE", label: "Bilet satisi" },
  { value: "DOOR_SALE", label: "Kapi satisi" },
  { value: "PLATFORM_SETTLEMENT", label: "Platform tahsilati" },
  { value: "SPONSORSHIP", label: "Sponsor geliri" },
  { value: "OTHER", label: "Diger gelir" }
];

const today = () => new Date().toISOString().slice(0, 10);
const initialRevenue: EventRevenueRequest = {
  revenueType: "CUSTOMER_PAYMENT",
  transactionDate: today(),
  amount: 0,
  accountId: null,
  paymentMethodId: null,
  categoryId: 0,
  revenueChannelId: null,
  contactId: null,
  guestCount: null,
  description: ""
};

export function EventDetailPage() {
  const { eventId } = useParams();
  const id = Number(eventId);
  const [event, setEvent] = useState<EventItem | null>(null);
  const [summary, setSummary] = useState<EventSummary | null>(null);
  const [revenues, setRevenues] = useState<FinancialTransaction[]>([]);
  const [accounts, setAccounts] = useState<FinancialAccount[]>([]);
  const [paymentMethods, setPaymentMethods] = useState<PaymentMethod[]>([]);
  const [categories, setCategories] = useState<FinancialCategory[]>([]);
  const [channels, setChannels] = useState<RevenueChannel[]>([]);
  const [contacts, setContacts] = useState<Contact[]>([]);
  const [revenueForm, setRevenueForm] = useState<EventRevenueRequest>(initialRevenue);
  const [error, setError] = useState("");
  const [savingRevenue, setSavingRevenue] = useState(false);

  const load = async () => {
    const [eventRes, summaryRes, revenueRes, accountRes, paymentRes, categoryRes, channelRes, contactRes] = await Promise.all([
      eventApi.detail(id),
      eventApi.summary(id),
      eventApi.revenues(id),
      financeApi.accounts(),
      financeApi.paymentMethods(),
      financeApi.categories("INCOME"),
      financeApi.revenueChannels(),
      contactApi.list()
    ]);
    const eventData = (eventRes.data as ApiResponse<EventItem>).data;
    const accountRows = (accountRes.data as ApiResponse<FinancialAccount[]>).data;
    const paymentRows = (paymentRes.data as ApiResponse<PaymentMethod[]>).data;
    const categoryRows = (categoryRes.data as ApiResponse<FinancialCategory[]>).data;
    const channelRows = (channelRes.data as ApiResponse<RevenueChannel[]>).data;

    setEvent(eventData);
    setSummary((summaryRes.data as ApiResponse<EventSummary>).data);
    setRevenues((revenueRes.data as ApiResponse<FinancialTransaction[]>).data);
    setAccounts(accountRows);
    setPaymentMethods(paymentRows);
    setCategories(categoryRows);
    setChannels(channelRows);
    setContacts((contactRes.data as ApiResponse<Contact[]>).data);
    setRevenueForm((prev) => ({
      ...prev,
      transactionDate: prev.transactionDate || eventData.eventDate,
      accountId: prev.accountId ?? accountRows[0]?.id ?? null,
      paymentMethodId: prev.paymentMethodId ?? paymentRows[0]?.id ?? null,
      categoryId: prev.categoryId || categoryRows[0]?.id || 0,
      revenueChannelId: prev.revenueChannelId ?? channelRows[0]?.id ?? null,
      contactId: prev.contactId ?? eventData.primaryContactId ?? null
    }));
  };

  useEffect(() => {
    load().catch((err) => setError(resolveApiError(err)));
  }, [id]);

  const setStatus = async (status: EventItem["status"]) => {
    setError("");
    try {
      await eventApi.updateStatus(id, status);
      await load();
    } catch (err) {
      setError(resolveApiError(err));
    }
  };

  const saveRevenue = async (e: FormEvent) => {
    e.preventDefault();
    setSavingRevenue(true);
    setError("");
    try {
      await eventApi.createRevenue(id, {
        ...revenueForm,
        amount: Number(revenueForm.amount || 0),
        accountId: revenueForm.accountId || null,
        paymentMethodId: revenueForm.paymentMethodId || null,
        categoryId: revenueForm.categoryId,
        revenueChannelId: revenueForm.revenueChannelId || null,
        contactId: revenueForm.contactId || null,
        guestCount: revenueForm.guestCount || null,
        description: revenueForm.description || null
      });
      setRevenueForm({
        ...initialRevenue,
        transactionDate: event?.eventDate || today(),
        accountId: accounts[0]?.id ?? null,
        paymentMethodId: paymentMethods[0]?.id ?? null,
        categoryId: categories[0]?.id || 0,
        revenueChannelId: channels[0]?.id ?? null,
        contactId: event?.primaryContactId ?? null
      });
      await load();
    } catch (err) {
      setError(resolveApiError(err));
    } finally {
      setSavingRevenue(false);
    }
  };

  if (error) return <p className="error-box">{error}</p>;
  if (!event || !summary) return <p className="section-card">Yukleniyor...</p>;

  const occupancy = summary.maxCapacity ? Math.round((summary.confirmedGuestCount / summary.maxCapacity) * 100) : 0;
  const revenueTotal = revenues.reduce((sum, row) => sum + Number(row.amount || 0), 0);
  const remainingTarget = Math.max(Number(event.targetRevenueAmount || 0) - revenueTotal, 0);
  const primaryContactName = event.primaryContactId ? contacts.find((contact) => contact.id === event.primaryContactId)?.name ?? "-" : "-";
  const depositCompletion = summary.totalReservationCount > 0
    ? Math.round((summary.paidDepositCount / summary.totalReservationCount) * 100)
    : 100;
  const operationSteps = [
    {
      title: "Rezervasyon akisi",
      done: summary.activeReservationCount > 0 || summary.totalReservationCount > 0,
      detail: `${summary.activeReservationCount} aktif rezervasyon, ${summary.pendingDepositCount} kapora bekleyen`,
      to: `/events/${id}/reservations`
    },
    {
      title: "Maliyet girisi",
      done: event.costFinalized,
      detail: event.costFinalized ? "Etkinlik maliyetleri tamamlandi" : "Gider kalemleri son kontrol bekliyor",
      to: `/events/${id}/costs`
    },
    {
      title: "Stok ve fire",
      done: event.consumptionFinalized,
      detail: event.consumptionFinalized ? "Tuketim plani kapatildi" : "Tuketim ve fire bilgisi bekleniyor",
      to: `/events/${id}/consumption`
    },
    {
      title: "Fiyat ve kar",
      done: event.pricingFinalized,
      detail: event.pricingFinalized ? "Fiyatlama netlesti" : "Karlilik kontrolu tamamlanmadi",
      to: `/events/${id}/pricing`
    }
  ];
  const quickActions = [
    { step: "1", label: "Kurulum akışı", hint: "Ekip, maliyet, fire ve fiyat", to: `/events/${id}/setup` },
    { step: "2", label: "Rezervasyon", hint: "Müşteri kayıtları", to: `/events/${id}/reservations` },
    { step: "3", label: "Gelir gir", hint: "Tahsilat, bilet, sponsor", action: () => document.getElementById("revenue-section")?.scrollIntoView({ behavior: "smooth", block: "start" }) },
    { step: "4", label: "Maliyetler", hint: "Etkinlik giderleri", to: `/events/${id}/costs` },
    { step: "5", label: "Rapor ve fiyat", hint: "Kar ve kapanış takibi", to: `/events/${id}/pricing` }
  ];

  return (
    <div className="page-stack">
      <section className="glass-panel overflow-hidden">
        <div className="bg-slate-950 p-6 text-white md:p-8">
          <div className="flex flex-col gap-5 md:flex-row md:items-start md:justify-between">
            <div>
              <div className="eyebrow text-amber-300">Etkinlik Detayi</div>
              <h2 className="mt-2 text-3xl font-black md:text-5xl">{event.title}</h2>
              <p className="mt-3 text-slate-300">
                {event.eventDate} - {event.venueName}{event.startTime ? ` - ${event.startTime}` : ""}
              </p>
            </div>
            <div className="flex flex-col items-start gap-3 md:items-end">
              <span className={pillClass(event.status)}>{statusLabel(event.status)}</span>
              {event.status === "ON_SALE" && (
                <div className="flex flex-wrap gap-2">
                  <button className="btn-success !px-4 !py-2" onClick={() => setStatus("COMPLETED")}>Tamamlandi olarak isaretle</button>
                  <button className="rounded-2xl bg-red-50 px-4 py-2 text-sm font-bold text-red-700" onClick={() => setStatus("CANCELLED")}>Iptal et</button>
                </div>
              )}
              {event.status === "COMPLETED" && <Link className="btn-primary !px-4 !py-2" to={`/events/${id}/closing-report`}>Rapor uret</Link>}
            </div>
          </div>
        </div>
        <div className="grid grid-cols-1 gap-4 p-5 md:grid-cols-4 md:p-6">
          <Metric title="Doluluk" value={`%${occupancy}`} />
          <Metric title="Gelir modeli" value={revenueModelLabel(event.revenueModel)} />
          <Metric title="Hedef ciro" value={formatMoney(event.targetRevenueAmount)} />
          <Metric title="Tahsil edilen" value={formatMoney(revenueTotal)} />
        </div>
      </section>

      <section className="section-card">
        <div className="mb-4">
          <h3 className="text-xl font-black">Etkinlik operasyon ozeti</h3>
          <p className="text-sm text-slate-500">Rezervasyon, kapora ve sahne hazırlığını tek bakışta görün.</p>
        </div>
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
          <Metric title="Aktif rezervasyon" value={summary.activeReservationCount} />
          <Metric title="Onayli kisi" value={summary.confirmedGuestCount} />
          <Metric title="Bekleyen kapora" value={summary.pendingDepositCount} />
          <Metric title="Toplam kapora" value={formatMoney(summary.totalDepositAmount)} />
        </div>
      </section>

      <section className="section-card">
        <div className="mb-4 flex flex-col gap-2 md:flex-row md:items-center md:justify-between">
          <div>
            <h3 className="text-xl font-black">Hazirlik adimlari</h3>
            <p className="text-sm text-slate-500">Etkinliğe kadar hangi bölüm tamamlandı, hangisi bekliyor burada görülür.</p>
          </div>
          <div className="text-sm font-bold text-slate-700">{operationSteps.filter((item) => item.done).length} / {operationSteps.length} adim tamam</div>
        </div>
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-4">
          {operationSteps.map((item) => (
            <Link key={item.title} to={item.to} className="rounded-3xl border border-stone-200 bg-white p-4 transition hover:-translate-y-0.5 hover:shadow-md">
              <div className="flex items-center justify-between gap-3">
                <div className="font-black text-slate-950">{item.title}</div>
                <span className={item.done ? "status-pill bg-emerald-100 text-emerald-800" : "status-pill bg-amber-100 text-amber-800"}>
                  {item.done ? "Tamam" : "Bekliyor"}
                </span>
              </div>
              <div className="mt-2 text-sm text-slate-500">{item.detail}</div>
            </Link>
          ))}
        </div>
      </section>

      <section className="section-card">
        <div className="mb-4 flex flex-col gap-2 md:flex-row md:items-center md:justify-between">
          <div>
            <h3 className="text-xl font-black">Rezervasyon ve kapora durumu</h3>
            <p className="text-sm text-slate-500">Rezervasyon yoğunluğu ve kapora tamamlama oranı aynı yerde.</p>
          </div>
          <Link to={`/events/${id}/reservations`} className="btn-secondary">Rezervasyonlara git</Link>
        </div>
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-4">
          <Row label="Toplam rezervasyon" value={summary.totalReservationCount} />
          <Row label="Aktif rezervasyon" value={summary.activeReservationCount} />
          <Row label="Kapora odeyen" value={summary.paidDepositCount} />
          <Row label="Kapora bekleyen" value={summary.pendingDepositCount} />
        </div>
        <div className="mt-4 rounded-3xl bg-stone-50 p-4">
          <div className="flex items-center justify-between gap-3">
            <div>
              <div className="text-sm font-bold text-slate-700">Kapora tamamlama durumu</div>
              <div className="mt-1 text-xs text-slate-500">Toplam rezervasyonların ne kadarı kaporasını tamamladı.</div>
            </div>
            <div className="text-2xl font-black text-slate-950">%{depositCompletion}</div>
          </div>
          <div className="mt-3 h-3 overflow-hidden rounded-full bg-stone-200">
            <div className="h-full rounded-full bg-emerald-500" style={{ width: `${depositCompletion}%` }} />
          </div>
        </div>
      </section>

      <section className="section-card">
        <div className="mb-4 flex flex-col gap-2 md:flex-row md:items-end md:justify-between">
          <div>
            <h3 className="text-xl font-black">Hizli islemler</h3>
            <p className="text-sm text-slate-500">Önce para girişini, sonra gider ve rapor akışını tamamla.</p>
          </div>
          <div className="text-sm font-bold text-slate-700">
            {event.revenueModel === "CLOSED_ORGANIZATION" ? "Tek müşteri odaklı akış" : event.revenueModel === "TICKETED_EVENT" ? "Biletli etkinlik akışı" : "Karma gelir akışı"}
          </div>
        </div>
        <div className="grid grid-cols-1 gap-3 md:grid-cols-5">
          {quickActions.map((item) => (
            item.to ? (
              <Link key={item.label} to={item.to} className="rounded-3xl border border-stone-200 bg-white p-4 transition hover:-translate-y-0.5 hover:shadow-md">
                <div className="text-xs font-bold uppercase tracking-[0.18em] text-amber-700">Adim {item.step}</div>
                <div className="mt-2 font-black text-slate-950">{item.label}</div>
                <div className="mt-1 text-sm text-slate-500">{item.hint}</div>
              </Link>
            ) : (
              <button key={item.label} type="button" onClick={item.action} className="rounded-3xl border border-stone-200 bg-white p-4 text-left transition hover:-translate-y-0.5 hover:shadow-md">
                <div className="text-xs font-bold uppercase tracking-[0.18em] text-amber-700">Adim {item.step}</div>
                <div className="mt-2 font-black text-slate-950">{item.label}</div>
                <div className="mt-1 text-sm text-slate-500">{item.hint}</div>
              </button>
            )
          ))}
        </div>
      </section>

      <section className="section-card" id="revenue-section">
        <div className="mb-4 flex flex-col gap-2 md:flex-row md:items-center md:justify-between">
          <div>
            <h3 className="text-xl font-black">Gelirler / Tahsilatlar</h3>
            <p className="text-sm text-slate-500">Etkinliğe ait tüm para girişleri burada toplanır.</p>
          </div>
          <div className="text-sm font-bold text-slate-700">Kalan hedef: {formatMoney(remainingTarget)}</div>
        </div>
        <form onSubmit={saveRevenue} className="form-grid">
          <Field label="Gelir tipi"><select className="input-field" value={revenueForm.revenueType} onChange={(e) => setRevenueForm({ ...revenueForm, revenueType: e.target.value as EventRevenueType })}>{revenueTypes.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}</select></Field>
          <Field label="Tarih"><input className="input-field" type="date" value={revenueForm.transactionDate} onChange={(e) => setRevenueForm({ ...revenueForm, transactionDate: e.target.value })} required /></Field>
          <Field label="Tutar"><input className="input-field" type="number" step="0.01" min="0.01" value={revenueForm.amount} onChange={(e) => setRevenueForm({ ...revenueForm, amount: Number(e.target.value) })} required /></Field>
          <Field label="Kisi / bilet adedi"><input className="input-field" type="number" value={revenueForm.guestCount ?? ""} onChange={(e) => setRevenueForm({ ...revenueForm, guestCount: Number(e.target.value) || null })} /></Field>
          <Field label="Hesap"><select className="input-field" value={revenueForm.accountId ?? ""} onChange={(e) => setRevenueForm({ ...revenueForm, accountId: Number(e.target.value) || null })}>{accounts.map((account) => <option key={account.id} value={account.id}>{account.name}</option>)}</select></Field>
          <Field label="Odeme yontemi"><select className="input-field" value={revenueForm.paymentMethodId ?? ""} onChange={(e) => setRevenueForm({ ...revenueForm, paymentMethodId: Number(e.target.value) || null })}>{paymentMethods.map((method) => <option key={method.id} value={method.id}>{method.name}</option>)}</select></Field>
          <Field label="Gelir kategorisi"><select className="input-field" value={revenueForm.categoryId || ""} onChange={(e) => setRevenueForm({ ...revenueForm, categoryId: Number(e.target.value) })} required>{categories.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}</select></Field>
          <Field label="Gelir kanali"><select className="input-field" value={revenueForm.revenueChannelId ?? ""} onChange={(e) => setRevenueForm({ ...revenueForm, revenueChannelId: Number(e.target.value) || null })}><option value="">Yok</option>{channels.map((channel) => <option key={channel.id} value={channel.id}>{channel.name}</option>)}</select></Field>
          <Field label="Cari / muhatap"><select className="input-field" value={revenueForm.contactId ?? ""} onChange={(e) => setRevenueForm({ ...revenueForm, contactId: Number(e.target.value) || null })}><option value="">Yok</option>{contacts.map((contact) => <option key={contact.id} value={contact.id}>{contact.name}</option>)}</select></Field>
          <label className="block xl:col-span-3"><span className="field-label">Aciklama</span><input className="input-field" value={revenueForm.description ?? ""} onChange={(e) => setRevenueForm({ ...revenueForm, description: e.target.value })} /></label>
          <button disabled={savingRevenue || !revenueForm.categoryId} className="btn-primary xl:col-span-4">{savingRevenue ? "Kaydediliyor..." : "Gelir / tahsilat ekle"}</button>
        </form>
        <div className="mt-5 data-table-wrap">
          <table className="data-table">
            <thead><tr><th>Tarih</th><th>Aciklama</th><th>Kanal</th><th>Hesap</th><th>Tutar</th></tr></thead>
            <tbody>
              {revenues.length === 0 ? <tr><td colSpan={5}>Henuz gelir girilmedi.</td></tr> : revenues.map((row) => (
                <tr key={row.id}><td>{row.transactionDate}</td><td>{row.description || "-"}</td><td>{row.revenueChannelName || "-"}</td><td>{row.accountName || "-"}</td><td className="font-black text-emerald-700">{formatMoney(row.amount)}</td></tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
        <section className="section-card xl:col-span-2">
          <h3 className="mb-4 text-xl font-black">Finansal ozet</h3>
          <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
            <Metric title="Hedef ciro" value={formatMoney(event.targetRevenueAmount)} />
            <Metric title="Tahmini maliyet" value={formatMoney(summary.estimatedTotalCost)} />
            <Metric title="Hedef kar oranı" value={`%${event.targetProfitMargin}`} />
            <Metric title="Tahsil edilen" value={formatMoney(revenueTotal)} />
            <Metric title="Tuketim maliyeti" value={formatMoney(summary.totalConsumptionPlanCost)} />
            <Metric title="Tahmini kar" value={formatMoney(summary.estimatedProfit)} />
          </div>
        </section>

        <section className="section-card">
          <h3 className="mb-4 text-xl font-black">Gelir odagi</h3>
          <div className="space-y-3">
            <Row label="Beklenen kisi" value={event.expectedGuestCount} />
            <Row label="Kapasite" value={event.maxCapacity} />
            <Row label="Planlanan bilet" value={event.targetTicketCount ?? event.expectedGuestCount} />
            <Row label="Davetiye" value={event.complimentaryGuestCount ?? 0} />
            <Row label="Ana muhatap" value={primaryContactName} />
            <Row label="Kalan hedef" value={formatMoney(remainingTarget)} />
          </div>
        </section>
      </div>
    </div>
  );
}

function Metric({ title, value }: { title: string; value: string | number }) {
  return <div className="metric-card"><div className="metric-label">{title}</div><div className="metric-value">{value}</div></div>;
}

function Row({ label, value }: { label: string; value: string | number }) {
  return <div className="flex items-center justify-between rounded-2xl bg-stone-50 px-4 py-3"><span className="text-sm text-slate-500">{label}</span><strong>{value}</strong></div>;
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return <label className="block"><span className="field-label">{label}</span>{children}</label>;
}

function revenueModelLabel(value: EventItem["revenueModel"]) {
  if (value === "CLOSED_ORGANIZATION") return "Kapali organizasyon";
  if (value === "TICKETED_EVENT") return "Biletli etkinlik";
  return "Karma etkinlik";
}
