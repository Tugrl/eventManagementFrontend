import { useEffect, useState, type FormEvent } from "react";
import { authApi } from "../api/authApi";
import { userApi } from "../api/userApi";
import type { ApiResponse } from "../types/api";
import { resolveApiError } from "../types/api";
import type { AuthUser } from "../types/auth";
import { pillClass, statusLabel } from "../utils";

type ManagedUser = AuthUser & { isActive: boolean };
const initialForm = { fullName: "", email: "", password: "123456" };

export function UsersPage() {
  const [me, setMe] = useState<AuthUser | null>(null);
  const [items, setItems] = useState<ManagedUser[]>([]);
  const [form, setForm] = useState(initialForm);
  const [error, setError] = useState("");

  const load = async () => {
    const meRes = await authApi.me();
    setMe((meRes.data as ApiResponse<AuthUser>).data);
    const listRes = await userApi.list();
    setItems((listRes.data as ApiResponse<ManagedUser[]>).data);
  };

  useEffect(() => { load().catch((err) => setError(resolveApiError(err, "Kullanıcı yönetimi için admin yetkisi gerekir."))); }, []);

  const create = async (e: FormEvent) => {
    e.preventDefault(); setError("");
    try { await userApi.create(form); setForm(initialForm); await load(); } catch (err) { setError(resolveApiError(err)); }
  };

  const update = async (user: ManagedUser, patch: Partial<Pick<ManagedUser, "role" | "isActive">>) => {
    setError("");
    try { await userApi.update(user.id, { role: patch.role ?? user.role, isActive: patch.isActive ?? user.isActive }); await load(); } catch (err) { setError(resolveApiError(err)); }
  };

  const deactivate = async (user: ManagedUser) => {
    if (!window.confirm(`${user.fullName} silinsin mi?`)) return;
    setError("");
    try { await userApi.deactivate(user.id); await load(); } catch (err) { setError(resolveApiError(err)); }
  };

  return <div className="page-stack">
    <div className="page-heading"><div><div className="eyebrow">Kullanıcı Yönetimi</div><h2 className="page-title">Rol ve erişim</h2><p className="page-subtitle">Yeni kullanıcı oluşturun, rolünü değiştirin veya pasif hale getirin. Bu ekran admin yetkisi gerektirir.</p></div></div>
    {error && <p className="error-box">{error}</p>}
    {me && <section className="section-card"><h3 className="mb-4 text-xl font-black">Oturum</h3><div className="grid grid-cols-1 gap-4 md:grid-cols-3"><Metric title="Ad" value={me.fullName} /><Metric title="E-posta" value={me.email} /><Metric title="Rol" value={statusLabel(me.role)} /></div></section>}
    <section className="section-card"><h3 className="mb-4 text-xl font-black">Yeni kullanıcı</h3><form onSubmit={create} className="form-grid"><label><span className="field-label">Ad soyad</span><input className="input-field" value={form.fullName} onChange={(e) => setForm({ ...form, fullName: e.target.value })} required /></label><label><span className="field-label">E-posta</span><input className="input-field" type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} required /></label><label><span className="field-label">Şifre</span><input className="input-field" type="password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} minLength={6} required /></label><button className="btn-primary">Kullanıcı oluştur</button></form></section>
    <section className="section-card"><h3 className="mb-4 text-xl font-black">Kullanıcılar</h3>{items.length === 0 ? <div className="empty-state">Kullanıcı bulunamadı veya yetkiniz yok.</div> : <div className="data-table-wrap"><table className="data-table"><thead><tr><th>Kullanıcı</th><th>Rol</th><th>Durum</th><th>İşlemler</th></tr></thead><tbody>{items.map((user) => <tr key={user.id}><td><div className="font-bold">{user.fullName}</div><div className="text-xs text-slate-500">{user.email}</div></td><td><select className="input-field !w-36 !px-2 !py-2" value={user.role} onChange={(e) => update(user, { role: e.target.value as ManagedUser["role"] })}><option value="ADMIN">Yönetici</option><option value="USER">Standart kullanıcı</option></select></td><td><span className={user.isActive ? pillClass("ACTIVE") : pillClass("CANCELLED")}>{user.isActive ? "Aktif" : "Pasif"}</span></td><td><div className="flex flex-wrap gap-2"><button className="btn-secondary !px-3 !py-2" onClick={() => update(user, { isActive: !user.isActive })}>{user.isActive ? "Pasifleştir" : "Aktifleştir"}</button><button className="rounded-2xl bg-red-50 px-3 py-2 text-sm font-bold text-red-700" onClick={() => deactivate(user)}>Sil</button></div></td></tr>)}</tbody></table></div>}</section>
  </div>;
}
function Metric({ title, value }: { title: string; value: string | number }) { return <div className="metric-card"><div className="metric-label">{title}</div><div className="metric-value">{value}</div></div>; }
