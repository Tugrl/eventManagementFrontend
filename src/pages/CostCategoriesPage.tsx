import { useEffect, useState, type FormEvent } from "react";
import { costApi } from "../api/costApi";
import type { ApiResponse } from "../types/api";
import { resolveApiError } from "../types/api";
import type { CostCategory } from "../types/cost";

export function CostCategoriesPage() {
  const [items, setItems] = useState<CostCategory[]>([]);
  const [form, setForm] = useState({ name: "", description: "" });
  const [error, setError] = useState("");

  const load = async () => {
    const res = await costApi.categories();
    setItems((res.data as ApiResponse<CostCategory[]>).data);
  };

  useEffect(() => { load().catch((err) => setError(resolveApiError(err))); }, []);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError("");
    try {
      await costApi.createCategory(form);
      setForm({ name: "", description: "" });
      await load();
    } catch (err) { setError(resolveApiError(err, "Kategori eklenemedi. Bu işlem için admin yetkisi gerekir.")); }
  };

  return (
    <div className="page-stack">
      <div className="page-heading"><div><div className="eyebrow">Etkinlik Maliyet Kategorileri</div><h2 className="page-title">Etkinlik gider sözlüğü</h2><p className="page-subtitle">Etkinlik içinde kullanılan varsayılan gider kategorilerini görüntüleyin, yönetici olarak yeni kategori ekleyin.</p></div></div>
      {error && <p className="error-box">{error}</p>}
      <section className="section-card"><h3 className="mb-4 text-xl font-black">Yeni kategori</h3><form onSubmit={submit} className="form-grid"><label><span className="field-label">Kategori adı</span><input className="input-field" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required /></label><label className="xl:col-span-2"><span className="field-label">Açıklama</span><input className="input-field" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} /></label><button className="btn-primary">Kategori ekle</button></form></section>
      <section className="section-card"><h3 className="mb-4 text-xl font-black">Kategoriler</h3>{items.length === 0 ? <div className="empty-state">Kategori bulunamadı.</div> : <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">{items.map((item) => <div key={item.id} className="rounded-3xl border border-stone-200 bg-white p-4"><div className="flex items-start justify-between gap-3"><div><div className="font-black text-slate-950">{item.name}</div><div className="mt-1 text-sm text-slate-500">{item.description || "Açıklama yok"}</div></div><span className={item.isDefault ? "status-pill bg-amber-100 text-amber-800" : "status-pill bg-slate-100 text-slate-700"}>{item.isDefault ? "Varsayılan" : "Özel"}</span></div></div>)}</div>}</section>
    </div>
  );
}
