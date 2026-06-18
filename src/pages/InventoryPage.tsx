import { useEffect, useMemo, useState, type FormEvent, type ReactNode } from "react";
import { eventApi } from "../api/eventApi";
import { financeApi } from "../api/financeApi";
import { inventoryApi } from "../api/inventoryApi";
import type { ApiResponse } from "../types/api";
import { resolveApiError } from "../types/api";
import type { EventItem } from "../types/event";
import type { FinancialAccount, FinancialCategory, PaymentMethod } from "../types/finance";
import type { EventInventoryUsage, EventInventoryUsageRequest, InventoryItem, InventoryItemRequest, InventoryMovement, InventoryMovementRequest, InventoryMovementType, InventoryUnit } from "../types/inventory";
import { formatMoney } from "../utils";

const today = () => new Date().toISOString().slice(0, 10);
const unitLabels: Record<InventoryUnit, string> = { BOTTLE: "Şişe", MILLILITER: "Mililitre", GRAM: "Gram", PIECE: "Adet", LITER: "Litre", KILOGRAM: "Kilogram" };
const movementLabels: Record<InventoryMovementType, string> = { IN: "Giriş", OUT: "Çıkış", ADJUSTMENT: "Sayım düzeltme" };

const initialItem: InventoryItemRequest = { name: "", category: "", unit: "BOTTLE", unitCost: 0, currentQuantity: 0, minimumQuantity: 0, bottleVolumeMl: null };
const initialMovement: InventoryMovementRequest = { inventoryItemId: 0, movementType: "IN", movementDate: today(), quantity: 0, unitCost: null, notes: "" };
const initialUsage: EventInventoryUsageRequest = { eventId: 0, inventoryItemId: 0, usageDate: today(), actualGuestCount: 1, consumptionQuantity: 0, wasteQuantity: 0, accountId: null, paymentMethodId: null, categoryId: 0, notes: "" };

export function InventoryPage() {
  const [items, setItems] = useState<InventoryItem[]>([]);
  const [events, setEvents] = useState<EventItem[]>([]);
  const [accounts, setAccounts] = useState<FinancialAccount[]>([]);
  const [paymentMethods, setPaymentMethods] = useState<PaymentMethod[]>([]);
  const [expenseCategories, setExpenseCategories] = useState<FinancialCategory[]>([]);
  const [movements, setMovements] = useState<InventoryMovement[]>([]);
  const [usages, setUsages] = useState<EventInventoryUsage[]>([]);
  const [itemForm, setItemForm] = useState<InventoryItemRequest>(initialItem);
  const [movementForm, setMovementForm] = useState<InventoryMovementRequest>(initialMovement);
  const [usageForm, setUsageForm] = useState<EventInventoryUsageRequest>(initialUsage);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const selectedUsageItem = useMemo(() => items.find((item) => item.id === usageForm.inventoryItemId), [items, usageForm.inventoryItemId]);
  const usageTotal = Number(usageForm.consumptionQuantity || 0) + Number(usageForm.wasteQuantity || 0);
  const perPerson = usageForm.actualGuestCount > 0 ? usageTotal / usageForm.actualGuestCount : 0;

  const load = async () => {
    const [itemRes, eventRes, movementRes, usageRes, accountRes, paymentRes, categoryRes] = await Promise.all([
      inventoryApi.items(),
      eventApi.list(),
      inventoryApi.movements(),
      inventoryApi.usageReport(),
      financeApi.accounts(),
      financeApi.paymentMethods(),
      financeApi.categories("EXPENSE")
    ]);
    const itemRows = (itemRes.data as ApiResponse<InventoryItem[]>).data;
    const eventRows = (eventRes.data as ApiResponse<EventItem[]>).data;
    const accountRows = (accountRes.data as ApiResponse<FinancialAccount[]>).data;
    const paymentRows = (paymentRes.data as ApiResponse<PaymentMethod[]>).data;
    const categoryRows = (categoryRes.data as ApiResponse<FinancialCategory[]>).data;
    setItems(itemRows);
    setEvents(eventRows);
    setAccounts(accountRows);
    setPaymentMethods(paymentRows);
    setExpenseCategories(categoryRows);
    setMovements((movementRes.data as ApiResponse<InventoryMovement[]>).data);
    setUsages((usageRes.data as ApiResponse<EventInventoryUsage[]>).data);
    setMovementForm((prev) => ({ ...prev, inventoryItemId: prev.inventoryItemId || itemRows[0]?.id || 0 }));
    setUsageForm((prev) => ({
      ...prev,
      inventoryItemId: prev.inventoryItemId || itemRows[0]?.id || 0,
      eventId: prev.eventId || eventRows[0]?.id || 0,
      actualGuestCount: prev.actualGuestCount || eventRows[0]?.expectedGuestCount || 1,
      accountId: prev.accountId ?? accountRows[0]?.id ?? null,
      paymentMethodId: prev.paymentMethodId ?? paymentRows[0]?.id ?? null,
      categoryId: prev.categoryId || categoryRows[0]?.id || 0
    }));
  };

  useEffect(() => {
    load().catch((err) => setError(resolveApiError(err)));
  }, []);

  const saveItem = async (e: FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError("");
    try {
      const payload = {
        ...itemForm,
        category: itemForm.category || null,
        unitCost: Number(itemForm.unitCost || 0),
        currentQuantity: Number(itemForm.currentQuantity || 0),
        minimumQuantity: Number(itemForm.minimumQuantity || 0),
        bottleVolumeMl: itemForm.unit === "BOTTLE" ? Number(itemForm.bottleVolumeMl || 0) || null : null
      };
      if (editingId) await inventoryApi.updateItem(editingId, payload);
      else await inventoryApi.createItem(payload);
      setItemForm(initialItem);
      setEditingId(null);
      await load();
    } catch (err) {
      setError(resolveApiError(err));
    } finally {
      setLoading(false);
    }
  };

  const saveMovement = async (e: FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError("");
    try {
      await inventoryApi.createMovement({
        ...movementForm,
        inventoryItemId: Number(movementForm.inventoryItemId),
        eventId: movementForm.eventId || null,
        quantity: Number(movementForm.quantity || 0),
        unitCost: movementForm.movementType === "IN" && movementForm.unitCost !== null ? Number(movementForm.unitCost || 0) : null,
        notes: movementForm.notes || null
      });
      setMovementForm({ ...initialMovement, inventoryItemId: items[0]?.id || 0 });
      await load();
    } catch (err) {
      setError(resolveApiError(err));
    } finally {
      setLoading(false);
    }
  };

  const saveUsage = async (e: FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError("");
    try {
      await inventoryApi.createUsage({
        ...usageForm,
        eventId: Number(usageForm.eventId),
        inventoryItemId: Number(usageForm.inventoryItemId),
        actualGuestCount: Number(usageForm.actualGuestCount || 1),
        consumptionQuantity: Number(usageForm.consumptionQuantity || 0),
        wasteQuantity: Number(usageForm.wasteQuantity || 0),
        accountId: usageForm.accountId || null,
        paymentMethodId: usageForm.paymentMethodId || null,
        categoryId: Number(usageForm.categoryId || 0),
        notes: usageForm.notes || null
      });
      setUsageForm({
        ...initialUsage,
        inventoryItemId: items[0]?.id || 0,
        eventId: events[0]?.id || 0,
        actualGuestCount: events[0]?.expectedGuestCount || 1,
        accountId: accounts[0]?.id || null,
        paymentMethodId: paymentMethods[0]?.id || null,
        categoryId: expenseCategories[0]?.id || 0
      });
      await load();
    } catch (err) {
      setError(resolveApiError(err));
    } finally {
      setLoading(false);
    }
  };

  const editItem = (item: InventoryItem) => {
    setEditingId(item.id);
    setItemForm({ name: item.name, category: item.category || "", unit: item.unit, unitCost: item.unitCost, currentQuantity: item.currentQuantity, minimumQuantity: item.minimumQuantity, bottleVolumeMl: item.bottleVolumeMl });
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  return (
    <div className="page-stack">
      <div className="page-heading">
        <div>
          <div className="eyebrow">Stok / Fire</div>
          <h2 className="page-title">Stok ve kişi başı tüketim</h2>
          <p className="page-subtitle">Ürünleri, stok hareketlerini ve etkinlik bazlı tüketim/fire miktarlarını takip edin.</p>
        </div>
      </div>

      {error && <p className="error-box">{error}</p>}

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-[1fr_430px]">
        <section className="section-card">
          <div className="mb-4 flex items-center justify-between">
            <h3 className="text-xl font-black">{editingId ? "Stok kalemini düzenle" : "Stok kalemi ekle"}</h3>
            {editingId && <button className="btn-secondary" onClick={() => { setEditingId(null); setItemForm(initialItem); }}>Vazgeç</button>}
          </div>
          <form onSubmit={saveItem} className="form-grid">
            <Field label="Ürün adı"><input className="input-field" value={itemForm.name} onChange={(e) => setItemForm({ ...itemForm, name: e.target.value })} required /></Field>
            <Field label="Kategori"><input className="input-field" value={itemForm.category ?? ""} onChange={(e) => setItemForm({ ...itemForm, category: e.target.value })} /></Field>
            <Field label="Birim"><select className="input-field" value={itemForm.unit} onChange={(e) => setItemForm({ ...itemForm, unit: e.target.value as InventoryUnit })}>{Object.entries(unitLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></Field>
            <Field label="Birim maliyet"><input className="input-field" type="number" step="0.01" value={itemForm.unitCost} onChange={(e) => setItemForm({ ...itemForm, unitCost: Number(e.target.value) })} /></Field>
            <Field label="Mevcut miktar"><input className="input-field" type="number" step="0.0001" value={itemForm.currentQuantity} onChange={(e) => setItemForm({ ...itemForm, currentQuantity: Number(e.target.value) })} /></Field>
            <Field label="Minimum miktar"><input className="input-field" type="number" step="0.0001" value={itemForm.minimumQuantity} onChange={(e) => setItemForm({ ...itemForm, minimumQuantity: Number(e.target.value) })} /></Field>
            <Field label="Şişe ml"><input className="input-field" type="number" step="0.0001" value={itemForm.bottleVolumeMl ?? ""} onChange={(e) => setItemForm({ ...itemForm, bottleVolumeMl: Number(e.target.value) || null })} disabled={itemForm.unit !== "BOTTLE"} /></Field>
            <button className="btn-primary xl:col-span-4" disabled={loading}>{editingId ? "Kaydet" : "Stok kalemi ekle"}</button>
          </form>
        </section>

        <section className="section-card">
          <h3 className="mb-4 text-xl font-black">Etkinlik tüketim / fire</h3>
          <form onSubmit={saveUsage} className="space-y-3">
            <Field label="Etkinlik"><select className="input-field" value={usageForm.eventId || ""} onChange={(e) => setUsageForm({ ...usageForm, eventId: Number(e.target.value), actualGuestCount: events.find((event) => event.id === Number(e.target.value))?.expectedGuestCount || usageForm.actualGuestCount })} required>{events.map((event) => <option key={event.id} value={event.id}>{event.title}</option>)}</select></Field>
            <Field label="Ürün"><select className="input-field" value={usageForm.inventoryItemId || ""} onChange={(e) => setUsageForm({ ...usageForm, inventoryItemId: Number(e.target.value) })} required>{items.map((item) => <option key={item.id} value={item.id}>{item.name} ({unitLabels[item.unit]})</option>)}</select></Field>
            <Field label="Tarih"><input className="input-field" type="date" value={usageForm.usageDate} onChange={(e) => setUsageForm({ ...usageForm, usageDate: e.target.value })} /></Field>
            <Field label="Kişi sayısı"><input className="input-field" type="number" min="1" value={usageForm.actualGuestCount} onChange={(e) => setUsageForm({ ...usageForm, actualGuestCount: Number(e.target.value) })} /></Field>
            <Field label="Tüketim"><input className="input-field" type="number" step="0.0001" value={usageForm.consumptionQuantity} onChange={(e) => setUsageForm({ ...usageForm, consumptionQuantity: Number(e.target.value) })} /></Field>
            <Field label="Fire"><input className="input-field" type="number" step="0.0001" value={usageForm.wasteQuantity} onChange={(e) => setUsageForm({ ...usageForm, wasteQuantity: Number(e.target.value) })} /></Field>
            <Field label="Gider kategorisi"><select className="input-field" value={usageForm.categoryId || ""} onChange={(e) => setUsageForm({ ...usageForm, categoryId: Number(e.target.value) })} required>{expenseCategories.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}</select></Field>
            <Field label="Hesap"><select className="input-field" value={usageForm.accountId ?? ""} onChange={(e) => setUsageForm({ ...usageForm, accountId: Number(e.target.value) || null })}>{accounts.map((account) => <option key={account.id} value={account.id}>{account.name}</option>)}</select></Field>
            <Field label="Ödeme yöntemi"><select className="input-field" value={usageForm.paymentMethodId ?? ""} onChange={(e) => setUsageForm({ ...usageForm, paymentMethodId: Number(e.target.value) || null })}>{paymentMethods.map((method) => <option key={method.id} value={method.id}>{method.name}</option>)}</select></Field>
            <div className="rounded-lg bg-stone-50 px-4 py-3 text-sm">
              <div className="field-label">Otomatik birim maliyet</div>
              <div className="font-black text-slate-950">{formatMoney(selectedUsageItem?.unitCost)}</div>
            </div>
            <div className="rounded-2xl bg-stone-50 p-3"><div className="field-label">Kişi başı toplam</div><div className="text-lg font-black">{perPerson.toFixed(4)} {selectedUsageItem ? unitLabels[selectedUsageItem.unit] : ""}</div></div>
            <Field label="Not"><input className="input-field" value={usageForm.notes ?? ""} onChange={(e) => setUsageForm({ ...usageForm, notes: e.target.value })} /></Field>
            <button className="btn-success w-full" disabled={loading || items.length === 0 || events.length === 0 || expenseCategories.length === 0}>Tüketim/fire kaydet</button>
          </form>
        </section>
      </div>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        <section className="section-card">
          <h3 className="mb-4 text-xl font-black">Stok listesi</h3>
          {items.length === 0 ? <div className="empty-state">Henüz stok kalemi yok.</div> : <div className="data-table-wrap"><table className="data-table"><thead><tr><th>Ürün</th><th>Birim</th><th>Miktar</th><th>Maliyet</th><th>İşlem</th></tr></thead><tbody>{items.map((item) => <tr key={item.id}><td className="font-bold">{item.name}<div className="text-xs text-slate-500">{item.category || "-"}</div></td><td>{unitLabels[item.unit]}</td><td className={item.belowMinimum ? "font-black text-red-700" : "font-bold"}>{item.currentQuantity}</td><td>{formatMoney(item.unitCost)}</td><td><button className="btn-secondary !px-3 !py-2" onClick={() => editItem(item)}>Düzenle</button></td></tr>)}</tbody></table></div>}
        </section>

        <section className="section-card">
          <h3 className="mb-4 text-xl font-black">Stok hareketi</h3>
          <form onSubmit={saveMovement} className="mb-4 grid grid-cols-1 gap-3 md:grid-cols-2">
            <Field label="Ürün"><select className="input-field" value={movementForm.inventoryItemId || ""} onChange={(e) => setMovementForm({ ...movementForm, inventoryItemId: Number(e.target.value) })} required>{items.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></Field>
            <Field label="Tip"><select className="input-field" value={movementForm.movementType} onChange={(e) => setMovementForm({ ...movementForm, movementType: e.target.value as InventoryMovementType, unitCost: e.target.value === "IN" ? movementForm.unitCost : null })}>{Object.entries(movementLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></Field>
            <Field label="Tarih"><input className="input-field" type="date" value={movementForm.movementDate} onChange={(e) => setMovementForm({ ...movementForm, movementDate: e.target.value })} /></Field>
            <Field label="Miktar"><input className="input-field" type="number" step="0.0001" value={movementForm.quantity} onChange={(e) => setMovementForm({ ...movementForm, quantity: Number(e.target.value) })} /></Field>
            {movementForm.movementType === "IN" && <Field label="Birim maliyet"><input className="input-field" type="number" step="0.01" value={movementForm.unitCost ?? ""} onChange={(e) => setMovementForm({ ...movementForm, unitCost: e.target.value ? Number(e.target.value) : null })} placeholder="Ürün maliyeti kullanılır" /></Field>}
            <Field label="Not"><input className="input-field" value={movementForm.notes ?? ""} onChange={(e) => setMovementForm({ ...movementForm, notes: e.target.value })} /></Field>
            <button className="btn-primary md:col-span-2" disabled={loading || items.length === 0}>Hareket kaydet</button>
          </form>
          {movements.length === 0 ? <div className="empty-state">Hareket yok.</div> : <div className="space-y-2">{movements.slice(0, 8).map((row) => <div key={row.id} className="rounded-xl bg-stone-50 px-3 py-2 text-sm"><span className="font-bold">{row.itemName}</span> - {movementLabels[row.movementType]} - {row.quantity} {row.unit ? unitLabels[row.unit] : ""}</div>)}</div>}
        </section>
      </div>

      <section className="section-card">
        <h3 className="mb-4 text-xl font-black">Tüketim / fire raporu</h3>
        {usages.length === 0 ? <div className="empty-state">Bu ay tüketim/fire kaydı yok.</div> : <div className="data-table-wrap"><table className="data-table"><thead><tr><th>Tarih</th><th>Ürün</th><th>Kişi</th><th>Tüketim</th><th>Fire</th><th>Kişi başı</th><th>Maliyet</th></tr></thead><tbody>{usages.map((row) => <tr key={row.id}><td>{row.usageDate}</td><td className="font-bold">{row.itemName}</td><td>{row.actualGuestCount}</td><td>{row.consumptionQuantity} {row.unit ? unitLabels[row.unit] : ""}</td><td>{row.wasteQuantity} {row.unit ? unitLabels[row.unit] : ""}</td><td>{row.consumptionPerPerson} / {row.wastePerPerson}</td><td className="font-black">{formatMoney(row.totalConsumptionCost + row.totalWasteCost)}</td></tr>)}</tbody></table></div>}
      </section>
    </div>
  );
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return <label className="block"><span className="field-label">{label}</span>{children}</label>;
}
