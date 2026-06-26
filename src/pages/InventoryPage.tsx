import { useEffect, useMemo, useState, type FormEvent, type ReactNode } from "react";
import { inventoryApi } from "../api/inventoryApi";
import type { ApiResponse } from "../types/api";
import { resolveApiError } from "../types/api";
import type {
  InventoryItem,
  InventoryItemRequest,
  InventoryMovement,
  InventoryMovementRequest,
  InventoryMovementType,
  InventoryUnit,
} from "../types/inventory";
import { formatMoney } from "../utils";

const today = () => new Date().toISOString().slice(0, 10);

const unitLabels: Record<InventoryUnit, string> = {
  BOTTLE: "Şişe",
  MILLILITER: "Mililitre",
  GRAM: "Gram",
  PIECE: "Adet",
  LITER: "Litre",
  KILOGRAM: "Kilogram",
};

const movementLabels: Record<InventoryMovementType, string> = {
  IN: "Stok girişi",
  OUT: "Stok çıkışı",
  ADJUSTMENT: "Sayım düzeltmesi",
};

const initialItem: InventoryItemRequest = {
  name: "",
  category: "",
  unit: "BOTTLE",
  unitCost: 0,
  currentQuantity: 0,
  minimumQuantity: 0,
  bottleVolumeMl: null,
};

const initialMovement: InventoryMovementRequest = {
  inventoryItemId: 0,
  movementType: "IN",
  movementDate: today(),
  quantity: 0,
  unitCost: null,
  notes: "",
};

type InventoryTab = "items" | "critical" | "movements";

const tabs: Array<{ value: InventoryTab; label: string; description: string }> = [
  {
    value: "items",
    label: "Stok Kartları",
    description: "Ürün, birim ve minimum seviye",
  },
  {
    value: "critical",
    label: "Kritik Stok",
    description: "Minimum seviyenin altındaki ürünler",
  },
  {
    value: "movements",
    label: "Stok Hareketleri",
    description: "Giriş, çıkış ve sayım düzeltmeleri",
  },
];

export function InventoryPage() {
  const [items, setItems] = useState<InventoryItem[]>([]);
  const [movements, setMovements] = useState<InventoryMovement[]>([]);
  const [itemForm, setItemForm] = useState<InventoryItemRequest>(initialItem);
  const [movementForm, setMovementForm] = useState<InventoryMovementRequest>(initialMovement);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [activeTab, setActiveTab] = useState<InventoryTab>("items");
  const [search, setSearch] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const load = async () => {
    const [itemRes, movementRes] = await Promise.all([
      inventoryApi.items(),
      inventoryApi.movements(),
    ]);

    const itemRows = (itemRes.data as ApiResponse<InventoryItem[]>).data ?? [];
    const movementRows = (movementRes.data as ApiResponse<InventoryMovement[]>).data ?? [];

    setItems(itemRows);
    setMovements(movementRows);
    setMovementForm((previous) => ({
      ...previous,
      inventoryItemId: previous.inventoryItemId || itemRows[0]?.id || 0,
    }));
  };

  useEffect(() => {
    load().catch((err) => setError(resolveApiError(err)));
  }, []);

  const belowMinimumItems = useMemo(
    () => items.filter((item) => item.belowMinimum),
    [items]
  );

  const latestMovement = movements[0] ?? null;

  const totalStockValue = useMemo(
    () =>
      items.reduce(
        (sum, item) => sum + Number(item.currentQuantity || 0) * Number(item.unitCost || 0),
        0
      ),
    [items]
  );

  const monthlyOutQuantity = useMemo(
    () =>
      movements
        .filter((movement) => movement.movementType === "OUT")
        .reduce((sum, movement) => sum + Number(movement.quantity || 0), 0),
    [movements]
  );

  const filteredItems = useMemo(() => {
    const normalizedSearch = search.trim().toLocaleLowerCase("tr-TR");

    return items
      .filter((item) => {
        if (activeTab === "critical") return item.belowMinimum;
        return true;
      })
      .filter((item) => {
        if (!normalizedSearch) return true;

        return [item.name, item.category, item.unit]
          .filter(Boolean)
          .join(" ")
          .toLocaleLowerCase("tr-TR")
          .includes(normalizedSearch);
      });
  }, [activeTab, items, search]);

  const filteredMovements = useMemo(() => {
    const normalizedSearch = search.trim().toLocaleLowerCase("tr-TR");

    return movements.filter((movement) => {
      if (!normalizedSearch) return true;

      return [movement.itemName, movement.movementType, movement.notes]
        .filter(Boolean)
        .join(" ")
        .toLocaleLowerCase("tr-TR")
        .includes(normalizedSearch);
    });
  }, [movements, search]);

  const saveItem = async (event: FormEvent) => {
    event.preventDefault();

    setLoading(true);
    setError("");

    try {
      const payload: InventoryItemRequest = {
        ...itemForm,
        name: itemForm.name.trim(),
        category: itemForm.category?.trim() || null,
        unitCost: Number(itemForm.unitCost || 0),
        currentQuantity: Number(itemForm.currentQuantity || 0),
        minimumQuantity: Number(itemForm.minimumQuantity || 0),
        bottleVolumeMl:
          itemForm.unit === "BOTTLE" ? Number(itemForm.bottleVolumeMl || 0) || null : null,
      };

      if (editingId) {
        await inventoryApi.updateItem(editingId, payload);
      } else {
        await inventoryApi.createItem(payload);
      }

      resetItemForm();
      await load();
    } catch (err) {
      setError(resolveApiError(err));
    } finally {
      setLoading(false);
    }
  };

  const saveMovement = async (event: FormEvent) => {
    event.preventDefault();

    if (!movementForm.inventoryItemId) {
      setError("Stok hareketi kaydetmek için önce ürün seçin.");
      return;
    }

    setLoading(true);
    setError("");

    try {
      await inventoryApi.createMovement({
        ...movementForm,
        inventoryItemId: Number(movementForm.inventoryItemId),
        eventId: movementForm.eventId || null,
        quantity: Number(movementForm.quantity || 0),
        unitCost:
          movementForm.movementType === "IN" && movementForm.unitCost !== null
            ? Number(movementForm.unitCost || 0)
            : null,
        notes: movementForm.notes?.trim() || null,
      });

      setMovementForm({ ...initialMovement, inventoryItemId: items[0]?.id || 0 });
      await load();
      setActiveTab("movements");
    } catch (err) {
      setError(resolveApiError(err));
    } finally {
      setLoading(false);
    }
  };

  const editItem = (item: InventoryItem) => {
    setEditingId(item.id);
    setItemForm({
      name: item.name,
      category: item.category || "",
      unit: item.unit,
      unitCost: item.unitCost,
      currentQuantity: item.currentQuantity,
      minimumQuantity: item.minimumQuantity,
      bottleVolumeMl: item.bottleVolumeMl,
    });
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const deleteItem = async (item: InventoryItem) => {
    if (!window.confirm(`${item.name} stok kartı silinsin mi?`)) return;

    setLoading(true);
    setError("");

    try {
      await inventoryApi.deleteItem(item.id);
      await load();
    } catch (err) {
      setError(resolveApiError(err));
    } finally {
      setLoading(false);
    }
  };

  const resetItemForm = () => {
    setEditingId(null);
    setItemForm(initialItem);
  };

  return (
    <div className="space-y-5">
      <section className="rounded-[2rem] bg-white p-6 shadow-sm">
        <div className="flex flex-col gap-5 lg:flex-row lg:items-start lg:justify-between">
          <div>
            <p className="text-xs font-black uppercase tracking-[0.3em] text-orange-500">Stok</p>
            <h1 className="mt-2 text-3xl font-black text-slate-950">Stok ve Ürün Takibi</h1>
            <p className="mt-1 max-w-3xl text-sm font-semibold text-slate-500">
              Ürün kartlarını, güncel stok miktarlarını, kritik seviyeleri ve stok giriş/çıkışlarını sade şekilde yönetin.
              Etkinlik tüketimleri kapanış akışında stoktan düşülür.
            </p>
          </div>

          <div className="rounded-3xl border border-orange-200 bg-orange-50 p-4 text-sm font-semibold text-orange-900 lg:w-80">
            <div className="font-black">Kullanım mantığı</div>
            <p className="mt-1">
              Bu ekran ürün kartı ve depo hareketleri içindir. Etkinlik tüketimi ve fire işlemleri etkinlik kapanışında yapılır.
            </p>
          </div>
        </div>
      </section>

      {error && <p className="error-box">{error}</p>}

      <section className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        <Metric title="Stok kalemi" value={items.length} hint="Tanımlı ürün sayısı" />
        <Metric
          title="Kritik stok"
          value={belowMinimumItems.length}
          hint="Minimum seviyenin altı"
          tone={belowMinimumItems.length > 0 ? "bad" : "good"}
        />
        <Metric title="Tahmini stok değeri" value={formatMoney(totalStockValue)} hint="Miktar x birim maliyet" />
        <Metric
          title="Son hareket"
          value={latestMovement?.itemName || "-"}
          hint={latestMovement ? movementLabels[latestMovement.movementType] : "Kayıt yok"}
        />
      </section>

      <section className="grid gap-5 xl:grid-cols-[420px_1fr]">
        <div className="space-y-5">
          <div className="rounded-[2rem] bg-white p-6 shadow-sm">
            <div className="mb-5 flex items-start justify-between gap-3">
              <div>
                <h2 className="text-xl font-black text-slate-950">
                  {editingId ? "Stok Kartını Düzenle" : "Yeni Stok Kartı"}
                </h2>
                <p className="mt-1 text-sm font-semibold text-slate-500">
                  Ürün adı, birim, maliyet ve minimum stok seviyesini tanımlayın.
                </p>
              </div>

              {editingId && (
                <button type="button" className="btn-secondary !px-4 !py-2" onClick={resetItemForm}>
                  Vazgeç
                </button>
              )}
            </div>

            <form onSubmit={saveItem} className="space-y-4">
              <Field label="Ürün adı">
                <input
                  className="input-field"
                  value={itemForm.name}
                  onChange={(event) => setItemForm({ ...itemForm, name: event.target.value })}
                  placeholder="Örn. Rakı, viski, meze, bardak"
                  required
                />
              </Field>

              <Field label="Kategori">
                <input
                  className="input-field"
                  value={itemForm.category ?? ""}
                  onChange={(event) => setItemForm({ ...itemForm, category: event.target.value })}
                  placeholder="Örn. İçki, yiyecek, teknik, sarf"
                />
              </Field>

              <div className="grid gap-4 md:grid-cols-2">
                <Field label="Birim">
                  <select
                    className="input-field"
                    value={itemForm.unit}
                    onChange={(event) =>
                      setItemForm({
                        ...itemForm,
                        unit: event.target.value as InventoryUnit,
                        bottleVolumeMl: event.target.value === "BOTTLE" ? itemForm.bottleVolumeMl : null,
                      })
                    }
                  >
                    {Object.entries(unitLabels).map(([value, label]) => (
                      <option key={value} value={value}>
                        {label}
                      </option>
                    ))}
                  </select>
                </Field>

                <Field label="Birim maliyet">
                  <input
                    className="input-field"
                    type="number"
                    min="0"
                    step="0.01"
                    value={itemForm.unitCost}
                    onChange={(event) => setItemForm({ ...itemForm, unitCost: Number(event.target.value) })}
                  />
                </Field>
              </div>

              <div className="grid gap-4 md:grid-cols-2">
                <Field label="Mevcut miktar">
                  <input
                    className="input-field"
                    type="number"
                    min="0"
                    step="0.0001"
                    value={itemForm.currentQuantity}
                    onChange={(event) => setItemForm({ ...itemForm, currentQuantity: Number(event.target.value) })}
                  />
                </Field>

                <Field label="Minimum miktar">
                  <input
                    className="input-field"
                    type="number"
                    min="0"
                    step="0.0001"
                    value={itemForm.minimumQuantity}
                    onChange={(event) => setItemForm({ ...itemForm, minimumQuantity: Number(event.target.value) })}
                  />
                </Field>
              </div>

              {itemForm.unit === "BOTTLE" && (
                <Field label="Şişe hacmi / ml">
                  <input
                    className="input-field"
                    type="number"
                    min="0"
                    step="1"
                    value={itemForm.bottleVolumeMl ?? ""}
                    onChange={(event) =>
                      setItemForm({ ...itemForm, bottleVolumeMl: Number(event.target.value) || null })
                    }
                    placeholder="Örn. 700"
                  />
                </Field>
              )}

              <button className="btn-primary w-full" disabled={loading}>
                {loading ? "Kaydediliyor..." : editingId ? "Stok Kartını Kaydet" : "Stok Kartı Oluştur"}
              </button>
            </form>
          </div>

          <div className="rounded-[2rem] bg-white p-6 shadow-sm">
            <h2 className="text-xl font-black text-slate-950">Stok Hareketi Ekle</h2>
            <p className="mt-1 text-sm font-semibold text-slate-500">
              Depoya giriş, çıkış veya sayım düzeltmesi kaydedin.
            </p>

            <form onSubmit={saveMovement} className="mt-5 space-y-4">
              <Field label="Ürün">
                <select
                  className="input-field"
                  value={movementForm.inventoryItemId || ""}
                  onChange={(event) =>
                    setMovementForm({ ...movementForm, inventoryItemId: Number(event.target.value) })
                  }
                  required
                >
                  {items.length === 0 && <option value="">Önce stok kartı oluşturun</option>}
                  {items.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.name}
                    </option>
                  ))}
                </select>
              </Field>

              <div className="grid gap-4 md:grid-cols-2">
                <Field label="Hareket tipi">
                  <select
                    className="input-field"
                    value={movementForm.movementType}
                    onChange={(event) =>
                      setMovementForm({
                        ...movementForm,
                        movementType: event.target.value as InventoryMovementType,
                        unitCost: event.target.value === "IN" ? movementForm.unitCost : null,
                      })
                    }
                  >
                    {Object.entries(movementLabels).map(([value, label]) => (
                      <option key={value} value={value}>
                        {label}
                      </option>
                    ))}
                  </select>
                </Field>

                <Field label="Tarih">
                  <input
                    className="input-field"
                    type="date"
                    value={movementForm.movementDate}
                    onChange={(event) => setMovementForm({ ...movementForm, movementDate: event.target.value })}
                  />
                </Field>
              </div>

              <div className="grid gap-4 md:grid-cols-2">
                <Field label="Miktar">
                  <input
                    className="input-field"
                    type="number"
                    min="0"
                    step="0.0001"
                    value={movementForm.quantity}
                    onChange={(event) => setMovementForm({ ...movementForm, quantity: Number(event.target.value) })}
                  />
                </Field>

                {movementForm.movementType === "IN" && (
                  <Field label="Birim maliyet">
                    <input
                      className="input-field"
                      type="number"
                      min="0"
                      step="0.01"
                      value={movementForm.unitCost ?? ""}
                      onChange={(event) =>
                        setMovementForm({
                          ...movementForm,
                          unitCost: event.target.value ? Number(event.target.value) : null,
                        })
                      }
                      placeholder="Boşsa ürün maliyeti kullanılır"
                    />
                  </Field>
                )}
              </div>

              <Field label="Not">
                <textarea
                  className="input-field min-h-20"
                  value={movementForm.notes ?? ""}
                  onChange={(event) => setMovementForm({ ...movementForm, notes: event.target.value })}
                  placeholder="Hareketle ilgili kısa not..."
                />
              </Field>

              <button className="btn-primary w-full" disabled={loading || items.length === 0}>
                {loading ? "Kaydediliyor..." : "Stok Hareketi Kaydet"}
              </button>
            </form>
          </div>
        </div>

        <div className="rounded-[2rem] bg-white p-6 shadow-sm">
          <div className="flex flex-col gap-4 xl:flex-row xl:items-start xl:justify-between">
            <div>
              <h2 className="text-xl font-black text-slate-950">Stok Durumu</h2>
              <p className="mt-1 text-sm font-semibold text-slate-500">
                Ürünleri, kritik stokları ve son stok hareketlerini buradan takip edin.
              </p>
            </div>

            <div className="w-full xl:w-80">
              <input
                className="input-field"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Ürün veya kategori ara..."
              />
            </div>
          </div>

          <div className="mt-5 grid gap-2 md:grid-cols-3">
            {tabs.map((tab) => (
              <button
                key={tab.value}
                type="button"
                onClick={() => setActiveTab(tab.value)}
                className={
                  activeTab === tab.value
                    ? "rounded-3xl bg-slate-950 p-4 text-left text-white"
                    : "rounded-3xl border border-stone-200 bg-white p-4 text-left text-slate-700 transition hover:bg-stone-50"
                }
              >
                <div className="text-sm font-black">{tab.label}</div>
                <div
                  className={
                    activeTab === tab.value
                      ? "mt-1 text-xs font-semibold text-slate-300"
                      : "mt-1 text-xs font-semibold text-slate-500"
                  }
                >
                  {tab.description}
                </div>
              </button>
            ))}
          </div>

          <div className="mt-5">
            {activeTab === "movements" ? (
              <MovementList movements={filteredMovements} />
            ) : filteredItems.length === 0 ? (
              <EmptyState text={activeTab === "critical" ? "Kritik stokta ürün yok." : "Stok kartı bulunamadı."} />
            ) : (
              <div className="grid gap-3">
                {filteredItems.map((item) => (
                  <InventoryItemCard
                    key={item.id}
                    item={item}
                    onEdit={() => editItem(item)}
                    onDelete={() => void deleteItem(item)}
                  />
                ))}
              </div>
            )}
          </div>
        </div>
      </section>

      <section className="grid gap-4 xl:grid-cols-3">
        <InfoPanel
          title="Kritik stok takibi"
          description="Minimum seviyenin altına inen ürünler satın alma veya hazırlık sürecinde kontrol edilmelidir."
          value={belowMinimumItems.length}
          hint="Kritik stok sayısı"
        />
        <InfoPanel
          title="Etkinlik tüketimi"
          description="Etkinlikte kullanılan ürünler kapanış ekranındaki stok ve fire kontrolüyle stoktan düşülür."
          value={formatNumber(monthlyOutQuantity)}
          hint="Toplam çıkış miktarı"
        />
        <InfoPanel
          title="Stok değeri"
          description="Mevcut miktar ve birim maliyete göre yaklaşık stok değeridir."
          value={formatMoney(totalStockValue)}
          hint="Yaklaşık değer"
        />
      </section>
    </div>
  );
}

function InventoryItemCard({
  item,
  onEdit,
  onDelete,
}: {
  item: InventoryItem;
  onEdit: () => void;
  onDelete: () => void;
}) {
  return (
    <div className="rounded-3xl border border-stone-200 bg-white p-4">
      <div className="flex flex-col gap-4 xl:flex-row xl:items-center xl:justify-between">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-base font-black text-slate-950">{item.name}</h3>
            {item.category && (
              <span className="rounded-full bg-stone-100 px-3 py-1 text-xs font-black text-slate-600">
                {item.category}
              </span>
            )}
            <span
              className={
                item.belowMinimum
                  ? "rounded-full bg-red-50 px-3 py-1 text-xs font-black text-red-700"
                  : "rounded-full bg-emerald-50 px-3 py-1 text-xs font-black text-emerald-700"
              }
            >
              {item.belowMinimum ? "Kritik stok" : "Yeterli"}
            </span>
          </div>

          <div className="mt-3 grid gap-2 text-sm font-semibold text-slate-600 md:grid-cols-2 xl:grid-cols-4">
            <span>Birim: {unitLabels[item.unit]}</span>
            <span>Miktar: {formatNumber(item.currentQuantity)}</span>
            <span>Minimum: {formatNumber(item.minimumQuantity)}</span>
            <span>Maliyet: {formatMoney(item.unitCost)}</span>
          </div>

          {item.unit === "BOTTLE" && item.bottleVolumeMl && (
            <p className="mt-2 text-xs font-bold text-slate-400">Şişe hacmi: {formatNumber(item.bottleVolumeMl)} ml</p>
          )}
        </div>

        <div className="flex shrink-0 gap-2">
          <button type="button" className="btn-secondary !px-4 !py-2" onClick={onEdit}>
            Düzenle
          </button>
          <button
            type="button"
            className="rounded-2xl bg-red-50 px-4 py-2 text-sm font-black text-red-700 transition hover:bg-red-100"
            onClick={onDelete}
          >
            Sil
          </button>
        </div>
      </div>
    </div>
  );
}

function MovementList({ movements }: { movements: InventoryMovement[] }) {
  if (movements.length === 0) return <EmptyState text="Stok hareketi bulunamadı." />;

  return (
    <div className="grid gap-3">
      {movements.slice(0, 30).map((movement) => (
        <div key={movement.id} className="rounded-3xl border border-stone-200 bg-white p-4">
          <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-base font-black text-slate-950">{movement.itemName || "Stok hareketi"}</h3>
                <span className={movementPillClass(movement.movementType)}>{movementLabels[movement.movementType]}</span>
              </div>
              <div className="mt-2 flex flex-wrap gap-x-5 gap-y-1 text-sm font-semibold text-slate-500">
                <span>Tarih: {movement.movementDate}</span>
                <span>
                  Miktar: {formatNumber(movement.quantity)} {movement.unit ? unitLabels[movement.unit] : ""}
                </span>
                <span>Tutar: {formatMoney(movement.totalAmount)}</span>
              </div>
              {movement.notes && <p className="mt-2 text-sm font-semibold text-slate-500">{movement.notes}</p>}
            </div>
          </div>
        </div>
      ))}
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

function Metric({
  title,
  value,
  hint,
  tone = "default",
}: {
  title: string;
  value: string | number;
  hint?: string;
  tone?: "default" | "good" | "bad";
}) {
  return (
    <div className="rounded-[2rem] bg-white p-5 shadow-sm">
      <div className="text-xs font-black uppercase tracking-[0.2em] text-slate-400">{title}</div>
      <div
        className={
          tone === "good"
            ? "mt-3 text-2xl font-black text-emerald-700"
            : tone === "bad"
              ? "mt-3 text-2xl font-black text-red-700"
              : "mt-3 text-2xl font-black text-slate-950"
        }
      >
        {value}
      </div>
      {hint && <div className="mt-1 text-sm font-semibold text-slate-500">{hint}</div>}
    </div>
  );
}

function InfoPanel({
  title,
  description,
  value,
  hint,
}: {
  title: string;
  description: string;
  value: string | number;
  hint: string;
}) {
  return (
    <div className="rounded-[2rem] bg-white p-5 shadow-sm">
      <div className="text-sm font-black text-slate-950">{title}</div>
      <p className="mt-1 min-h-10 text-sm font-semibold text-slate-500">{description}</p>
      <div className="mt-4 text-2xl font-black text-slate-950">{value}</div>
      <div className="mt-1 text-xs font-bold text-slate-400">{hint}</div>
    </div>
  );
}

function EmptyState({ text }: { text: string }) {
  return (
    <div className="rounded-3xl border border-dashed border-stone-300 bg-stone-50 p-8 text-center text-sm font-bold text-slate-500">
      {text}
    </div>
  );
}

function movementPillClass(type: InventoryMovementType) {
  if (type === "IN") return "rounded-full bg-emerald-50 px-3 py-1 text-xs font-black text-emerald-700";
  if (type === "OUT") return "rounded-full bg-orange-50 px-3 py-1 text-xs font-black text-orange-700";
  return "rounded-full bg-blue-50 px-3 py-1 text-xs font-black text-blue-700";
}

function formatNumber(value?: number | null) {
  return new Intl.NumberFormat("tr-TR", {
    maximumFractionDigits: 4,
  }).format(Number(value || 0));
}