import { useEffect, useMemo, useState, type FormEvent, type ReactNode } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { contactApi } from "../api/contactApi";
import { consumptionApi } from "../api/consumptionApi";
import { costApi } from "../api/costApi";
import { eventApi } from "../api/eventApi";
import { inventoryApi } from "../api/inventoryApi";
import { pricingApi } from "../api/pricingApi";
import { staffApi } from "../api/staffApi";
import type { ApiResponse } from "../types/api";
import { resolveApiError } from "../types/api";
import type { ConsumptionPlan, ConsumptionPlanRequest } from "../types/consumption";
import type { CostCategory, CostItem, CostRequest, CostSummary } from "../types/cost";
import type { Contact } from "../types/contact";
import type { EventCreateRequest, EventItem, EventRevenueModel } from "../types/event";
import type { InventoryItem, InventoryUnit } from "../types/inventory";
import type { TicketPriceSuggestion } from "../types/pricing";
import type { Employee, EventStaffAssignment, EventStaffAssignmentRequest, ServicePayout } from "../types/staff";
import { formatMoney, pillClass, statusLabel } from "../utils";

const initialCostForm: CostRequest = {
  costCategoryId: 0,
  name: "",
  description: "",
  calculationType: "FIXED",
  unitCost: 0,
  quantity: 1,
  isEstimated: true
};

const initialConsumptionForm: ConsumptionPlanRequest = {
  inventoryItemId: 0,
  category: "",
  estimatedConsumptionPerPerson: 0,
  inputUnit: "PIECE",
  expectedGuestCount: 0,
  wastePercentage: 0,
  notes: ""
};

type TeamForm = {
  items: Array<{
    employeeId: number;
    plannedDailyCost: number;
    servicePoint: number;
    notes: string;
  }>;
};

const initialTeamForm: TeamForm = {
  items: []
};

const setupSteps = [
  {
    key: "basics",
    title: "Temel Bilgiler",
    shortTitle: "Bilgiler",
    hint: "Tarih, saat, mekân ve beklenen kişi sayısı",
  },
  {
    key: "revenue",
    title: "Gelir Planı",
    shortTitle: "Gelir",
    hint: "Kapora, bilet ve anlaşma modeli",
  },
  {
    key: "team",
    title: "Ekip",
    shortTitle: "Ekip",
    hint: "Bu etkinlikte çalışacak personel",
  },
  {
    key: "consumption",
    title: "Tüketim",
    shortTitle: "Tüketim",
    hint: "Stok kullanımı ve fire planı",
  },
  {
    key: "costs",
    title: "Maliyetler",
    shortTitle: "Maliyet",
    hint: "Sanatçı, teknik, yemek ve diğer giderler",
  },
  {
    key: "pricing",
    title: "Fiyat Kararı",
    shortTitle: "Fiyat",
    hint: "Önerilen fiyat ve nihai karar",
  },
  {
    key: "review",
    title: "Son Kontrol",
    shortTitle: "Kontrol",
    hint: "Eksikleri gör ve kurulumu tamamla",
  },
] as const;

type SetupStep = typeof setupSteps[number]["key"];

export function EventSetupPage() {
  const navigate = useNavigate();
  const { eventId } = useParams();
  const id = Number(eventId);
  const [activeStep, setActiveStep] = useState<SetupStep>("basics");
  const [event, setEvent] = useState<EventItem | null>(null);
  const [eventForm, setEventForm] = useState<EventCreateRequest | null>(null);
  const [contacts, setContacts] = useState<Contact[]>([]);
  const [costCategories, setCostCategories] = useState<CostCategory[]>([]);
  const [costs, setCosts] = useState<CostItem[]>([]);
  const [costSummary, setCostSummary] = useState<CostSummary | null>(null);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [assignments, setAssignments] = useState<EventStaffAssignment[]>([]);
  const [closingPayout, setClosingPayout] = useState<ServicePayout | null>(null);
  const [inventoryItems, setInventoryItems] = useState<InventoryItem[]>([]);
  const [consumptionPlans, setConsumptionPlans] = useState<ConsumptionPlan[]>([]);
  const [suggestions, setSuggestions] = useState<TicketPriceSuggestion[]>([]);
  const [costForm, setCostForm] = useState<CostRequest>(initialCostForm);
  const [teamForm, setTeamForm] = useState<TeamForm>(initialTeamForm);
  const [consumptionForm, setConsumptionForm] = useState<ConsumptionPlanRequest>(initialConsumptionForm);
  const [finalTicketPrice, setFinalTicketPrice] = useState(0);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  const load = async () => {
    const [
      eventRes,
      costCategoryRes,
      costRes,
      costSummaryRes,
      employeeRes,
      assignmentRes,
      payoutRes,
      inventoryRes,
      consumptionRes,
      suggestionRes,
      contactRes
    ] = await Promise.all([
      eventApi.detail(id),
      costApi.categories(),
      costApi.costs(id),
      costApi.summary(id),
      staffApi.employees(),
      staffApi.eventAssignments(id),
      staffApi.closingPayout(id),
      inventoryApi.items(),
      consumptionApi.list(id),
      pricingApi.listSuggestions(id),
      contactApi.list()
    ]);

    const eventData = (eventRes.data as ApiResponse<EventItem>).data;
    const categoryRows = (costCategoryRes.data as ApiResponse<CostCategory[]>).data;
    const costRows = (costRes.data as ApiResponse<CostItem[]>).data;
    const summaryData = (costSummaryRes.data as ApiResponse<CostSummary>).data;
    const employeeRows = (employeeRes.data as ApiResponse<Employee[]>).data;
    const assignmentRows = (assignmentRes.data as ApiResponse<EventStaffAssignment[]>).data;
    const payoutData = (payoutRes.data as ApiResponse<ServicePayout>).data;
    const inventoryRows = (inventoryRes.data as ApiResponse<InventoryItem[]>).data;
    const consumptionRows = (consumptionRes.data as ApiResponse<ConsumptionPlan[]>).data;
    const suggestionRows = (suggestionRes.data as ApiResponse<TicketPriceSuggestion[]>).data;
    const contactRows = (contactRes.data as ApiResponse<Contact[]>).data;

    const currentInventory = inventoryRows.find((item) => item.id === consumptionForm.inventoryItemId) ?? inventoryRows[0];

    setEvent(eventData);
    setEventForm(toEventForm(eventData));
    setContacts(contactRows);
    setCostCategories(categoryRows);
    setCosts(costRows);
    setCostSummary(summaryData);
    setEmployees(employeeRows);
    setAssignments(assignmentRows);
    setClosingPayout(payoutData);
    setInventoryItems(inventoryRows);
    setConsumptionPlans(consumptionRows);
    setSuggestions(suggestionRows);
    setFinalTicketPrice(Number(eventData.finalTicketPrice || 0));
    setCostForm((prev) => ({
      ...prev,
      costCategoryId: prev.costCategoryId || categoryRows[0]?.id || 0
    }));
    setConsumptionForm((prev) => ({
      ...prev,
      inventoryItemId: prev.inventoryItemId || inventoryRows[0]?.id || 0,
      inputUnit: currentInventory ? compatibleUnits(currentInventory)[0] : prev.inputUnit,
      category: prev.category || inventoryRows[0]?.category || "",
      expectedGuestCount: prev.expectedGuestCount || eventData.expectedGuestCount || 0
    }));
    setTeamForm({
      items: assignmentRows.map((row) => ({
        employeeId: row.employeeId,
        plannedDailyCost: Number(row.plannedDailyCost || 0),
        servicePoint: Number(row.servicePoint || 0),
        notes: row.notes || ""
      }))
    });
  };

  useEffect(() => {
    load().catch((err) => setError(resolveApiError(err)));
  }, [id]);

  const selectedEmployees = useMemo(
    () =>
      teamForm.items
        .map((item) => ({ ...item, employee: employees.find((employee) => employee.id === item.employeeId) }))
        .filter((item) => item.employee),
    [employees, teamForm.items]
  );
  const totalAssignmentCost = useMemo(
    () => teamForm.items.reduce((sum, item) => sum + Number(item.plannedDailyCost || 0), 0),
    [teamForm.items]
  );
  const totalAssignmentPoints = useMemo(
    () => teamForm.items.reduce((sum, item) => sum + Number(item.servicePoint || 0), 0),
    [teamForm.items]
  );
  const latestSuggestion = suggestions[0];
  const linkedPayoutAmount = closingPayout?.closingStatus === "FINALIZED" ? Number(closingPayout.totalServiceAmount || 0) : 0;
  const linkedConsumptionCost = consumptionPlans.reduce((sum, plan) => sum + Number(plan.totalCost || 0), 0);
  const selectedConsumptionItem = inventoryItems.find((item) => item.id === Number(consumptionForm.inventoryItemId)) ?? null;
  const consumptionInputUnits = selectedConsumptionItem ? compatibleUnits(selectedConsumptionItem) : [];
  const consumptionPerPersonConverted = selectedConsumptionItem
    ? convertToStockUnit(selectedConsumptionItem, consumptionForm.inputUnit, Number(consumptionForm.estimatedConsumptionPerPerson || 0))
    : 0;
  const consumptionRequiredPreview = consumptionPerPersonConverted
    * Number(consumptionForm.expectedGuestCount || event?.expectedGuestCount || 0)
    * (1 + Number(consumptionForm.wastePercentage || 0) / 100);

  const saveEventInfo = async (e: FormEvent, nextStep: SetupStep) => {
    e.preventDefault();
    if (!eventForm) return;
    setSaving(true);
    setError("");
    try {
      await eventApi.update(id, normalizeEventPayload(eventForm));
      await load();
      setActiveStep(nextStep);
    } catch (err) {
      setError(resolveApiError(err));
    } finally {
      setSaving(false);
    }
  };

  const saveCost = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError("");
    try {
      await costApi.createCost(id, {
        ...costForm,
        unitCost: Number(costForm.unitCost || 0),
        quantity: Number(costForm.quantity || 0),
        description: costForm.description || undefined
      });
      setCostForm({
        ...initialCostForm,
        costCategoryId: costCategories[0]?.id || 0
      });
      await load();
    } catch (err) {
      setError(resolveApiError(err));
    } finally {
      setSaving(false);
    }
  };

  const toggleEmployee = (employee: Employee) => {
    const exists = teamForm.items.some((item) => item.employeeId === employee.id);
    setTeamForm((prev) => ({
      ...prev,
      items: exists
        ? prev.items.filter((item) => item.employeeId !== employee.id)
        : [
            ...prev.items,
            {
              employeeId: employee.id,
              plannedDailyCost: Number(employee.defaultDailyRate || 0),
              servicePoint: Number(employee.servicePoint || 0),
              notes: ""
            }
          ]
    }));
  };

  const updateAssignment = (employeeId: number, field: "plannedDailyCost" | "servicePoint" | "notes", value: number | string) => {
    setTeamForm((prev) => ({
      ...prev,
      items: prev.items.map((item) => (item.employeeId === employeeId ? { ...item, [field]: value } : item))
    }));
  };

  const saveTeam = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError("");
    try {
      const payload: EventStaffAssignmentRequest = {
        items: teamForm.items.map((item) => ({
          employeeId: item.employeeId,
          plannedDailyCost: Number(item.plannedDailyCost || 0),
          servicePoint: Number(item.servicePoint || 0),
          notes: item.notes || null
        }))
      };
      await staffApi.saveEventAssignments(id, payload);
      await load();
      setActiveStep("consumption");
    } catch (err) {
      setError(resolveApiError(err));
    } finally {
      setSaving(false);
    }
  };

  const saveConsumption = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError("");
    try {
      await consumptionApi.create(id, {
        ...consumptionForm,
        inventoryItemId: Number(consumptionForm.inventoryItemId),
        estimatedConsumptionPerPerson: Number(consumptionForm.estimatedConsumptionPerPerson || 0),
        inputUnit: consumptionForm.inputUnit,
        expectedGuestCount: Number(consumptionForm.expectedGuestCount || event?.expectedGuestCount || 0),
        wastePercentage: Number(consumptionForm.wastePercentage || 0),
        notes: consumptionForm.notes || undefined
      });
      const firstItem = inventoryItems[0];
      setConsumptionForm({
        ...initialConsumptionForm,
        inventoryItemId: firstItem?.id || 0,
        inputUnit: firstItem ? compatibleUnits(firstItem)[0] : "PIECE",
        category: firstItem?.category || "",
        expectedGuestCount: event?.expectedGuestCount || 0
      });
      await load();
    } catch (err) {
      setError(resolveApiError(err));
    } finally {
      setSaving(false);
    }
  };

  const finalizeCosts = async () => {
    setSaving(true);
    setError("");
    try {
      await eventApi.finalizeCosts(id);
      await load();
      setActiveStep("pricing");
    } catch (err) {
      setError(resolveApiError(err));
    } finally {
      setSaving(false);
    }
  };

  const finalizeConsumption = async () => {
    setSaving(true);
    setError("");
    try {
      await eventApi.finalizeConsumption(id);
      await load();
      setActiveStep("costs");
    } catch (err) {
      setError(resolveApiError(err));
    } finally {
      setSaving(false);
    }
  };

  const createSuggestion = async () => {
    setSaving(true);
    setError("");
    try {
      await pricingApi.createSuggestion(id);
      await load();
    } catch (err) {
      setError(resolveApiError(err));
    } finally {
      setSaving(false);
    }
  };

  const saveFinalPrice = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError("");
    try {
      await pricingApi.updateFinalTicketPrice(id, Number(finalTicketPrice || 0));
      await load();
      setActiveStep("review");
    } catch (err) {
      setError(resolveApiError(err));
    } finally {
      setSaving(false);
    }
  };

  const finalizeClosedPricing = async () => {
    setSaving(true);
    setError("");
    try {
      await eventApi.finalizePricing(id);
      await load();
      setActiveStep("review");
    } catch (err) {
      setError(resolveApiError(err));
    } finally {
      setSaving(false);
    }
  };

  if (!event) {
    return <div className="section-card">Yükleniyor...</div>;
  }

  return (
    <div className="page-stack">
      <section className="rounded-[2rem] border border-stone-200 bg-white p-6 shadow-sm">
        <div className="flex flex-col gap-5 lg:flex-row lg:items-start lg:justify-between">
          <div>
            <div className="eyebrow">Etkinlik Kurulumu</div>
            <h2 className="page-title">{event.title}</h2>
            <p className="page-subtitle max-w-3xl">
              Etkinliği adım adım hazırlayın. Temel bilgiler, gelir planı, ekip, tüketim, maliyet ve fiyat kararını tek akışta tamamlayın.
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            <Link to={`/events/${id}`} className="btn-secondary">
              Etkinlik Detayı
            </Link>
            <Link to={`/events/${id}/reservations`} className="btn-secondary">
              Rezervasyonlar
            </Link>
          </div>
        </div>

        <SetupProgress
          activeStep={activeStep}
          event={event}
          costs={costs}
          consumptionPlans={consumptionPlans}
          selectedEmployeeCount={teamForm.items.length}
          suggestions={suggestions}
          onStepChange={setActiveStep}
        />

        <div className="mt-6 grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-6">
          <Metric title="Durum" value={statusLabel(event.status)} />
          <Metric title="Kurulum" value={`%${event.setupCompletionRate || 0}`} />
          <Metric title="Maliyet" value={formatMoney(costSummary?.totalEstimatedCost)} />
          <Metric title="Planlı ekip" value={event.teamAssignedCount || 0} />
          <Metric title="Ekip maliyeti" value={formatMoney(totalAssignmentCost)} />
          <Metric title="Nihai fiyat" value={formatMoney(event.finalTicketPrice)} />
        </div>
      </section>

      {error && <p className="error-box">{error}</p>}

      {activeStep === "basics" && eventForm && (
        <section className="section-card">
          <StepSectionHeader
            number="1"
            title="Temel etkinlik bilgileri"
            description="Tarih, saat, mekân ve beklenen kişi sayısı bu etkinliğin tüm operasyon planını etkiler."
          />
          <form onSubmit={(e) => saveEventInfo(e, "revenue")} className="form-grid">
            <Field label="Etkinlik adı"><input className="input-field" value={eventForm.title} onChange={(e) => setEventForm({ ...eventForm, title: e.target.value })} required /></Field>
            <Field label="Tarih"><input className="input-field" type="date" value={eventForm.eventDate} onChange={(e) => setEventForm({ ...eventForm, eventDate: e.target.value })} required /></Field>
            <Field label="Başlangıç"><input className="input-field" type="time" value={eventForm.startTime ?? ""} onChange={(e) => setEventForm({ ...eventForm, startTime: e.target.value })} /></Field>
            <Field label="Bitiş"><input className="input-field" type="time" value={eventForm.endTime ?? ""} onChange={(e) => setEventForm({ ...eventForm, endTime: e.target.value })} /></Field>
            <Field label="Mekân"><input className="input-field" value={eventForm.venueName} onChange={(e) => setEventForm({ ...eventForm, venueName: e.target.value })} required /></Field>
            <Field label="Kapasite"><input className="input-field" type="number" min="1" value={eventForm.maxCapacity} onChange={(e) => setEventForm({ ...eventForm, maxCapacity: Number(e.target.value) })} required /></Field>
            <Field label="Beklenen kişi"><input className="input-field" type="number" min="1" max={eventForm.maxCapacity} value={eventForm.expectedGuestCount} onChange={(e) => setEventForm({ ...eventForm, expectedGuestCount: Number(e.target.value) })} required /></Field>
            <label className="block xl:col-span-4"><span className="field-label">Açıklama</span><textarea className="input-field min-h-24" value={eventForm.description ?? ""} onChange={(e) => setEventForm({ ...eventForm, description: e.target.value })} /></label>
            <button className="btn-primary xl:col-span-4" disabled={saving}>Kaydet ve gelir planına geç</button>
          </form>
        </section>
      )}

      {activeStep === "revenue" && eventForm && (
        <section className="section-card">
          <StepSectionHeader
            number="2"
            title="Gelir planı ve kapora"
            description="Etkinliğin gelir modeli, kapora kuralı ve varsa ana müşteri bilgisi burada belirlenir."
          />
          <form onSubmit={(e) => saveEventInfo(e, "team")} className="form-grid">
            <Field label="Gelir modeli">
              <select className="input-field" value={eventForm.revenueModel} onChange={(e) => setEventForm({ ...eventForm, revenueModel: e.target.value as EventRevenueModel })}>
                <option value="CLOSED_ORGANIZATION">Kapalı organizasyon</option>
                <option value="TICKETED_EVENT">Biletli etkinlik</option>
                <option value="HYBRID">Karma etkinlik</option>
              </select>
            </Field>
            <Field label="Ana muhatap"><select className="input-field" value={eventForm.primaryContactId ?? ""} onChange={(e) => setEventForm({ ...eventForm, primaryContactId: Number(e.target.value) || null })}><option value="">Yok / genel satış</option>{contacts.map((contact) => <option key={contact.id} value={contact.id}>{contact.name}</option>)}</select></Field>
            <Field label="Hedef kâr (%)"><input className="input-field" type="number" min="0" step="0.01" value={eventForm.targetProfitMargin} onChange={(e) => setEventForm({ ...eventForm, targetProfitMargin: Number(e.target.value) })} required /></Field>
            {eventForm.revenueModel !== "TICKETED_EVENT" && <Field label="Anlaşma bedeli"><input className="input-field" type="number" min="0" step="0.01" value={eventForm.agreedRevenue ?? 0} onChange={(e) => setEventForm({ ...eventForm, agreedRevenue: Number(e.target.value) })} required /></Field>}
            {eventForm.revenueModel !== "CLOSED_ORGANIZATION" && <>
              <Field label="Hedef bilet adedi"><input className="input-field" type="number" min="0" value={eventForm.targetTicketCount ?? eventForm.expectedGuestCount} onChange={(e) => setEventForm({ ...eventForm, targetTicketCount: Number(e.target.value) })} /></Field>
              <Field label="Davetiye"><input className="input-field" type="number" min="0" value={eventForm.complimentaryGuestCount ?? 0} onChange={(e) => setEventForm({ ...eventForm, complimentaryGuestCount: Number(e.target.value) })} /></Field>
              <Field label="Sponsor hedefi"><input className="input-field" type="number" min="0" step="0.01" value={eventForm.sponsorRevenueTarget ?? 0} onChange={(e) => setEventForm({ ...eventForm, sponsorRevenueTarget: Number(e.target.value) })} /></Field>
            </>}
            <label className="flex items-center gap-3 rounded-2xl border border-stone-200 bg-white px-4 py-3 text-sm font-bold text-slate-700"><input type="checkbox" checked={eventForm.depositRequired} onChange={(e) => setEventForm({ ...eventForm, depositRequired: e.target.checked })} /> Kapora zorunlu</label>
            <Field label={eventForm.revenueModel === "CLOSED_ORGANIZATION" ? "Organizasyon kaporası" : "Kişi başı minimum kapora"}><input className="input-field" type="number" min="0" step="0.01" value={eventForm.minimumDepositAmount ?? 0} onChange={(e) => setEventForm({ ...eventForm, minimumDepositAmount: Number(e.target.value) })} disabled={!eventForm.depositRequired} required={eventForm.depositRequired} /></Field>
            <button className="btn-primary xl:col-span-4" disabled={saving}>Kaydet ve ekip seçimine geç</button>
          </form>
        </section>
      )}

      {activeStep === "costs" && (
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-[420px_1fr]">
          <section className="section-card">
            <div className="mb-5 flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
              <StepSectionHeader
                number="5"
                title="Maliyet planı"
                description="Sanatçı, teknik, yemek, personel ve diğer gider kalemlerini netleştirin."
              />
              <button className="btn-secondary" disabled={saving || event.costFinalized} onClick={finalizeCosts}>
                {event.costFinalized ? "Maliyet kesinleşti" : "Maliyeti kesinleştir"}
              </button>
            </div>
            <form onSubmit={saveCost} className="space-y-3">
              <Field label="Kategori">
                <select className="input-field" value={costForm.costCategoryId} onChange={(e) => setCostForm({ ...costForm, costCategoryId: Number(e.target.value) })} required>
                  {costCategories.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}
                </select>
              </Field>
              <Field label="Kalem adı"><input className="input-field" value={costForm.name} onChange={(e) => setCostForm({ ...costForm, name: e.target.value })} required /></Field>
              <Field label="Hesap tipi">
                <select className="input-field" value={costForm.calculationType} onChange={(e) => setCostForm({ ...costForm, calculationType: e.target.value as CostRequest["calculationType"] })}>
                  <option value="FIXED">Sabit</option>
                  <option value="PER_PERSON">Kişi başı</option>
                  <option value="PER_STAFF">Personel başı</option>
                  <option value="PER_UNIT">Birim bazlı</option>
                  <option value="MANUAL">Manuel</option>
                </select>
              </Field>
              <Field label="Birim maliyet"><input className="input-field" type="number" step="0.01" value={costForm.unitCost} onChange={(e) => setCostForm({ ...costForm, unitCost: Number(e.target.value) })} required /></Field>
              <Field label="Adet / miktar"><input className="input-field" type="number" step="0.01" value={costForm.quantity} onChange={(e) => setCostForm({ ...costForm, quantity: Number(e.target.value) })} required /></Field>
              <Field label="Açıklama"><input className="input-field" value={costForm.description ?? ""} onChange={(e) => setCostForm({ ...costForm, description: e.target.value })} /></Field>
              <button className="btn-primary w-full" disabled={saving || event.costFinalized}>Maliyet kaydı ekle</button>
            </form>
          </section>

          <section className="section-card">
            <div className="mb-4 flex items-center justify-between gap-3">
              <div>
                <h3 className="text-xl font-black">Girilen maliyetler</h3>
                <p className="text-sm text-slate-500">Ekip seçiminden gelen personel maliyetleri de burada görünür.</p>
              </div>
              <div className="text-sm font-bold text-slate-700">Toplam: {formatMoney(costSummary?.totalEstimatedCost)}</div>
            </div>
            {costs.length === 0 ? <div className="empty-state">Henüz maliyet kaydı yok.</div> : <div className="space-y-3">{costs.map((row) => <div key={row.id} className="rounded-2xl border border-stone-200 bg-white p-4"><div className="flex items-start justify-between gap-3"><div><div className="font-black text-slate-950">{row.name}</div><div className="text-sm text-slate-500">{row.description || row.calculationType}</div></div><div className="text-right"><div className="font-black">{formatMoney(row.totalCost)}</div><div className="text-xs text-slate-500">{row.quantity} x {formatMoney(row.unitCost)}</div></div></div></div>)}</div>}
          </section>
        </div>
      )}

      {activeStep === "team" && (
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-[460px_1fr]">
          <section className="section-card">
            <StepSectionHeader
              number="3"
              title="Etkinlik ekibi"
              description="Bu etkinlikte çalışacak personeli seçin. Günlük ücretler maliyet planına otomatik yansır."
            />
            <form onSubmit={saveTeam} className="space-y-3">
              <div className="space-y-3 rounded-2xl border border-stone-200 bg-stone-50 p-3">
                <div>
                  <div className="field-label">Sabit ekip</div>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {employees.filter((employee) => employee.employeeType === "FIXED").map((employee) => (
                      <button key={employee.id} type="button" className={chipClass(teamForm.items.some((item) => item.employeeId === employee.id))} onClick={() => toggleEmployee(employee)}>{employee.fullName}</button>
                    ))}
                  </div>
                </div>
                <div>
                  <div className="field-label">Ek ekip</div>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {employees.filter((employee) => employee.employeeType === "EXTRA").map((employee) => (
                      <button key={employee.id} type="button" className={chipClass(teamForm.items.some((item) => item.employeeId === employee.id))} onClick={() => toggleEmployee(employee)}>{employee.fullName}</button>
                    ))}
                  </div>
                </div>
              </div>
              <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                <Metric title="Seçilen personel" value={teamForm.items.length} />
                <Metric title="Planlı ekip maliyeti" value={formatMoney(totalAssignmentCost)} />
              </div>
              <button className="btn-primary w-full" disabled={saving || teamForm.items.length === 0}>Ekibi kaydet ve tüketime geç</button>
            </form>
          </section>

          <section className="section-card">
            <h3 className="mb-4 text-xl font-black">Seçilen personeller</h3>
            {selectedEmployees.length === 0 ? <div className="empty-state">Önce etkinlikte çalışacak personelleri seçin.</div> : <div className="space-y-3">{selectedEmployees.map(({ employeeId, employee, plannedDailyCost, servicePoint, notes }) => employee ? <div key={employeeId} className="rounded-2xl border border-stone-200 bg-white p-4"><div className="mb-3 flex items-start justify-between gap-3"><div><div className="font-black text-slate-950">{employee.fullName}</div><div className="text-sm text-slate-500">{employee.roleName || (employee.employeeType === "FIXED" ? "Sabit ekip" : "Ek ekip")}</div></div><span className={employee.employeeType === "FIXED" ? "status-pill bg-slate-100 text-slate-800" : "status-pill bg-amber-100 text-amber-800"}>{employee.employeeType === "FIXED" ? "Sabit" : "Ek"}</span></div><div className="grid grid-cols-1 gap-3 md:grid-cols-2"><Field label="Günlük maliyet"><input className="input-field" type="number" step="0.01" value={plannedDailyCost} onChange={(e) => updateAssignment(employeeId, "plannedDailyCost", Number(e.target.value))} /></Field><Field label="Servis puanı"><input className="input-field" type="number" step="0.01" value={servicePoint} onChange={(e) => updateAssignment(employeeId, "servicePoint", Number(e.target.value))} /></Field></div><Field label="Not"><input className="input-field" value={notes} onChange={(e) => updateAssignment(employeeId, "notes", e.target.value)} /></Field></div> : null)}</div>}
            <div className="mt-5 grid grid-cols-1 gap-3 md:grid-cols-3">
              <Metric title="Toplam maliyet" value={formatMoney(totalAssignmentCost)} />
              <Metric title="Toplam puan" value={totalAssignmentPoints} />
              <Metric title="Gerçekleşen hakediş" value={formatMoney(linkedPayoutAmount)} />
            </div>
            {assignments.length > 0 && <p className="mt-4 text-sm text-slate-500">Kayıtlı ekip bilgisi yüklendi. Değişiklik yaptıktan sonra yeniden kaydetmeniz yeterli.</p>}
          </section>
        </div>
      )}

      {activeStep === "consumption" && (
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-[420px_1fr]">
          <section className="section-card">
            <div className="mb-5 flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
              <StepSectionHeader
                number="4"
                title="Tüketim ve fire planı"
                description="Kişi başı tüketimi girin; sistem toplam ihtiyacı ve fireyi hesaplasın."
              />
              <button className="btn-secondary" disabled={saving || event.consumptionFinalized} onClick={finalizeConsumption}>
                {event.consumptionFinalized ? "Tüketim kesinleşti" : "Tüketimi kesinleştir"}
              </button>
            </div>
            <form onSubmit={saveConsumption} className="space-y-3">
              <Field label="Ürün">
                <select className="input-field" value={consumptionForm.inventoryItemId} onChange={(e) => {
                  const item = inventoryItems.find((row) => row.id === Number(e.target.value));
                  setConsumptionForm({
                    ...consumptionForm,
                    inventoryItemId: Number(e.target.value),
                    inputUnit: item ? compatibleUnits(item)[0] : consumptionForm.inputUnit,
                    category: item?.category || ""
                  });
                }}>
                  {inventoryItems.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
                </select>
              </Field>
              <Field label="Kategori"><input className="input-field" value={consumptionForm.category} onChange={(e) => setConsumptionForm({ ...consumptionForm, category: e.target.value })} /></Field>
              <Field label="Kişi başı tüketim"><input className="input-field" type="number" step="0.0001" value={consumptionForm.estimatedConsumptionPerPerson} onChange={(e) => setConsumptionForm({ ...consumptionForm, estimatedConsumptionPerPerson: Number(e.target.value) })} required /></Field>
              <Field label="Ölçü birimi">
                <select className="input-field" value={consumptionForm.inputUnit} onChange={(e) => setConsumptionForm({ ...consumptionForm, inputUnit: e.target.value as InventoryUnit })}>
                  {consumptionInputUnits.map((unit) => <option key={unit} value={unit}>{unitLabel(unit)}</option>)}
                </select>
              </Field>
              <Field label="Beklenen kişi"><input className="input-field" type="number" value={consumptionForm.expectedGuestCount ?? event.expectedGuestCount} onChange={(e) => setConsumptionForm({ ...consumptionForm, expectedGuestCount: Number(e.target.value) })} /></Field>
              <Field label="Fire yüzdesi"><input className="input-field" type="number" step="0.01" value={consumptionForm.wastePercentage} onChange={(e) => setConsumptionForm({ ...consumptionForm, wastePercentage: Number(e.target.value) })} required /></Field>
              <Field label="Not"><input className="input-field" value={consumptionForm.notes ?? ""} onChange={(e) => setConsumptionForm({ ...consumptionForm, notes: e.target.value })} /></Field>
              <div className="rounded-2xl bg-stone-50 p-4">
                <div className="field-label">Kişi başı dönüştürülen miktar</div>
                <div className="mt-1 text-lg font-black">{consumptionPerPersonConverted.toFixed(4)} {selectedConsumptionItem ? unitLabel(selectedConsumptionItem.unit) : ""}</div>
                <div className="mt-2 text-sm text-slate-500">Toplam gerekli: {consumptionRequiredPreview.toFixed(2)} {selectedConsumptionItem ? unitLabel(selectedConsumptionItem.unit) : ""}</div>
              </div>
              <button className="btn-primary w-full" disabled={saving || event.consumptionFinalized}>Tüketim kalemi ekle</button>
            </form>
          </section>

          <section className="section-card">
            <h3 className="mb-4 text-xl font-black">Planlanan tüketim kalemleri</h3>
            {consumptionPlans.length === 0 ? <div className="empty-state">Henüz tüketim planı yok.</div> : <div className="space-y-3">{consumptionPlans.map((row) => <div key={row.id} className="rounded-2xl border border-stone-200 bg-white p-4"><div className="flex items-start justify-between gap-3"><div><div className="font-black text-slate-950">{row.productName}</div><div className="text-sm text-slate-500">{row.estimatedConsumptionPerPerson} {unitLabel(row.inputUnit)} / {row.expectedGuestCount} kişi / %{row.wastePercentage} fire</div></div><div className="text-right"><div className="font-black">{formatMoney(row.totalCost)}</div><div className="text-xs text-slate-500">{row.requiredQuantity} {row.stockUnit ? unitLabel(row.stockUnit) : ""} gerekli miktar</div></div></div></div>)}</div>}
            <div className="mt-5 rounded-2xl bg-stone-50 p-4">
              <div className="field-label">Toplam tüketim maliyeti</div>
              <div className="mt-1 text-2xl font-black">{formatMoney(linkedConsumptionCost)}</div>
            </div>
          </section>
        </div>
      )}

      {activeStep === "pricing" && (
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-[1fr_420px]">
          <section className="section-card">
            <div className="mb-4">
              <h3 className="text-xl font-black">{event.revenueModel === "CLOSED_ORGANIZATION" ? "Anlaşma ve kârlılık kontrolü" : "Fiyat önerisi"}</h3>
              <p className="text-sm text-slate-500">{event.revenueModel === "CLOSED_ORGANIZATION" ? "Anlaşma bedelini toplam maliyet ve hedef kar ile karsilastirin." : "Maliyetler ve hedef kar oranina gore sistem fiyat onerir. Isterseniz kendi fiyatinizi de girebilirsiniz."}</p>
            </div>
            {(!event.costFinalized || !event.consumptionFinalized) && <p className="error-box">Fiyat önerisi icin once ekip, maliyet ve tuketim adimlarini tamamlayin.</p>}
            <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
              <Metric title="Hedef kar" value={`%${event.targetProfitMargin}`} />
              <Metric title="Toplam maliyet" value={formatMoney(costSummary?.totalEstimatedCost)} />
              <Metric title={event.revenueModel === "CLOSED_ORGANIZATION" ? "Anlaşma bedeli" : "Son oneri"} value={formatMoney(event.revenueModel === "CLOSED_ORGANIZATION" ? event.agreedRevenue : event.suggestedTicketPrice)} />
            </div>
            {event.revenueModel === "CLOSED_ORGANIZATION" ? (
              <div className="mt-5 rounded-3xl bg-amber-50 p-5">
                <div className="field-label">Beklenen sonuc</div>
                <div className="mt-2 grid grid-cols-1 gap-3 md:grid-cols-2">
                  <Metric title="Tahmini kar" value={formatMoney(Number(event.agreedRevenue || 0) - Number(costSummary?.totalEstimatedCost || 0))} />
                  <Metric title="Kâr marjı" value={`%${closedProfitMargin(event.agreedRevenue, costSummary?.totalEstimatedCost)}`} />
                </div>
              </div>
            ) : <>
              <div className="mt-4 flex flex-wrap gap-3">
                <button onClick={createSuggestion} className="btn-primary" disabled={saving || !event.costFinalized || !event.consumptionFinalized}>Fiyat önerisi uret</button>
              </div>
              {latestSuggestion && <div className="mt-4 rounded-3xl bg-amber-50 p-5"><div className="field-label">Son hesap</div><div className="mt-2 grid grid-cols-1 gap-3 md:grid-cols-3"><Metric title="Maliyet" value={formatMoney(latestSuggestion.totalEstimatedCost)} /><Metric title="Hedef gelir" value={formatMoney(latestSuggestion.targetRevenue)} /><Metric title="Oneri" value={formatMoney(latestSuggestion.suggestedTicketPrice)} /></div></div>}
              <div className="mt-5">
                <h4 className="mb-3 text-lg font-black">Oneri gecmisi</h4>
                {suggestions.length === 0 ? <div className="empty-state">Henüz fiyat önerisi oluşturulmadı.</div> : <div className="space-y-3">{suggestions.map((row) => <div key={row.id} className="rounded-2xl border border-stone-200 bg-white p-4"><div className="flex items-start justify-between gap-3"><div><div className="font-black text-slate-950">{row.createdAt}</div><div className="text-sm text-slate-500">{row.expectedGuestCount} kişi / hedef gelir {formatMoney(row.targetRevenue)}</div></div><div className="font-black">{formatMoney(row.suggestedTicketPrice)}</div></div></div>)}</div>}
              </div>
            </>}
          </section>

          <section className="section-card">
            <h3 className="mb-4 text-xl font-black">Nihai karar</h3>
            {event.revenueModel === "CLOSED_ORGANIZATION" ? (
              <button className="btn-success w-full" onClick={finalizeClosedPricing} disabled={saving || !event.costFinalized || !event.consumptionFinalized || Number(event.agreedRevenue || 0) <= 0}>Anlaşma bedelini onayla</button>
            ) : (
              <form onSubmit={saveFinalPrice} className="space-y-3">
                <Field label="Nihai bilet fiyatı">
                  <input className="input-field" type="number" min="0.01" step="0.01" value={finalTicketPrice} onChange={(e) => setFinalTicketPrice(Number(e.target.value))} required disabled={!event.costFinalized || !event.consumptionFinalized} />
                </Field>
                <button className="btn-success w-full" disabled={saving || !event.costFinalized || !event.consumptionFinalized}>Nihai fiyatı kaydet</button>
              </form>
            )}
            <div className="mt-4 rounded-2xl bg-stone-50 p-4">
              <div className="field-label">Kurulum durumu</div>
              <div className="mt-2 space-y-2 text-sm text-slate-700">
                <div className="flex items-center justify-between"><span>Ekip tamamlandı</span><span className={pillClass(event.teamConfigured ? "PAID" : "PENDING")}>{event.teamConfigured ? "Hazır" : "Eksik"}</span></div>
                <div className="flex items-center justify-between"><span>Maliyet tamamlandı</span><span className={pillClass(event.costFinalized ? "PAID" : "PENDING")}>{event.costFinalized ? "Hazır" : "Eksik"}</span></div>
                <div className="flex items-center justify-between"><span>Tüketim tamamlandı</span><span className={pillClass(event.consumptionFinalized ? "PAID" : "PENDING")}>{event.consumptionFinalized ? "Hazır" : "Eksik"}</span></div>
                <div className="flex items-center justify-between"><span>Fiyat kararı</span><span className={pillClass(event.pricingFinalized ? "PAID" : "PENDING")}>{event.pricingFinalized ? "Hazır" : "Eksik"}</span></div>
              </div>
            </div>
          </section>
        </div>
      )}

      {activeStep === "review" && (
        <section className="section-card">
          <div className="mb-5 flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
            <StepSectionHeader
              number="7"
              title="Kurulum son kontrolü"
              description="Etkinlik operasyona ve rezervasyona açılmadan önce eksik adım kalmadığından emin olun."
            />
            <span className={pillClass(event.reservationReady ? "PAID" : "PENDING")}>
              {event.reservationReady ? "Operasyona hazır" : "Eksik adım var"}
            </span>
          </div>
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-4">
            <ReviewItem title="Temel bilgiler" detail={`${event.eventDate} / ${event.venueName}`} done={Boolean(event.title && event.eventDate && event.venueName)} onClick={() => setActiveStep("basics")} />
            <ReviewItem title="Gelir ve kapora" detail={event.revenueModel === "CLOSED_ORGANIZATION" ? `Anlaşma: ${formatMoney(event.agreedRevenue)}` : `Hedef kar: %${event.targetProfitMargin}`} done={event.revenueModel !== "CLOSED_ORGANIZATION" || Number(event.agreedRevenue || 0) > 0} onClick={() => setActiveStep("revenue")} />
            <ReviewItem title="Etkinlik ekibi" detail={`${event.teamAssignedCount || 0} personel`} done={event.teamConfigured} onClick={() => setActiveStep("team")} />
            <ReviewItem title="Tüketim ve fire" detail={`${consumptionPlans.length} plan kalemi`} done={event.consumptionFinalized} onClick={() => setActiveStep("consumption")} />
            <ReviewItem title="Maliyetler" detail={formatMoney(costSummary?.totalEstimatedCost)} done={event.costFinalized} onClick={() => setActiveStep("costs")} />
            <ReviewItem title={event.revenueModel === "CLOSED_ORGANIZATION" ? "Anlaşma onayı" : "Nihai fiyat"} detail={event.revenueModel === "CLOSED_ORGANIZATION" ? formatMoney(event.agreedRevenue) : formatMoney(event.finalTicketPrice)} done={event.pricingFinalized} onClick={() => setActiveStep("pricing")} />
          </div>
          <div className="mt-6 flex flex-wrap gap-3">
            <button className="btn-primary" disabled={!event.reservationReady} onClick={() => navigate(`/events/${id}`)}>Etkinlik operasyonuna geç</button>
            <Link className="btn-secondary" to="/events">Etkinlik listesine dön</Link>
          </div>
        </section>
      )}
    </div>
  );
}

function SetupProgress({
  activeStep,
  event,
  costs,
  consumptionPlans,
  selectedEmployeeCount,
  suggestions,
  onStepChange,
}: {
  activeStep: SetupStep;
  event: EventItem;
  costs: CostItem[];
  consumptionPlans: ConsumptionPlan[];
  selectedEmployeeCount: number;
  suggestions: TicketPriceSuggestion[];
  onStepChange: (step: SetupStep) => void;
}) {
  const isStepDone = (step: SetupStep) => {
    switch (step) {
      case "basics":
        return Boolean(event.title && event.eventDate && event.venueName && event.expectedGuestCount);
      case "revenue":
        return event.revenueModel === "CLOSED_ORGANIZATION"
          ? Number(event.agreedRevenue || 0) > 0
          : Boolean(event.depositRequired || Number(event.ticketPrice || 0) >= 0);
      case "team":
        return selectedEmployeeCount > 0 || Boolean(event.teamConfigured);
      case "consumption":
        return event.consumptionFinalized || consumptionPlans.length > 0;
      case "costs":
        return event.costFinalized || costs.length > 0;
      case "pricing":
        return event.pricingFinalized || suggestions.length > 0 || Number(event.finalTicketPrice || 0) > 0;
      case "review":
        return Boolean(event.reservationReady);
      default:
        return false;
    }
  };

  return (
    <div className="mt-6">
      <div className="mb-3 flex items-center justify-between gap-3">
        <div>
          <h3 className="text-base font-black text-slate-950">Kurulum adımları</h3>
          <p className="text-sm font-semibold text-slate-500">
            Etkinliği hazırlamak için adımları soldan sağa tamamlayın.
          </p>
        </div>
        <span className={pillClass(event.reservationReady ? "PAID" : "PENDING")}>
          {event.reservationReady ? "Hazır" : "Hazırlanıyor"}
        </span>
      </div>

      <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-7">
        {setupSteps.map((step, index) => {
          const active = activeStep === step.key;
          const done = isStepDone(step.key);

          return (
            <button
              key={step.key}
              type="button"
              onClick={() => onStepChange(step.key)}
              className={
                active
                  ? "rounded-3xl bg-slate-950 p-4 text-left text-white shadow-sm"
                  : done
                    ? "rounded-3xl border border-emerald-200 bg-emerald-50 p-4 text-left text-emerald-950"
                    : "rounded-3xl border border-stone-200 bg-white p-4 text-left text-slate-700 transition hover:bg-stone-50"
              }
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-black uppercase tracking-[0.16em] opacity-70">
                  {index + 1}. adım
                </span>
                <span
                  className={
                    active
                      ? "rounded-full bg-white/15 px-2 py-1 text-[10px] font-black"
                      : done
                        ? "rounded-full bg-emerald-100 px-2 py-1 text-[10px] font-black text-emerald-700"
                        : "rounded-full bg-stone-100 px-2 py-1 text-[10px] font-black text-slate-500"
                  }
                >
                  {done ? "Tamam" : "Bekliyor"}
                </span>
              </div>

              <div className="mt-3 text-sm font-black">{step.shortTitle}</div>
              <div className={active ? "mt-1 text-xs font-semibold text-slate-300" : "mt-1 text-xs font-semibold opacity-75"}>
                {step.hint}
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}

function StepSectionHeader({
  number,
  title,
  description,
}: {
  number: string;
  title: string;
  description: string;
}) {
  return (
    <div className="flex gap-4">
      <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-orange-100 text-sm font-black text-orange-700">
        {number}
      </div>
      <div>
        <h3 className="text-xl font-black text-slate-950">{title}</h3>
        <p className="mt-1 text-sm font-semibold text-slate-500">{description}</p>
      </div>
    </div>
  );
}

function Metric({ title, value }: { title: string; value: string | number }) {
  return <div className="metric-card"><div className="metric-label">{title}</div><div className="metric-value">{value}</div></div>;
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return <label className="block"><span className="field-label">{label}</span>{children}</label>;
}

function ReviewItem({ title, detail, done, onClick }: { title: string; detail: string; done: boolean; onClick: () => void }) {
  return <button type="button" onClick={onClick} className="rounded-3xl border border-stone-200 bg-white p-4 text-left transition hover:-translate-y-0.5 hover:shadow-md"><div className="flex items-center justify-between gap-3"><strong>{title}</strong><span className={pillClass(done ? "PAID" : "PENDING")}>{done ? "Hazır" : "Eksik"}</span></div><div className="mt-2 text-sm text-slate-500">{detail}</div></button>;
}

function normalizeEventPayload(form: EventCreateRequest): EventCreateRequest {
  return {
    ...form,
    startTime: form.startTime || null,
    endTime: form.endTime || null,
    primaryContactId: form.primaryContactId || null,
    agreedRevenue: form.revenueModel !== "TICKETED_EVENT" ? Number(form.agreedRevenue || 0) : 0,
    targetTicketCount: form.revenueModel !== "CLOSED_ORGANIZATION" ? Number(form.targetTicketCount || form.expectedGuestCount) : 0,
    complimentaryGuestCount: form.revenueModel !== "CLOSED_ORGANIZATION" ? Number(form.complimentaryGuestCount || 0) : 0,
    sponsorRevenueTarget: form.revenueModel !== "CLOSED_ORGANIZATION" ? Number(form.sponsorRevenueTarget || 0) : 0,
    minimumDepositAmount: form.depositRequired ? Number(form.minimumDepositAmount || 0) : null
  };
}

function toEventForm(event: EventItem): EventCreateRequest {
  return {
    title: event.title,
    description: event.description || "",
    eventDate: event.eventDate,
    startTime: event.startTime || "",
    endTime: event.endTime || "",
    venueName: event.venueName,
    maxCapacity: event.maxCapacity,
    expectedGuestCount: event.expectedGuestCount,
    targetProfitMargin: event.targetProfitMargin,
    revenueModel: event.revenueModel,
    primaryContactId: event.primaryContactId ?? null,
    agreedRevenue: event.agreedRevenue ?? 0,
    ticketPrice: event.ticketPrice ?? 0,
    targetTicketCount: event.targetTicketCount ?? event.expectedGuestCount,
    complimentaryGuestCount: event.complimentaryGuestCount ?? 0,
    sponsorRevenueTarget: event.sponsorRevenueTarget ?? 0,
    targetRevenueAmount: event.targetRevenueAmount ?? 0,
    targetProfitAmount: event.targetProfitAmount ?? 0,
    depositRequired: event.depositRequired,
    minimumDepositAmount: event.minimumDepositAmount ?? 0
  };
}

function closedProfitMargin(revenue?: number | null, cost?: number | null) {
  const amount = Number(revenue || 0);
  if (amount <= 0) return "0.0";
  return (((amount - Number(cost || 0)) / amount) * 100).toFixed(1);
}

function chipClass(active: boolean) {
  return active
    ? "rounded-2xl bg-slate-950 px-3 py-2 text-sm font-bold text-white"
    : "rounded-2xl border border-stone-200 bg-white px-3 py-2 text-sm font-bold text-slate-700";
}

function compatibleUnits(item?: InventoryItem | null): InventoryUnit[] {
  if (!item) {
    return ["PIECE"];
  }
  switch (item.unit) {
    case "BOTTLE":
      return ["BOTTLE", "MILLILITER", "LITER"];
    case "MILLILITER":
      return ["MILLILITER", "LITER"];
    case "LITER":
      return ["LITER", "MILLILITER"];
    case "GRAM":
      return ["GRAM", "KILOGRAM"];
    case "KILOGRAM":
      return ["KILOGRAM", "GRAM"];
    case "PIECE":
      return ["PIECE"];
    default:
      return [item.unit];
  }
}

function convertToStockUnit(item: InventoryItem, inputUnit: InventoryUnit, amount: number) {
  if (item.unit === inputUnit) {
    return amount;
  }

  if (item.unit === "BOTTLE") {
    const volume = Number(item.bottleVolumeMl || 0);
    if (volume <= 0) {
      return 0;
    }
    if (inputUnit === "MILLILITER") return amount / volume;
    if (inputUnit === "LITER") return (amount * 1000) / volume;
  }

  if (item.unit === "MILLILITER" && inputUnit === "LITER") return amount * 1000;
  if (item.unit === "LITER" && inputUnit === "MILLILITER") return amount / 1000;
  if (item.unit === "GRAM" && inputUnit === "KILOGRAM") return amount * 1000;
  if (item.unit === "KILOGRAM" && inputUnit === "GRAM") return amount / 1000;

  return amount;
}

function unitLabel(unit: InventoryUnit) {
  switch (unit) {
    case "BOTTLE":
      return "Şişe";
    case "MILLILITER":
      return "ml";
    case "GRAM":
      return "gr";
    case "PIECE":
      return "Adet";
    case "LITER":
      return "Litre";
    case "KILOGRAM":
      return "Kg";
    default:
      return unit;
  }
}
