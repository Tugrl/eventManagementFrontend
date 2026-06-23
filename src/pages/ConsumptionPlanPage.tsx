import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { Link, useParams } from "react-router-dom";
import { consumptionApi } from "../api/consumptionApi";
import { costApi } from "../api/costApi";
import { eventApi } from "../api/eventApi";
import { inventoryApi } from "../api/inventoryApi";
import type { ApiResponse } from "../types/api";
import { resolveApiError } from "../types/api";
import type { ConsumptionPlan, ConsumptionPlanRequest } from "../types/consumption";
import type { CostCategory } from "../types/cost";
import type { EventItem } from "../types/event";
import type { InventoryItem, InventoryUnit } from "../types/inventory";
import { formatMoney } from "../utils";

const initialForm: ConsumptionPlanRequest = {
  inventoryItemId: 0,
  category: "Icecek",
  estimatedConsumptionPerPerson: 1,
  inputUnit: "PIECE",
  wastePercentage: 10,
  notes: ""
};

const toForm = (item: ConsumptionPlan): ConsumptionPlanRequest => ({
  inventoryItemId: item.inventoryItemId ?? 0,
  category: item.category,
  estimatedConsumptionPerPerson: item.estimatedConsumptionPerPerson,
  inputUnit: item.inputUnit,
  expectedGuestCount: item.expectedGuestCount,
  wastePercentage: item.wastePercentage,
  notes: item.notes || ""
});

export function ConsumptionPlanPage() {
  const { eventId } = useParams();
  const id = Number(eventId);
  const [items, setItems] = useState<ConsumptionPlan[]>([]);
  const [inventoryItems, setInventoryItems] = useState<InventoryItem[]>([]);
  const [categories, setCategories] = useState<CostCategory[]>([]);
  const [event, setEvent] = useState<EventItem | null>(null);
  const [form, setForm] = useState<ConsumptionPlanRequest>(initialForm);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [error, setError] = useState("");

  const load = async () => {
    const [eventRes, planRes, categoryRes, inventoryRes] = await Promise.all([
      eventApi.detail(id),
      consumptionApi.list(id),
      costApi.categories(),
      inventoryApi.items()
    ]);

    setEvent((eventRes.data as ApiResponse<EventItem>).data);
    setItems((planRes.data as ApiResponse<ConsumptionPlan[]>).data);

    const categoryRows = (categoryRes.data as ApiResponse<CostCategory[]>).data;
    setCategories(categoryRows);

    const stockRows = (inventoryRes.data as ApiResponse<InventoryItem[]>).data;
    setInventoryItems(stockRows);

    setForm((prev) => {
      const selected = stockRows.find((item) => item.id === prev.inventoryItemId) ?? stockRows[0];
      return {
        ...prev,
        category: prev.category || categoryRows[0]?.name || "",
        inventoryItemId: prev.inventoryItemId || stockRows[0]?.id || 0,
        inputUnit: selected ? compatibleUnits(selected)[0] : prev.inputUnit
      };
    });
  };

  useEffect(() => {
    load().catch((err) => setError(resolveApiError(err)));
  }, [id]);

  const reset = () => {
    setEditingId(null);
    const selected = inventoryItems[0];
    setForm({
      ...initialForm,
      category: categories[0]?.name || initialForm.category,
      inventoryItemId: selected?.id || 0,
      inputUnit: selected ? compatibleUnits(selected)[0] : initialForm.inputUnit
    });
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError("");
    try {
      const payload = {
        ...form,
        expectedGuestCount: event?.expectedGuestCount ?? form.expectedGuestCount ?? 0
      };
      if (editingId) {
        await consumptionApi.update(editingId, payload);
      } else {
        await consumptionApi.create(id, payload);
      }
      reset();
      await load();
    } catch (err) {
      setError(resolveApiError(err));
    }
  };

  const remove = async (row: ConsumptionPlan) => {
    if (!window.confirm(`${row.productName} plani silinsin mi?`)) return;
    setError("");
    try {
      await consumptionApi.remove(row.id);
      await load();
    } catch (err) {
      setError(resolveApiError(err));
    }
  };

  const finalizeConsumption = async () => {
    setError("");
    try {
      await eventApi.finalizeConsumption(id);
      await load();
    } catch (err) {
      setError(resolveApiError(err));
    }
  };

  const expectedGuestCount = event?.expectedGuestCount ?? form.expectedGuestCount ?? 0;
  const selectedInventoryItem = inventoryItems.find((item) => item.id === Number(form.inventoryItemId)) ?? null;
  const inputUnitOptions = selectedInventoryItem ? compatibleUnits(selectedInventoryItem) : [];
  const convertedPerPerson = selectedInventoryItem
    ? convertToStockUnit(selectedInventoryItem, form.inputUnit, Number(form.estimatedConsumptionPerPerson || 0))
    : 0;
  const requiredPreview = convertedPerPerson
    * Number(expectedGuestCount || 0)
    * (1 + Number(form.wastePercentage || 0) / 100);
  const totalCost = requiredPreview * Number(selectedInventoryItem?.unitCost || 0);

  return (
    <div className="page-stack">
      <div className="page-heading">
        <div>
          <div className="eyebrow">Satin Alma Plani</div>
          <h2 className="page-title">Tuketim plani</h2>
          <p className="page-subtitle">
            Urunu secin, kisi basi hedefi ister sise ister ml ister gram bazli girin; sistem stok birimine cevirsin.
          </p>
        </div>
        <Link to={`/events/${id}`} className="btn-secondary">
          Etkinlik detayina don
        </Link>
      </div>

      {error && <p className="error-box">{error}</p>}

      {event && (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          <Metric title="Etkinlik kisi sayisi" value={event.expectedGuestCount} />
          <Metric
            title="Gelir modeli"
            value={
              event.revenueModel === "CLOSED_ORGANIZATION"
                ? "Kapali organizasyon"
                : event.revenueModel === "TICKETED_EVENT"
                  ? "Biletli etkinlik"
                  : "Karma etkinlik"
            }
          />
          <Metric title="Hedef ciro" value={formatMoney(event.targetRevenueAmount)} />
        </div>
      )}

      <section className="section-card">
        <div className="mb-4 flex items-center justify-between">
          <h3 className="text-xl font-black">{editingId ? "Plani duzenle" : "Plan kalemi ekle"}</h3>
          {editingId && (
            <button className="btn-secondary" onClick={reset}>
              Vazgec
            </button>
          )}
        </div>

        <form onSubmit={submit} className="form-grid">
          <Field label="Stok kalemi">
            <select
              className="input-field"
              value={form.inventoryItemId}
              onChange={(e) => {
                const selected = inventoryItems.find((item) => item.id === Number(e.target.value));
                setForm({
                  ...form,
                  inventoryItemId: Number(e.target.value),
                  inputUnit: selected ? compatibleUnits(selected)[0] : form.inputUnit
                });
              }}
              required
            >
              <option value={0} disabled>
                Stoktan kalem secin
              </option>
              {inventoryItems.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name}
                </option>
              ))}
            </select>
          </Field>

          <Field label="Maliyet kategorisi">
            <select
              className="input-field"
              value={form.category}
              onChange={(e) => setForm({ ...form, category: e.target.value })}
              required
            >
              {categories.map((category) => (
                <option key={category.id} value={category.name}>
                  {category.name}
                </option>
              ))}
            </select>
          </Field>

          <Field label="Kisi basi tuketim hedefi">
            <input
              className="input-field"
              type="number"
              step="0.01"
              value={form.estimatedConsumptionPerPerson}
              onChange={(e) => setForm({ ...form, estimatedConsumptionPerPerson: Number(e.target.value) })}
              required
            />
          </Field>

          <Field label="Olcu birimi">
            <select
              className="input-field"
              value={form.inputUnit}
              onChange={(e) => setForm({ ...form, inputUnit: e.target.value as InventoryUnit })}
              required
            >
              {inputUnitOptions.map((unit) => (
                <option key={unit} value={unit}>
                  {unitLabel(unit)}
                </option>
              ))}
            </select>
          </Field>

          <Field label="Beklenen kisi">
            <input className="input-field" type="number" value={expectedGuestCount} disabled />
          </Field>

          <Field label="Fire (%)">
            <input
              className="input-field"
              type="number"
              step="0.01"
              value={form.wastePercentage}
              onChange={(e) => setForm({ ...form, wastePercentage: Number(e.target.value) })}
              required
            />
          </Field>

          <Field label="Birim maliyet">
            <input className="input-field" type="number" step="0.01" value={selectedInventoryItem?.unitCost ?? 0} disabled />
          </Field>

          <Field label="Stok birimi">
            <input
              className="input-field"
              value={selectedInventoryItem ? unitLabel(selectedInventoryItem.unit) : ""}
              disabled
              placeholder="Kalem secildiginde dolar"
            />
          </Field>

          <Field label="Not">
            <input
              className="input-field"
              value={form.notes ?? ""}
              onChange={(e) => setForm({ ...form, notes: e.target.value })}
            />
          </Field>

          <div className="rounded-2xl bg-slate-50 px-4 py-3">
            <div className="field-label">Kisi basi donusen miktar</div>
            <div className="font-black text-slate-900">
              {convertedPerPerson.toFixed(4)} {selectedInventoryItem ? unitLabel(selectedInventoryItem.unit) : ""}
            </div>
          </div>

          <div className="rounded-2xl bg-amber-50 px-4 py-3">
            <div className="field-label">Gerekli miktar</div>
            <div className="font-black text-amber-900">
              {requiredPreview.toFixed(2)} {selectedInventoryItem ? unitLabel(selectedInventoryItem.unit) : ""}
            </div>
          </div>

          <div className="rounded-2xl bg-emerald-50 px-4 py-3">
            <div className="field-label">Toplam maliyet</div>
            <div className="font-black text-emerald-900">{formatMoney(totalCost)}</div>
          </div>

          <button className="btn-primary xl:col-span-3" disabled={inventoryItems.length === 0}>
            {editingId ? "Kaydet" : "Plan ekle"}
          </button>
        </form>

        {inventoryItems.length === 0 && (
          <p className="mt-3 text-sm text-amber-700">Once Stok / Fire ekranindan stok kalemi ekleyin.</p>
        )}
      </section>

      <section className="section-card">
        <div className="mb-4 flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
          <div>
            <h3 className="text-xl font-black">Plan listesi</h3>
            <p className="text-sm text-slate-500">
              Finalize edildiginde her tuketim kalemi maliyetlere ayri satir olarak aktarilir.
            </p>
          </div>
          <button className="btn-success" onClick={finalizeConsumption} disabled={items.length === 0}>
            Kalemleri maliyete aktar
          </button>
        </div>

        {items.length === 0 ? (
          <div className="empty-state">Henuz tuketim plani yok.</div>
        ) : (
          <div className="data-table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Urun</th>
                  <th>Kategori</th>
                  <th>Kisi basi</th>
                  <th>Fire</th>
                  <th>Gerekli miktar</th>
                  <th>Toplam maliyet</th>
                  <th>Islemler</th>
                </tr>
              </thead>
              <tbody>
                {items.map((item) => (
                  <tr key={item.id}>
                    <td className="font-bold">{item.productName}</td>
                    <td>{item.category}</td>
                    <td>{item.estimatedConsumptionPerPerson} {unitLabel(item.inputUnit)}</td>
                    <td>%{item.wastePercentage}</td>
                    <td>{Number(item.requiredQuantity).toFixed(2)} {item.stockUnit ? unitLabel(item.stockUnit) : ""}</td>
                    <td className="font-black">{formatMoney(item.totalCost)}</td>
                    <td>
                      <div className="flex gap-2">
                        <button
                          className="btn-secondary !px-3 !py-2"
                          onClick={() => {
                            setEditingId(item.id);
                            setForm(toForm(item));
                            window.scrollTo({ top: 0, behavior: "smooth" });
                          }}
                        >
                          Duzenle
                        </button>
                        <button
                          className="rounded-2xl bg-red-50 px-3 py-2 text-sm font-bold text-red-700"
                          onClick={() => remove(item)}
                        >
                          Sil
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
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

function Metric({ title, value }: { title: string; value: string | number }) {
  return (
    <div className="metric-card">
      <div className="metric-label">{title}</div>
      <div className="metric-value">{value}</div>
    </div>
  );
}

function compatibleUnits(item: InventoryItem): InventoryUnit[] {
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
      return "Sise";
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
