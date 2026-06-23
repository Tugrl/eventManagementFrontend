import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { inventoryApi } from "../api/inventoryApi";
import type { ApiResponse } from "../types/api";
import { resolveApiError } from "../types/api";
import type { InventoryItem, InventoryItemRequest, InventoryMovement, InventoryMovementRequest, InventoryMovementType, InventoryUnit } from "../types/inventory";
import { formatMoney } from "../utils";
import { TeamStockTabs } from "../components/staff/TeamStockTabs";

const today = () => new Date().toISOString().slice(0, 10);
const unitLabels: Record<InventoryUnit, string> = { BOTTLE: "Şişe", MILLILITER: "Mililitre", GRAM: "Gram", PIECE: "Adet", LITER: "Litre", KILOGRAM: "Kilogram" };
const movementLabels: Record<InventoryMovementType, string> = { IN: "Giriş", OUT: "Çıkış", ADJUSTMENT: "Sayım düzeltme" };

const initialItem: InventoryItemRequest = { name: "", category: "", unit: "BOTTLE", unitCost: 0, currentQuantity: 0, minimumQuantity: 0, bottleVolumeMl: null };
const initialMovement: InventoryMovementRequest = { inventoryItemId: 0, movementType: "IN", movementDate: today(), quantity: 0, unitCost: null, notes: "" };
export function InventoryPage() {
  const [items, setItems] = useState<InventoryItem[]>([]);
  const [movements, setMovements] = useState<InventoryMovement[]>([]);
  const [itemForm, setItemForm] = useState<InventoryItemRequest>(initialItem);
  const [movementForm, setMovementForm] = useState<InventoryMovementRequest>(initialMovement);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const belowMinimumCount = items.filter((item) => item.belowMinimum).length;
  const latestMovement = movements[0] ?? null;

  const load = async () => {
    const [itemRes, movementRes] = await Promise.all([
      inventoryApi.items(),
      inventoryApi.movements()
    ]);
    const itemRows = (itemRes.data as ApiResponse<InventoryItem[]>).data;
    setItems(itemRows);
    setMovements((movementRes.data as ApiResponse<InventoryMovement[]>).data);
    setMovementForm((prev) => ({ ...prev, inventoryItemId: prev.inventoryItemId || itemRows[0]?.id || 0 }));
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

  const editItem = (item: InventoryItem) => {
    setEditingId(item.id);
    setItemForm({ name: item.name, category: item.category || "", unit: item.unit, unitCost: item.unitCost, currentQuantity: item.currentQuantity, minimumQuantity: item.minimumQuantity, bottleVolumeMl: item.bottleVolumeMl });
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  return (
    <div className="page-stack">
      <TeamStockTabs />

      <div className="page-heading">
        <div>
          <div className="eyebrow">Stok</div>
          <h2 className="page-title">Stok yönetimi</h2>
          <p className="page-subtitle">Ürün kartlarını, güncel miktarları ve stok hareketlerini tek ekrandan yönetin.</p>
        </div>
      </div>

      {error && <p className="error-box">{error}</p>}

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
        <Metric title="Stok kalemi" value={items.length} />
        <Metric title="Kritik stok" value={belowMinimumCount} />
        <Metric title="Stok hareketi" value={movements.length} />
        <Metric title="Son hareket" value={latestMovement?.itemName || "-"} />
      </div>

      <section className="section-card">
        <div className="mb-4">
          <h3 className="text-xl font-black">Stok akis ozeti</h3>
          <p className="text-sm text-slate-500">Kritik ürünleri ve son stok hareketlerini işlem yapmadan önce kontrol edin.</p>
        </div>
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          <SummaryCard title="Kritik stok" value={belowMinimumCount} hint="Minimum seviyenin altina inen urunler" />
          <SummaryCard title="Son stok hareketi" value={latestMovement?.itemName || "-"} hint={latestMovement ? `${movementLabels[latestMovement.movementType]} - ${latestMovement.quantity}` : "Kayit yok"} />
        </div>
      </section>

      <div className="grid grid-cols-1 gap-4">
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

    </div>
  );
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return <label className="block"><span className="field-label">{label}</span>{children}</label>;
}

function Metric({ title, value }: { title: string; value: string | number }) {
  return <div className="metric-card"><div className="metric-label">{title}</div><div className="metric-value">{value}</div></div>;
}

function SummaryCard({ title, value, hint }: { title: string; value: string | number; hint: string }) {
  return <div className="rounded-3xl border border-stone-200 bg-white p-4"><div className="font-black text-slate-950">{title}</div><div className="mt-2 text-2xl font-black text-slate-950">{value}</div><div className="mt-1 text-sm text-slate-500">{hint}</div></div>;
}
