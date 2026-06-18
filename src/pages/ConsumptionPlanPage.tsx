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
import type { InventoryItem } from "../types/inventory";
import { formatMoney } from "../utils";

const initialForm: ConsumptionPlanRequest = {
  inventoryItemId: 0,
  category: "İçki",
  estimatedConsumptionPerPerson: 1,
  wastePercentage: 10,
  notes: ""
};

const toForm = (item: ConsumptionPlan): ConsumptionPlanRequest => ({
  inventoryItemId: item.inventoryItemId ?? 0,
  category: item.category,
  estimatedConsumptionPerPerson: item.estimatedConsumptionPerPerson,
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

    setForm((prev) => ({
      ...prev,
      category: prev.category || categoryRows[0]?.name || "",
      inventoryItemId: prev.inventoryItemId || stockRows[0]?.id || 0
    }));
  };

  useEffect(() => {
    load().catch((err) => setError(resolveApiError(err)));
  }, [id]);

  const reset = () => {
    setEditingId(null);
    setForm({
      ...initialForm,
      category: categories[0]?.name || initialForm.category,
      inventoryItemId: inventoryItems[0]?.id || 0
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
    if (!window.confirm(`${row.productName} planı silinsin mi?`)) return;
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
  const requiredPreview =
    Number(form.estimatedConsumptionPerPerson || 0) *
    Number(expectedGuestCount || 0) *
    (1 + Number(form.wastePercentage || 0) / 100);
  const totalCost = requiredPreview * Number(selectedInventoryItem?.unitCost || 0);

  return (
    <div className="page-stack">
      <div className="page-heading">
        <div>
          <div className="eyebrow">Satın Alma Planı</div>
          <h2 className="page-title">Tüketim planı</h2>
          <p className="page-subtitle">
            Tüketim planını stoktan seçilen kalemlerle kurun; kişi sayısı ve birim maliyet otomatik gelsin.
          </p>
        </div>
        <Link to={`/events/${id}`} className="btn-secondary">
          Etkinlik detayına dön
        </Link>
      </div>

      {error && <p className="error-box">{error}</p>}

      {event && (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          <Metric title="Etkinlik kişi sayısı" value={event.expectedGuestCount} />
          <Metric
            title="Gelir modeli"
            value={
              event.revenueModel === "CLOSED_ORGANIZATION"
                ? "Kapalı organizasyon"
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
          <h3 className="text-xl font-black">{editingId ? "Planı düzenle" : "Plan kalemi ekle"}</h3>
          {editingId && (
            <button className="btn-secondary" onClick={reset}>
              Vazgeç
            </button>
          )}
        </div>

        <form onSubmit={submit} className="form-grid">
          <Field label="Stok kalemi">
            <select
              className="input-field"
              value={form.inventoryItemId}
              onChange={(e) => setForm({ ...form, inventoryItemId: Number(e.target.value) })}
              required
            >
              <option value={0} disabled>
                Stoktan kalem seçin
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

          <Field label="Kişi başı tüketim">
            <input
              className="input-field"
              type="number"
              step="0.01"
              value={form.estimatedConsumptionPerPerson}
              onChange={(e) => setForm({ ...form, estimatedConsumptionPerPerson: Number(e.target.value) })}
              required
            />
          </Field>

          <Field label="Beklenen kişi">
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
              placeholder="Kalem seçildiğinde dolar"
            />
          </Field>

          <Field label="Not">
            <input
              className="input-field"
              value={form.notes ?? ""}
              onChange={(e) => setForm({ ...form, notes: e.target.value })}
            />
          </Field>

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
          <p className="mt-3 text-sm text-amber-700">Önce Stok / Fire ekranından stok kalemi ekleyin.</p>
        )}
      </section>

      <section className="section-card">
        <div className="mb-4 flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
          <div>
            <h3 className="text-xl font-black">Plan listesi</h3>
            <p className="text-sm text-slate-500">
              Finalize edildiğinde her tüketim kalemi maliyetlere ayrı satır olarak aktarılır. Sonra maliyetler ekranında tüm giderleri finalize edin.
            </p>
          </div>
          <button className="btn-success" onClick={finalizeConsumption} disabled={items.length === 0}>
            Kalemleri maliyete aktar
          </button>
        </div>

        {items.length === 0 ? (
          <div className="empty-state">Henüz tüketim planı yok.</div>
        ) : (
          <div className="data-table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Ürün</th>
                  <th>Kategori</th>
                  <th>Kişi başı</th>
                  <th>Fire</th>
                  <th>Gerekli miktar</th>
                  <th>Toplam maliyet</th>
                  <th>İşlemler</th>
                </tr>
              </thead>
              <tbody>
                {items.map((item) => (
                  <tr key={item.id}>
                    <td className="font-bold">{item.productName}</td>
                    <td>{item.category}</td>
                    <td>{item.estimatedConsumptionPerPerson}</td>
                    <td>%{item.wastePercentage}</td>
                    <td>{Number(item.requiredQuantity).toFixed(2)}</td>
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
                          Düzenle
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

function unitLabel(unit: InventoryItem["unit"]) {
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
