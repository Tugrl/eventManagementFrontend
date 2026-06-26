import { useEffect, useMemo, useState, type FormEvent, type ReactNode } from "react";
import { Link, useParams } from "react-router-dom";
import { contactApi } from "../api/contactApi";
import { costApi } from "../api/costApi";
import { financeApi } from "../api/financeApi";
import { inventoryApi } from "../api/inventoryApi";
import { reportApi } from "../api/reportApi";
import { staffApi } from "../api/staffApi";
import type { ApiResponse } from "../types/api";
import { resolveApiError } from "../types/api";
import type { Contact } from "../types/contact";
import type { CostCategory, EventCostRealization, EventCostRealizationCreateRequest } from "../types/cost";
import type { FinancialAccount, FinancialCategory, PaymentMethod } from "../types/finance";
import type { EventInventoryReconciliation, InventoryItem, InventoryUnit } from "../types/inventory";
import type { ServicePayout, ServicePayoutItem } from "../types/staff";
import { formatMoney, pillClass } from "../utils";

type ClosingReport = {
  id: number;
  actualGuestCount: number;
  finalTicketPrice: number;
  grossTicketPotential: number;
  collectedPaymentAmount: number;
  remainingReceivableAmount: number;
  actualTotalRevenue: number;
  actualTotalCost: number;
  actualProfit: number;
  estimatedTotalRevenue: number;
  estimatedTotalCost: number;
  estimatedProfit: number;
  profitDifference: number;
  collectedRevenueAmount?: number;
  openReceivableAmount?: number;
  totalAccruedRevenueAmount?: number;
  paidCostAmount?: number;
  openPayableAmount?: number;
  totalAccruedCostAmount?: number;
  cashBasisProfit?: number;
  accrualBasisProfit?: number;
  servicePayoutTotal?: number;
  servicePayoutPaidAmount?: number;
  servicePayoutRemainingAmount?: number;
  servicePayoutDocumentBackedAmount?: number;
  servicePayoutOpenDocumentCount?: number;
  servicePayoutSettledDocumentCount?: number;
  notes?: string;
  updatedAt?: string;
};

const today = () => new Date().toISOString().slice(0, 10);

export function ClosingReportPage() {
  const { eventId } = useParams();
  const id = Number(eventId);
  const [report, setReport] = useState<ClosingReport | null>(null);
  const [costs, setCosts] = useState<EventCostRealization[]>([]);
  const [inventoryRows, setInventoryRows] = useState<EventInventoryReconciliation[]>([]);
  const [inventoryItems, setInventoryItems] = useState<InventoryItem[]>([]);
  const [newInventoryItemId, setNewInventoryItemId] = useState(0);
  const [costCategories, setCostCategories] = useState<CostCategory[]>([]);
  const [accounts, setAccounts] = useState<FinancialAccount[]>([]);
  const [paymentMethods, setPaymentMethods] = useState<PaymentMethod[]>([]);
  const [expenseCategories, setExpenseCategories] = useState<FinancialCategory[]>([]);
  const [contacts, setContacts] = useState<Contact[]>([]);
  const [servicePayout, setServicePayout] = useState<ServicePayout | null>(null);
  const [notes, setNotes] = useState("");
  const [newCost, setNewCost] = useState<EventCostRealizationCreateRequest>({ costCategoryId: 0, name: "", actualUnitCost: 0, actualQuantity: 1, notes: "" });
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const load = async () => {
    const [costRes, inventoryRes, itemRes, categoryRes, accountRes, paymentRes, financeCategoryRes, contactRes, servicePayoutRes] = await Promise.all([
      costApi.closingCosts(id),
      inventoryApi.closingInventory(id),
      inventoryApi.items(),
      costApi.categories(),
      financeApi.accounts(),
      financeApi.paymentMethods(),
      financeApi.categories("EXPENSE"),
      contactApi.list(),
      staffApi.closingPayout(id)
    ]);
    const accountRows = (accountRes.data as ApiResponse<FinancialAccount[]>).data;
    const paymentRows = (paymentRes.data as ApiResponse<PaymentMethod[]>).data;
    const financeCategoryRows = (financeCategoryRes.data as ApiResponse<FinancialCategory[]>).data;
    const costRows = (costRes.data as ApiResponse<EventCostRealization[]>).data.map((row) => ({
      ...row,
      accountId: row.accountId ?? accountRows[0]?.id ?? null,
      paymentMethodId: row.paymentMethodId ?? paymentRows[0]?.id ?? null,
      financialCategoryId: row.financialCategoryId ?? financeCategoryRows[0]?.id ?? null,
      transactionDate: row.transactionDate ?? today()
    }));
    const categoryRows = (categoryRes.data as ApiResponse<CostCategory[]>).data;
    const itemRows = (itemRes.data as ApiResponse<InventoryItem[]>).data;
    const inventoryData = (inventoryRes.data as ApiResponse<EventInventoryReconciliation[]>).data;
    const payoutData = (servicePayoutRes.data as ApiResponse<ServicePayout>).data;
    setCosts(costRows);
    setInventoryRows(inventoryData);
    setInventoryItems(itemRows);
    setServicePayout({
      ...payoutData,
      accountId: payoutData.accountId ?? accountRows[0]?.id ?? null,
      paymentMethodId: payoutData.paymentMethodId ?? paymentRows[0]?.id ?? null,
      categoryId: payoutData.categoryId ?? financeCategoryRows[0]?.id ?? null,
      paymentDate: payoutData.paymentDate ?? today()
    });
    setNewInventoryItemId((current) => {
      const available = itemRows.filter((item) => !inventoryData.some((row) => row.inventoryItemId === item.id));
      return available.some((item) => item.id === current) ? current : available[0]?.id || 0;
    });
    setCostCategories(categoryRows);
    setAccounts(accountRows);
    setPaymentMethods(paymentRows);
    setExpenseCategories(financeCategoryRows);
    setContacts((contactRes.data as ApiResponse<Contact[]>).data);
    setNewCost((prev) => ({ ...prev, costCategoryId: prev.costCategoryId || categoryRows[0]?.id || 0 }));
    await loadReport();
  };

  const loadReport = async () => {
    try {
      const response = await reportApi.closingReport(id);
      const data = (response.data as ApiResponse<ClosingReport>).data;
      setReport(data);
      setNotes(data.notes || "");
    } catch {
      setReport(null);
    }
  };

  useEffect(() => {
    load().catch((err) => setError(resolveApiError(err)));
  }, [id]);

  const estimatedTotal = useMemo(() => costs.reduce((sum, row) => sum + Number(row.estimatedTotalCost || 0), 0), [costs]);
  const actualTotal = useMemo(() => costs.filter((row) => row.verificationStatus !== "NOT_INCURRED").reduce((sum, row) => sum + Number(row.actualTotalCost || 0), 0), [costs]);
  const actualTotalWithService = actualTotal + (servicePayout?.closingStatus === "FINALIZED" ? Number(servicePayout.totalServiceAmount || 0) : 0);
  const pendingCount = costs.filter((row) => row.verificationStatus === "PENDING").length;
  const allFinalized = costs.length > 0 && costs.every((row) => row.finalized);
  const inventoryPendingCount = inventoryRows.filter((row) => row.status === "PENDING").length;
  const inventoryFinalized = inventoryRows.length === 0 || inventoryRows.every((row) => row.finalized);
  const servicePayoutClosed = servicePayout?.closingStatus === "FINALIZED" || servicePayout?.closingStatus === "SKIPPED";
  const servicePayoutPreview = useMemo(() => distributeServicePayout(servicePayout), [servicePayout]);
  const servicePayoutDisplayItems = useMemo(() => {
    if (!servicePayout) return [];
    const hasDocumentData = servicePayout.items.some((item) => Boolean(
      item.financeDocumentId ||
      item.paymentSettlementId ||
      item.paymentTransactionId ||
      item.contactMovementId ||
      item.contactId ||
      item.contactName ||
      item.documentStatus ||
      item.paidAmount != null ||
      item.remainingAmount != null ||
      item.documentCreated
    ));
    if (!hasDocumentData) return servicePayoutPreview;
    return servicePayout.items.map((item) => ({
      ...item,
      payoutAmount: item.payoutAmount ?? (Number(item.paidAmount || 0) + Number(item.remainingAmount || 0))
    }));
  }, [servicePayout, servicePayoutPreview]);
  const servicePayoutTotal = report?.servicePayoutTotal ?? Number(servicePayout?.totalServiceAmount || 0);
  const servicePayoutPaidAmount = report?.servicePayoutPaidAmount ?? (servicePayout?.paymentStatus === "PAID" ? servicePayoutTotal : 0);
  const servicePayoutRemainingAmount = report?.servicePayoutRemainingAmount ?? Math.max(0, servicePayoutTotal - servicePayoutPaidAmount);
  const servicePayoutOpenDocumentCount = report?.servicePayoutOpenDocumentCount ?? servicePayoutDisplayItems.filter((item) => {
    if (!item.financeDocumentId) return false;
    const status = (item.documentStatus || "").toUpperCase();
    return status === "OPEN" || status === "PARTIALLY_SETTLED" || Number(item.remainingAmount || 0) > 0;
  }).length;
  const servicePayoutSettledDocumentCount = report?.servicePayoutSettledDocumentCount ?? servicePayoutDisplayItems.filter((item) => {
    if (!item.financeDocumentId) return false;
    const status = (item.documentStatus || "").toUpperCase();
    return status === "SETTLED" || (Number(item.remainingAmount || 0) <= 0 && Boolean(item.paymentSettlementId || item.paymentTransactionId));
  }).length;
  const collectedRevenueAmount = report?.collectedRevenueAmount ?? report?.actualTotalRevenue ?? 0;
  const openReceivableAmount = report?.openReceivableAmount ?? Math.max(0, Number(report?.grossTicketPotential || 0) - Number(collectedRevenueAmount || 0));
  const totalAccruedRevenueAmount = report?.totalAccruedRevenueAmount ?? report?.actualTotalRevenue ?? collectedRevenueAmount;
  const paidCostAmount = report?.paidCostAmount ?? report?.actualTotalCost ?? 0;
  const openPayableAmount = report?.openPayableAmount ?? 0;
  const totalAccruedCostAmount = report?.totalAccruedCostAmount ?? report?.actualTotalCost ?? paidCostAmount;
  const cashBasisProfit = report?.cashBasisProfit ?? Number(collectedRevenueAmount || 0) - Number(paidCostAmount || 0);
  const accrualBasisProfit = report?.accrualBasisProfit ?? Number(totalAccruedRevenueAmount || 0) - Number(totalAccruedCostAmount || 0);
  const cashProfitTone = cashBasisProfit < 0 ? "text-rose-700" : "text-emerald-700";
  const accrualProfitTone = accrualBasisProfit < 0 ? "text-rose-700" : "text-emerald-700";
  const reportReady = inventoryFinalized && allFinalized && servicePayoutClosed;
  const reportStatus = report ? "Rapor oluşturuldu" : reportReady ? "Rapor hazır" : "Eksikler var";

  const closingSteps = [
    {
      title: "Stok ve fire",
      description: inventoryRows.length === 0
        ? "Stoklu tüketim planı yok"
        : inventoryFinalized
          ? "Kontrol tamamlandı"
          : `${inventoryPendingCount} ürün bekliyor`,
      done: inventoryFinalized,
    },
    {
      title: "Giderler",
      description: allFinalized
        ? "Giderler kesinleşti"
        : `${pendingCount} kalem bekliyor`,
      done: allFinalized,
    },
    {
      title: "Servis hakedişi",
      description: servicePayout?.closingStatus === "SKIPPED"
        ? "Servis yok"
        : servicePayoutClosed
          ? "Hakediş kesinleşti"
          : "Doğrulama bekliyor",
      done: servicePayoutClosed,
    },
    {
      title: "Kapanış raporu",
      description: reportStatus,
      done: Boolean(report),
    },
  ];

  const updateInventoryLocal = (rowId: number, patch: Partial<EventInventoryReconciliation>) => {
    setInventoryRows((rows) => rows.map((row) => row.id === rowId ? { ...row, ...patch } : row));
  };

  const saveInventoryRow = async (row: EventInventoryReconciliation) => {
    setLoading(true);
    setError("");
    try {
      await inventoryApi.updateClosingInventoryItem(id, row.id, {
        inputUnit: row.inputUnit,
        actualConsumption: Number(row.actualConsumptionInput || 0),
        manualWaste: Number(row.manualWasteInput || 0),
        actualGuestCount: Number(row.actualGuestCount || 1),
        usageDate: row.usageDate,
        status: row.status,
        notes: row.notes || null
      });
      await load();
    } catch (err) {
      setError(resolveApiError(err));
    } finally {
      setLoading(false);
    }
  };

  const addInventoryRow = async () => {
    if (!newInventoryItemId) return;
    setLoading(true);
    setError("");
    try {
      await inventoryApi.createClosingInventoryItem(id, newInventoryItemId);
      await load();
    } catch (err) {
      setError(resolveApiError(err));
    } finally {
      setLoading(false);
    }
  };

  const finalizeInventory = async () => {
    setLoading(true);
    setError("");
    try {
      await inventoryApi.finalizeClosingInventory(id);
      await load();
    } catch (err) {
      setError(resolveApiError(err));
    } finally {
      setLoading(false);
    }
  };

  const updateLocal = (costId: number, patch: Partial<EventCostRealization>) => {
    setCosts((rows) => rows.map((row) => {
      if (row.id !== costId) return row;
      const next = { ...row, ...patch };
      return { ...next, actualTotalCost: next.verificationStatus === "NOT_INCURRED" ? 0 : Number(next.actualUnitCost || 0) * Number(next.actualQuantity || 0) };
    }));
  };

  const saveCost = async (row: EventCostRealization) => {
    setLoading(true);
    setError("");
    try {
      await costApi.updateClosingCost(id, row.id, {
        verificationStatus: row.verificationStatus,
        paymentStatus: row.paymentStatus,
        actualUnitCost: Number(row.actualUnitCost || 0),
        actualQuantity: Number(row.actualQuantity || 0),
        accountId: row.paymentStatus === "PAID" ? row.accountId : null,
        paymentMethodId: row.paymentStatus === "PAID" ? row.paymentMethodId : null,
        financialCategoryId: row.paymentStatus === "PAID" ? row.financialCategoryId : null,
        contactId: row.contactId || null,
        transactionDate: row.transactionDate || today(),
        notes: row.notes || null
      });
      await load();
    } catch (err) {
      setError(resolveApiError(err));
    } finally {
      setLoading(false);
    }
  };

  const createUnexpectedCost = async (e: FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError("");
    try {
      await costApi.createClosingCost(id, { ...newCost, actualUnitCost: Number(newCost.actualUnitCost), actualQuantity: Number(newCost.actualQuantity), notes: newCost.notes || null });
      setNewCost({ costCategoryId: costCategories[0]?.id || 0, name: "", actualUnitCost: 0, actualQuantity: 1, notes: "" });
      await load();
    } catch (err) {
      setError(resolveApiError(err));
    } finally {
      setLoading(false);
    }
  };

  const finalizeCosts = async () => {
    setLoading(true);
    setError("");
    try {
      await costApi.finalizeClosingCosts(id);
      await load();
    } catch (err) {
      setError(resolveApiError(err));
    } finally {
      setLoading(false);
    }
  };

  const saveServicePayout = async () => {
    if (!servicePayout) return;
    setLoading(true);
    setError("");
    try {
      await staffApi.saveClosingPayout(id, {
        totalServiceAmount: Number(servicePayout.totalServiceAmount || 0),
        payoutDate: servicePayout.payoutDate || today(),
        paymentStatus: servicePayout.paymentStatus,
        accountId: servicePayout.paymentStatus === "PAID" ? servicePayout.accountId : null,
        paymentMethodId: servicePayout.paymentStatus === "PAID" ? servicePayout.paymentMethodId : null,
        categoryId: servicePayout.totalServiceAmount > 0 ? servicePayout.categoryId : null,
        paymentDate: servicePayout.paymentStatus === "PAID" ? servicePayout.paymentDate : null,
        notes: servicePayout.notes || null
      });
      await load();
    } catch (err) {
      setError(resolveApiError(err));
    } finally {
      setLoading(false);
    }
  };

  const finalizeServicePayout = async () => {
    if (!servicePayout) return;
    setLoading(true);
    setError("");
    try {
      await staffApi.saveClosingPayout(id, {
        totalServiceAmount: Number(servicePayout.totalServiceAmount || 0),
        payoutDate: servicePayout.payoutDate || today(),
        paymentStatus: servicePayout.paymentStatus,
        accountId: servicePayout.paymentStatus === "PAID" ? servicePayout.accountId : null,
        paymentMethodId: servicePayout.paymentStatus === "PAID" ? servicePayout.paymentMethodId : null,
        categoryId: servicePayout.totalServiceAmount > 0 ? servicePayout.categoryId : null,
        paymentDate: servicePayout.paymentStatus === "PAID" ? servicePayout.paymentDate : null,
        notes: servicePayout.notes || null
      });
      await staffApi.finalizeClosingPayout(id);
      await load();
    } catch (err) {
      setError(resolveApiError(err));
    } finally {
      setLoading(false);
    }
  };

  const payServicePayout = async () => {
    if (!servicePayout?.accountId || !servicePayout.categoryId || !servicePayout.paymentDate) return;
    setLoading(true);
    setError("");
    try {
      await staffApi.payClosingPayout(id, {
        accountId: servicePayout.accountId,
        paymentMethodId: servicePayout.paymentMethodId,
        categoryId: servicePayout.categoryId,
        paymentDate: servicePayout.paymentDate
      });
      await load();
    } catch (err) {
      setError(resolveApiError(err));
    } finally {
      setLoading(false);
    }
  };

  const submitReport = async (e: FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError("");
    try {
      if (report) await reportApi.updateClosingReport(id, { notes });
      else await reportApi.createClosingReport(id, { notes });
      await loadReport();
    } catch (err) {
      setError(resolveApiError(err));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="page-stack">
      <div className="rounded-[2rem] border border-stone-200 bg-white p-6 shadow-sm">
        <div className="flex flex-col gap-5 lg:flex-row lg:items-start lg:justify-between">
          <div>
            <div className="eyebrow">Etkinlik Kapanışı</div>
            <h2 className="page-title">Gün sonu kapatma akışı</h2>
            <p className="page-subtitle max-w-3xl">
              Stok, gider, servis hakedişi ve finans durumunu kontrol ederek etkinliğin kapanış raporunu tamamlayın.
            </p>
          </div>

          <div className="flex flex-col gap-2 sm:flex-row">
            <Link to={`/events/${id}`} className="btn-secondary">
              Etkinlik detayına dön
            </Link>
            {report && (
              <Link to="/reports" className="btn-primary">
                Gün Sonu Raporuna Git
              </Link>
            )}
          </div>
        </div>

        <ClosingProgress steps={closingSteps} />

        <div className="mt-6 grid grid-cols-1 gap-4 md:grid-cols-4">
          <Metric title="Tahmini maliyet" value={formatMoney(estimatedTotal)} />
          <Metric title="Gerçekleşen maliyet" value={formatMoney(actualTotalWithService)} />
          <Metric title="Maliyet farkı" value={formatMoney(actualTotalWithService - estimatedTotal)} />
          <Metric title="Bekleyen kalem" value={pendingCount} />
        </div>
      </div>

      {error && <p className="error-box">{error}</p>}

      <section className="section-card">
        <StepHeader
          number="1"
          title="Stok ve fire kontrolü"
          description="Gerçek tüketimi girin. Şişeli ürünlerde stoktan düşülecek miktar ve fire otomatik hesaplanır."
          status={inventoryFinalized ? "Tamamlandı" : `${inventoryPendingCount} ürün bekliyor`}
          done={inventoryFinalized}
        />

        {inventoryRows.length === 0 ? <div className="empty-state">Bu etkinlik için stoklu tüketim planı yok.</div> : <div className="space-y-4">
          {inventoryRows.map((row) => {
            const item = inventoryItems.find((candidate) => candidate.id === row.inventoryItemId);
            const preview = closingInventoryPreview(row, item);
            return <div key={row.id} className="rounded-3xl border border-stone-200 bg-white p-5">
              <div className="mb-4 flex flex-col gap-2 md:flex-row md:items-start md:justify-between">
                <div><div className="font-black text-slate-950">{row.itemName}</div><div className="text-sm text-slate-500">Planlanan: {row.plannedQuantity} {unitLabel(row.stockUnit)} / Daha önce düşülen: {row.previouslyProcessedQuantity} {unitLabel(row.stockUnit)}</div></div>
                <span className={pillClass(row.finalized ? "PAID" : row.status === "VERIFIED" ? "ACTIVE" : "PENDING")}>{row.finalized ? "Kilitli" : row.status === "VERIFIED" ? "Doğrulandı" : "Bekliyor"}</span>
              </div>
              <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-4">
                <Field label="Giriş birimi"><select className="input-field" value={row.inputUnit} disabled={row.finalized} onChange={(e) => updateInventoryLocal(row.id, { inputUnit: e.target.value as InventoryUnit })}>{compatibleClosingUnits(row.stockUnit).map((unit) => <option key={unit} value={unit}>{unitLabel(unit)}</option>)}</select></Field>
                <Field label="Gerçek tüketim"><input className="input-field" type="number" min="0" step={row.inputUnit === "BOTTLE" ? "1" : "0.0001"} value={row.actualConsumptionInput} disabled={row.finalized} onChange={(e) => updateInventoryLocal(row.id, { actualConsumptionInput: Number(e.target.value) })} /></Field>
                <Field label="Manuel fire"><input className="input-field" type="number" min="0" step={row.inputUnit === "BOTTLE" ? "1" : "0.0001"} value={row.manualWasteInput} disabled={row.finalized} onChange={(e) => updateInventoryLocal(row.id, { manualWasteInput: Number(e.target.value) })} /></Field>
                <Field label="Kişi sayısı"><input className="input-field" type="number" min="1" value={row.actualGuestCount} disabled={row.finalized} onChange={(e) => updateInventoryLocal(row.id, { actualGuestCount: Number(e.target.value) })} /></Field>
                <Field label="Kullanım tarihi"><input className="input-field" type="date" value={row.usageDate} disabled={row.finalized} onChange={(e) => updateInventoryLocal(row.id, { usageDate: e.target.value })} /></Field>
                <Field label="Durum"><select className="input-field" value={row.status} disabled={row.finalized} onChange={(e) => updateInventoryLocal(row.id, { status: e.target.value as EventInventoryReconciliation["status"] })}><option value="PENDING">Bekliyor</option><option value="VERIFIED">Doğrulandı</option></select></Field>
                <Field label="Stoktan düşecek"><div className="input-field font-black">{preview.deducted.toFixed(4)} {unitLabel(row.stockUnit)}</div></Field>
                <Field label="Otomatik fire"><div className="input-field font-black">{preview.autoWasteMl.toFixed(2)} ml</div></Field>
                <label className="block md:col-span-2 xl:col-span-4"><span className="field-label">Not</span><input className="input-field" value={row.notes ?? ""} disabled={row.finalized} onChange={(e) => updateInventoryLocal(row.id, { notes: e.target.value })} /></label>
              </div>
              <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-3"><MiniValue label="Stok maliyeti" value={formatMoney(preview.deducted * Number(row.unitCost || 0))} /><MiniValue label="Mevcut stok" value={`${item?.currentQuantity ?? "-"} ${unitLabel(row.stockUnit)}`} /><MiniValue label="Net stok hareketi" value={`${(preview.deducted - Number(row.previouslyProcessedQuantity || 0)).toFixed(4)} ${unitLabel(row.stockUnit)}`} /></div>
              {!row.finalized && <button className="btn-secondary mt-4" disabled={loading} onClick={() => saveInventoryRow(row)}>Bu ürünü kaydet</button>}
            </div>;
          })}
        </div>}

        {!inventoryFinalized && <div className="mt-6 flex flex-col gap-3 border-t border-stone-200 pt-5 md:flex-row md:items-end">
          <Field label="Plan dışı stok ürünü"><select className="input-field min-w-64" value={newInventoryItemId || ""} onChange={(e) => setNewInventoryItemId(Number(e.target.value))}>{inventoryItems.filter((item) => !inventoryRows.some((row) => row.inventoryItemId === item.id)).map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></Field>
          <button className="btn-secondary" type="button" disabled={loading || !newInventoryItemId || inventoryRows.some((row) => row.inventoryItemId === newInventoryItemId)} onClick={addInventoryRow}>Ürünü kapanışa ekle</button>
        </div>}

        {inventoryRows.length > 0 && <button className="btn-success mt-6 w-full" disabled={loading || inventoryFinalized || inventoryPendingCount > 0} onClick={finalizeInventory}>Stok ve fireyi onayla, stoktan düş</button>}
      </section>

      <section className="section-card">
        <StepHeader
          number="2"
          title="Gider kontrolü"
          description="Planlanan giderleri gerçek tutarlarla karşılaştırın, ödenen ve bekleyen giderleri netleştirin."
          status={allFinalized ? "Tamamlandı" : `${pendingCount} kalem bekliyor`}
          done={allFinalized}
        />

        <div className="space-y-4">
          {costs.map((row) => (
            <div key={row.id} className="rounded-3xl border border-stone-200 bg-white p-5">
              <div className="mb-4 flex flex-col gap-2 md:flex-row md:items-start md:justify-between">
                <div><div className="font-black text-slate-950">{row.name}</div><div className="text-sm text-slate-500">Tahmin: {row.estimatedQuantity} x {formatMoney(row.estimatedUnitCost)} = {formatMoney(row.estimatedTotalCost)}</div></div>
                <span className={pillClass(row.finalized ? "PAID" : row.verificationStatus === "PENDING" ? "PENDING" : "ACTIVE")}>{verificationLabel(row.verificationStatus)}</span>
              </div>
              <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-4">
                <Field label="Doğrulama"><select className="input-field" value={row.verificationStatus} disabled={row.finalized || row.paymentStatus === "STOCK"} onChange={(e) => updateLocal(row.id, { verificationStatus: e.target.value as EventCostRealization["verificationStatus"] })}><option value="PENDING">Bekliyor</option><option value="CONFIRMED">Tahmin doğru</option><option value="ADJUSTED">Düzeltildi</option><option value="NOT_INCURRED">Gerçekleşmedi</option></select></Field>
                <Field label="Gerçek birim fiyat"><input className="input-field" type="number" min="0" step="0.01" value={row.actualUnitCost} disabled={row.finalized || row.paymentStatus === "STOCK" || row.verificationStatus === "NOT_INCURRED"} onChange={(e) => updateLocal(row.id, { actualUnitCost: Number(e.target.value) })} /></Field>
                <Field label="Gerçek miktar"><input className="input-field" type="number" min="0" step="0.01" value={row.actualQuantity} disabled={row.finalized || row.paymentStatus === "STOCK" || row.verificationStatus === "NOT_INCURRED"} onChange={(e) => updateLocal(row.id, { actualQuantity: Number(e.target.value) })} /></Field>
                <Field label="Gerçek toplam"><div className="input-field font-black">{formatMoney(row.verificationStatus === "NOT_INCURRED" ? 0 : row.actualTotalCost)}</div></Field>
                {row.verificationStatus !== "NOT_INCURRED" && <>
                  <Field label="Ödeme durumu"><select className="input-field" value={row.paymentStatus} disabled={row.finalized || row.paymentStatus === "STOCK" || Boolean(row.financialTransactionId)} onChange={(e) => updateLocal(row.id, { paymentStatus: e.target.value as EventCostRealization["paymentStatus"] })}><option value="UNPAID">Ödenmedi</option><option value="PAID">Ödendi</option><option value="STOCK">Stoktan karşılandı</option></select></Field>
                  <Field label="Cari / tedarikçi"><select className="input-field" value={row.contactId ?? ""} disabled={row.finalized || row.paymentStatus === "STOCK"} onChange={(e) => updateLocal(row.id, { contactId: Number(e.target.value) || null })}><option value="">Cari yok</option>{contacts.map((contact) => <option key={contact.id} value={contact.id}>{contact.name}</option>)}</select></Field>
                  {row.paymentStatus === "PAID" && <>
                    <Field label="Hesap"><select className="input-field" value={row.accountId ?? ""} disabled={row.finalized} onChange={(e) => updateLocal(row.id, { accountId: Number(e.target.value) || null })}>{accounts.map((account) => <option key={account.id} value={account.id}>{account.name}</option>)}</select></Field>
                    <Field label="Ödeme yöntemi"><select className="input-field" value={row.paymentMethodId ?? ""} disabled={row.finalized} onChange={(e) => updateLocal(row.id, { paymentMethodId: Number(e.target.value) || null })}>{paymentMethods.map((method) => <option key={method.id} value={method.id}>{method.name}</option>)}</select></Field>
                    <Field label="Finans kategorisi"><select className="input-field" value={row.financialCategoryId ?? ""} disabled={row.finalized} onChange={(e) => updateLocal(row.id, { financialCategoryId: Number(e.target.value) || null })}>{expenseCategories.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}</select></Field>
                    <Field label="Ödeme tarihi"><input className="input-field" type="date" value={row.transactionDate ?? today()} disabled={row.finalized} onChange={(e) => updateLocal(row.id, { transactionDate: e.target.value })} /></Field>
                  </>}
                </>}
                <label className="block md:col-span-2 xl:col-span-4"><span className="field-label">Not</span><input className="input-field" value={row.notes ?? ""} disabled={row.finalized || row.paymentStatus === "STOCK"} onChange={(e) => updateLocal(row.id, { notes: e.target.value })} /></label>
              </div>
              {!row.finalized && row.paymentStatus !== "STOCK" && <button className="btn-secondary mt-4" disabled={loading} onClick={() => saveCost(row)}>Bu kalemi kaydet</button>}
            </div>
          ))}
        </div>

        {!allFinalized && <div className="mt-6 border-t border-stone-200 pt-5">
          <h4 className="text-lg font-black">Planlanmamış gider ekle</h4>
          <form onSubmit={createUnexpectedCost} className="form-grid mt-3">
            <Field label="Kategori"><select className="input-field" value={newCost.costCategoryId} onChange={(e) => setNewCost({ ...newCost, costCategoryId: Number(e.target.value) })}>{costCategories.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}</select></Field>
            <Field label="Gider adı"><input className="input-field" value={newCost.name} onChange={(e) => setNewCost({ ...newCost, name: e.target.value })} required /></Field>
            <Field label="Birim fiyat"><input className="input-field" type="number" min="0" step="0.01" value={newCost.actualUnitCost} onChange={(e) => setNewCost({ ...newCost, actualUnitCost: Number(e.target.value) })} required /></Field>
            <Field label="Miktar"><input className="input-field" type="number" min="0" step="0.01" value={newCost.actualQuantity} onChange={(e) => setNewCost({ ...newCost, actualQuantity: Number(e.target.value) })} required /></Field>
            <button className="btn-secondary xl:col-span-4" disabled={loading}>Ek gideri listeye ekle</button>
          </form>
        </div>}

        <button className="btn-success mt-6 w-full" disabled={loading || !inventoryFinalized || allFinalized || costs.length === 0 || pendingCount > 0} onClick={finalizeCosts}>Tüm giderleri onayla ve kilitle</button>
      </section>

      <section className="section-card">
        <StepHeader
          number="3"
          title="Servis hakedişi"
          description="Servis tutarını personele puanlarına göre dağıtın ve kesinleştirin."
          status={
            servicePayout?.closingStatus === "SKIPPED"
              ? "Servis yok"
              : servicePayoutClosed
                ? "Kesinleşti"
                : "Doğrulama bekliyor"
          }
          done={servicePayoutClosed}
        />

        {!servicePayout ? <div className="empty-state">Servis hakedişi bilgisi yüklenemedi.</div> : <>
          <div className="rounded-3xl border border-sky-200 bg-sky-50 p-4 text-sm text-sky-900">
            Servis hakedişleri finalize edildiğinde personel carilerine borç belgesi olarak açılır. Ödeme yapıldıkça bu belgeler kapanır.
          </div>

          <div className="mt-5 grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-5">
            <MiniValue label="Toplam hakediş" value={formatMoney(servicePayoutTotal)} />
            <MiniValue label="Ödenen" value={formatMoney(servicePayoutPaidAmount)} />
            <MiniValue label="Kalan" value={formatMoney(servicePayoutRemainingAmount)} />
            <MiniValue label="Açık belge" value={servicePayoutOpenDocumentCount} />
            <MiniValue label="Kapanan belge" value={servicePayoutSettledDocumentCount} />
          </div>

          <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-4">
            <Field label="Toplam servis tutarı"><input className="input-field" type="number" min="0" step="0.01" value={servicePayout.totalServiceAmount} disabled={servicePayoutClosed} onChange={(event) => setServicePayout({ ...servicePayout, totalServiceAmount: Number(event.target.value) })} /></Field>
            <Field label="Hakediş tarihi"><input className="input-field" type="date" value={servicePayout.payoutDate} disabled={servicePayoutClosed} onChange={(event) => setServicePayout({ ...servicePayout, payoutDate: event.target.value })} /></Field>
            <Field label="Ödeme durumu"><select className="input-field" value={servicePayout.paymentStatus} disabled={servicePayoutClosed} onChange={(event) => setServicePayout({ ...servicePayout, paymentStatus: event.target.value as ServicePayout["paymentStatus"] })}><option value="UNPAID">Ödeme bekliyor</option><option value="PAID">Ödendi</option></select></Field>
            <Field label="Finans kategorisi"><select className="input-field" value={servicePayout.categoryId ?? ""} disabled={servicePayoutClosed || servicePayout.totalServiceAmount <= 0} onChange={(event) => setServicePayout({ ...servicePayout, categoryId: Number(event.target.value) || null })}>{expenseCategories.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}</select></Field>
            {servicePayout.paymentStatus === "PAID" && <>
              <Field label="Hesap"><select className="input-field" value={servicePayout.accountId ?? ""} disabled={servicePayoutClosed} onChange={(event) => setServicePayout({ ...servicePayout, accountId: Number(event.target.value) || null })}>{accounts.map((account) => <option key={account.id} value={account.id}>{account.name}</option>)}</select></Field>
              <Field label="Ödeme yöntemi"><select className="input-field" value={servicePayout.paymentMethodId ?? ""} disabled={servicePayoutClosed} onChange={(event) => setServicePayout({ ...servicePayout, paymentMethodId: Number(event.target.value) || null })}>{paymentMethods.map((method) => <option key={method.id} value={method.id}>{method.name}</option>)}</select></Field>
              <Field label="Ödeme tarihi"><input className="input-field" type="date" value={servicePayout.paymentDate ?? today()} disabled={servicePayoutClosed} onChange={(event) => setServicePayout({ ...servicePayout, paymentDate: event.target.value })} /></Field>
            </>}
            <label className="block md:col-span-2 xl:col-span-4"><span className="field-label">Not</span><input className="input-field" value={servicePayout.notes ?? ""} disabled={servicePayoutClosed} onChange={(event) => setServicePayout({ ...servicePayout, notes: event.target.value })} /></label>
          </div>

          <div className="mt-5 grid grid-cols-1 gap-3 md:grid-cols-3">
            <MiniValue label="Hak sahibi" value={servicePayoutDisplayItems.length} />
            <MiniValue label="Toplam puan" value={Number(servicePayout.totalPoints || 0).toFixed(2)} />
            <MiniValue label="Puan başı" value={formatMoney(servicePayout.totalPoints > 0 ? servicePayout.totalServiceAmount / servicePayout.totalPoints : 0)} />
          </div>

          <div className="mt-5 space-y-2">
            {servicePayoutDisplayItems.length === 0 ? <div className="empty-state">Servis puanı bulunan etkinlik personeli yok.</div> : servicePayoutDisplayItems.map((item) => {
              const entitlement = Number(item.payoutAmount || 0);
              const paidAmount = Number(item.paidAmount ?? (item.paymentSettlementId ? entitlement : 0) ?? 0);
              const remainingAmount = Number(item.remainingAmount ?? Math.max(0, entitlement - paidAmount));
              const hasDocument = Boolean(item.financeDocumentId);
              const statusLabel = item.documentStatus || (hasDocument ? "Belge" : "Eski kayıt");
              return (
                <div key={`${item.employeeId}-${item.contactMovementId ?? item.financeDocumentId ?? item.points}`} className="rounded-2xl border border-stone-200 bg-white px-4 py-4">
                  <div className="flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
                    <div>
                      <div className="font-bold text-slate-950">{item.employeeName}</div>
                      <div className="mt-1 text-sm text-slate-500">
                        {item.contactName ? `Cari: ${item.contactName}` : "Cari bağlantısı yok"}
                      </div>
                      <div className="mt-2 flex flex-wrap gap-2">
                        <span className="rounded-full bg-stone-100 px-3 py-1 text-xs font-bold text-slate-700">{hasDocument ? "Belge oluşturuldu" : "Eski kayıt"}</span>
                        {item.paymentSettlementId ? <span className="rounded-full bg-emerald-100 px-3 py-1 text-xs font-bold text-emerald-700">Ödeme işlendi</span> : null}
                        {remainingAmount > 0 ? <span className="rounded-full bg-amber-100 px-3 py-1 text-xs font-bold text-amber-700">Kalan ödeme var</span> : null}
                        <span className="rounded-full bg-sky-100 px-3 py-1 text-xs font-bold text-sky-700">{statusLabel}</span>
                      </div>
                    </div>
                    <div className="grid grid-cols-2 gap-3 text-right md:min-w-72">
                      <MiniValue label="Hakediş" value={formatMoney(entitlement)} />
                      <MiniValue label="Puan" value={Number(item.points || 0).toFixed(2)} />
                      <MiniValue label="Ödenen" value={formatMoney(paidAmount)} />
                      <MiniValue label="Kalan" value={formatMoney(remainingAmount)} />
                    </div>
                  </div>
                  <div className="mt-3 text-xs text-slate-500">
                    {item.contactMovementId ? `Hareket no: ${item.contactMovementId}` : "Hareket bilgisi yok"}
                    {item.financeDocumentId ? ` • Belge no: ${item.financeDocumentId}` : ""}
                    {item.paymentTransactionId ? ` • Finans hareketi: ${item.paymentTransactionId}` : ""}
                  </div>
                </div>
              );
            })}
          </div>

          {!servicePayoutClosed && <div className="mt-6 grid grid-cols-1 gap-3 md:grid-cols-2">
            <button className="btn-secondary" disabled={loading} onClick={saveServicePayout}>Taslağı kaydet</button>
            <button className="btn-success" disabled={loading || !allFinalized || (servicePayout.totalServiceAmount > 0 && (servicePayoutDisplayItems.length === 0 || !servicePayout.categoryId || (servicePayout.paymentStatus === "PAID" && (!servicePayout.accountId || !servicePayout.paymentDate))))} onClick={finalizeServicePayout}>{servicePayout.totalServiceAmount > 0 ? "Hakedişi dağıt ve kilitle" : "Servis yok, adımı tamamla"}</button>
          </div>}

          {servicePayout.closingStatus === "FINALIZED" && servicePayout.paymentStatus === "UNPAID" && <div className="mt-6 rounded-3xl border border-amber-200 bg-amber-50 p-5">
            <h4 className="font-black text-amber-950">Bekleyen servis ödemesi</h4>
            <p className="mt-1 text-sm text-amber-800">Hakediş maliyete dahil edildi. Ödeme yapıldığında finans hareketini buradan oluştürün.</p>
            <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-4">
              <Field label="Hesap"><select className="input-field" value={servicePayout.accountId ?? ""} onChange={(event) => setServicePayout({ ...servicePayout, accountId: Number(event.target.value) || null })}>{accounts.map((account) => <option key={account.id} value={account.id}>{account.name}</option>)}</select></Field>
              <Field label="Ödeme yöntemi"><select className="input-field" value={servicePayout.paymentMethodId ?? ""} onChange={(event) => setServicePayout({ ...servicePayout, paymentMethodId: Number(event.target.value) || null })}>{paymentMethods.map((method) => <option key={method.id} value={method.id}>{method.name}</option>)}</select></Field>
              <Field label="Finans kategorisi"><select className="input-field" value={servicePayout.categoryId ?? ""} onChange={(event) => setServicePayout({ ...servicePayout, categoryId: Number(event.target.value) || null })}>{expenseCategories.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}</select></Field>
              <Field label="Ödeme tarihi"><input className="input-field" type="date" value={servicePayout.paymentDate ?? today()} onChange={(event) => setServicePayout({ ...servicePayout, paymentDate: event.target.value })} /></Field>
            </div>
            <button className="btn-success mt-4 w-full" disabled={loading || !servicePayout.accountId || !servicePayout.categoryId || !servicePayout.paymentDate} onClick={payServicePayout}>Ödendi olarak kaydet</button>
          </div>}
        </>}
      </section>

      <section className="section-card">
        <StepHeader
          number="4"
          title="Kapanış raporu"
          description="Tüm kontroller tamamlandıktan sonra nihai kapanış raporunu oluştürün veya güncelleyin."
          status={report ? "Rapor oluşturuldu" : reportReady ? "Hazır" : "Eksikler var"}
          done={Boolean(report)}
        />

        {!reportReady && (
          <div className="mb-5 rounded-3xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm font-semibold text-amber-900">
            Rapor oluşturmadan önce stok, gider ve servis hakedişi adımlarını tamamlayın.
          </div>
        )}

        <form onSubmit={submitReport} className="space-y-4">
          <Field label="Kapanış notu">
            <textarea
              className="input-field min-h-28"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Kapanışla ilgili notları buraya yazabilirsiniz."
            />
          </Field>

          <button className="btn-primary" disabled={loading || !allFinalized || !servicePayoutClosed}>
            {report ? "Raporu yeniden hesapla" : "Nihai raporu oluştur"}
          </button>
        </form>
      </section>

      {report && <>
        <section className="rounded-[2rem] border border-emerald-200 bg-emerald-50 p-5">
          <div className="flex flex-col gap-2 md:flex-row md:items-center md:justify-between">
            <div>
              <h3 className="text-xl font-black text-emerald-950">Kapanış raporu hazır</h3>
              <p className="text-sm font-semibold text-emerald-800">
                Aşağıdaki özet, etkinliğin nakit ve tahakkuk bazlı sonucunu gösterir.
              </p>
            </div>
            <Link to="/reports" className="btn-success">
              Gün Sonu Raporunu Aç
            </Link>
          </div>
        </section>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-4">
          <Metric title="Gerçek kişi" value={report.actualGuestCount} />
          <Metric title="Tahsil edilen" value={formatMoney(collectedRevenueAmount)} />
          <Metric title="Kalan tahsilat" value={formatMoney(openReceivableAmount)} />
          <Metric title="Gerçekleşen kâr" value={formatMoney(report.actualProfit)} />
        </div>
        <section className="section-card">
          <div className="mb-4 rounded-3xl border border-sky-200 bg-sky-50 px-4 py-3 text-sm text-sky-900">
            Nakit durumu yalnızca tahsil edilen ve ödenen kalemleri gösterir. Tahakkuk durumu ise açık alacak ve borçları da dikkate alır.
          </div>
          <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
            <div className="rounded-3xl border border-stone-200 bg-white p-5">
              <div className="text-xs font-black uppercase tracking-[0.18em] text-slate-500">Nakit Durumu</div>
              <div className="mt-4 space-y-3">
                <MiniStat label="Tahsil edilen gelir" value={formatMoney(collectedRevenueAmount)} />
                <MiniStat label="Ödenen gider" value={formatMoney(paidCostAmount)} />
                <MiniStat label="Nakit sonuç" value={formatMoney(cashBasisProfit)} tone={cashProfitTone} />
              </div>
            </div>
            <div className="rounded-3xl border border-stone-200 bg-white p-5">
              <div className="text-xs font-black uppercase tracking-[0.18em] text-slate-500">Tahakkuk Durumu</div>
              <div className="mt-4 space-y-3">
                <MiniStat label="Toplam gelir" value={formatMoney(totalAccruedRevenueAmount)} />
                <MiniStat label="Toplam gider" value={formatMoney(totalAccruedCostAmount)} />
                <MiniStat label="Tahakkuk sonucu" value={formatMoney(accrualBasisProfit)} tone={accrualProfitTone} />
              </div>
            </div>
            <div className="rounded-3xl border border-stone-200 bg-white p-5">
              <div className="text-xs font-black uppercase tracking-[0.18em] text-slate-500">Açık Kalemler</div>
              <div className="mt-4 space-y-3">
                <MiniStat label="Açık alacak" value={formatMoney(openReceivableAmount)} />
                <MiniStat label="Açık borç" value={formatMoney(openPayableAmount)} />
                <div className="rounded-2xl bg-stone-50 px-4 py-3 text-sm text-slate-600">
                  {openReceivableAmount > 0 ? "Tahsil edilecek alacak var." : "Açık alacak yok."}
                  <br />
                  {openPayableAmount > 0 ? "Ödenecek borç var." : "Açık borç yok."}
                </div>
              </div>
            </div>
          </div>
        </section>
        <section className="section-card"><h3 className="mb-4 text-xl font-black">Tahmin ve gerçekleşen</h3><div className="data-table-wrap"><table className="data-table"><thead><tr><th>Kalem</th><th>Tahmini</th><th>Gerçekleşen</th><th>Fark</th></tr></thead><tbody><tr><td>Gelir</td><td>{formatMoney(report.estimatedTotalRevenue)}</td><td>{formatMoney(report.actualTotalRevenue)}</td><td>{formatMoney(report.actualTotalRevenue - report.estimatedTotalRevenue)}</td></tr><tr><td>Maliyet</td><td>{formatMoney(report.estimatedTotalCost)}</td><td>{formatMoney(report.actualTotalCost)}</td><td>{formatMoney(report.actualTotalCost - report.estimatedTotalCost)}</td></tr><tr><td>Kâr</td><td>{formatMoney(report.estimatedProfit)}</td><td>{formatMoney(report.actualProfit)}</td><td>{formatMoney(report.profitDifference)}</td></tr></tbody></table></div></section>
      </>}
    </div>
  );
}

function ClosingProgress({
  steps,
}: {
  steps: Array<{ title: string; description: string; done: boolean }>;
}) {
  return (
    <div className="mt-6 grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-4">
      {steps.map((step, index) => (
        <div
          key={step.title}
          className={`rounded-3xl border px-4 py-4 ${
            step.done
              ? "border-emerald-200 bg-emerald-50"
              : "border-amber-200 bg-amber-50"
          }`}
        >
          <div className="flex items-center justify-between gap-3">
            <span className="rounded-full bg-white px-3 py-1 text-xs font-black text-slate-700">
              {index + 1}. adım
            </span>
            <span
              className={`rounded-full px-3 py-1 text-xs font-black ${
                step.done
                  ? "bg-emerald-100 text-emerald-700"
                  : "bg-amber-100 text-amber-700"
              }`}
            >
              {step.done ? "Tamamlandı" : "Bekliyor"}
            </span>
          </div>
          <div className="mt-3 text-base font-black text-slate-950">{step.title}</div>
          <div className="mt-1 text-sm font-semibold text-slate-600">{step.description}</div>
        </div>
      ))}
    </div>
  );
}

function StepHeader({
  number,
  title,
  description,
  status,
  done,
}: {
  number: string;
  title: string;
  description: string;
  status: string;
  done: boolean;
}) {
  return (
    <div className="mb-5 flex flex-col gap-3 border-b border-stone-200 pb-5 md:flex-row md:items-start md:justify-between">
      <div className="flex gap-4">
        <div
          className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl text-sm font-black ${
            done ? "bg-emerald-100 text-emerald-700" : "bg-orange-100 text-orange-700"
          }`}
        >
          {number}
        </div>
        <div>
          <h3 className="text-xl font-black text-slate-950">{title}</h3>
          <p className="mt-1 text-sm font-semibold text-slate-500">{description}</p>
        </div>
      </div>

      <span className={pillClass(done ? "PAID" : "PENDING")}>{status}</span>
    </div>
  );
}

function Metric({ title, value }: { title: string; value: string | number }) {
  return <div className="metric-card"><div className="metric-label">{title}</div><div className="metric-value">{value}</div></div>;
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return <label className="block"><span className="field-label">{label}</span>{children}</label>;
}

function verificationLabel(status: EventCostRealization["verificationStatus"]) {
  if (status === "CONFIRMED") return "Tahmin doğru";
  if (status === "ADJUSTED") return "Düzeltildi";
  if (status === "NOT_INCURRED") return "Gerçekleşmedi";
  return "Bekliyor";
}

function MiniValue({ label, value }: { label: string; value: string | number }) {
  return <div className="rounded-2xl bg-stone-50 px-4 py-3"><div className="text-xs font-bold uppercase text-slate-500">{label}</div><div className="mt-1 font-black text-slate-950">{value}</div></div>;
}

function MiniStat({ label, value, tone }: { label: string; value: string; tone?: string }) {
  return (
    <div className="rounded-2xl bg-stone-50 px-4 py-3">
      <div className="text-xs font-bold uppercase text-slate-500">{label}</div>
      <div className={`mt-1 font-black ${tone || "text-slate-950"}`}>{value}</div>
    </div>
  );
}

function compatibleClosingUnits(stockUnit: InventoryUnit): InventoryUnit[] {
  if (stockUnit === "BOTTLE") return ["BOTTLE", "MILLILITER", "LITER"];
  if (stockUnit === "MILLILITER" || stockUnit === "LITER") return ["MILLILITER", "LITER"];
  if (stockUnit === "GRAM" || stockUnit === "KILOGRAM") return ["GRAM", "KILOGRAM"];
  return [stockUnit];
}

function closingInventoryPreview(row: EventInventoryReconciliation, item?: InventoryItem) {
  const consumption = Number(row.actualConsumptionInput || 0);
  const waste = Number(row.manualWasteInput || 0);
  if (row.stockUnit === "BOTTLE") {
    if (row.inputUnit === "BOTTLE") return { deducted: Math.ceil(consumption + waste), autoWasteMl: 0 };
    const volume = Number(item?.bottleVolumeMl || 0);
    if (volume <= 0) return { deducted: 0, autoWasteMl: 0 };
    const totalMl = row.inputUnit === "LITER" ? (consumption + waste) * 1000 : consumption + waste;
    const deducted = totalMl > 0 ? Math.ceil(totalMl / volume) : 0;
    return { deducted, autoWasteMl: Math.max(0, deducted * volume - totalMl) };
  }
  const deducted = convertClosingQuantity(row.stockUnit, row.inputUnit, consumption + waste);
  return { deducted, autoWasteMl: 0 };
}

function distributeServicePayout(payout: ServicePayout | null): ServicePayoutItem[] {
  if (!payout) return [];
  const eligible = payout.items.filter((item) => Number(item.points || 0) > 0);
  const totalPoints = eligible.reduce((sum, item) => sum + Number(item.points || 0), 0);
  const totalCents = Math.round(Number(payout.totalServiceAmount || 0) * 100);
  let allocatedCents = 0;
  return eligible.map((item, index) => {
    const cents = index === eligible.length - 1
      ? totalCents - allocatedCents
      : Math.floor(totalCents * Number(item.points || 0) / totalPoints);
    allocatedCents += cents;
    return { ...item, payoutAmount: cents / 100 };
  });
}

function convertClosingQuantity(stockUnit: InventoryUnit, inputUnit: InventoryUnit, amount: number) {
  if (stockUnit === inputUnit) return amount;
  if (stockUnit === "MILLILITER" && inputUnit === "LITER") return amount * 1000;
  if (stockUnit === "LITER" && inputUnit === "MILLILITER") return amount / 1000;
  if (stockUnit === "GRAM" && inputUnit === "KILOGRAM") return amount * 1000;
  if (stockUnit === "KILOGRAM" && inputUnit === "GRAM") return amount / 1000;
  return amount;
}

function unitLabel(unit: InventoryUnit) {
  if (unit === "BOTTLE") return "Sise";
  if (unit === "MILLILITER") return "ml";
  if (unit === "LITER") return "Litre";
  if (unit === "GRAM") return "gr";
  if (unit === "KILOGRAM") return "kg";
  return "Adet";
}
