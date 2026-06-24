import { NavLink, Outlet, useNavigate } from "react-router-dom";
import { authApi } from "../../api/authApi";
import { useAuthStore } from "../../store/authStore";

const navItems = [
  { to: "/", label: "Bugün", end: true },
  { to: "/reservations", label: "Rezervasyonlar" },
  { to: "/events", label: "Etkinlikler" },
  { to: "/contacts", label: "Cari Hesaplar" },
  { to: "/finance", label: "Kasa / Finans" },
  { to: "/staff", label: "Personel", end: true },
  { to: "/staff/inventory", label: "Stok" },
  { to: "/reports", label: "Raporlar" },
  { to: "/settings", label: "Ayarlar" },
];

export function MainLayout() {
  const navigate = useNavigate();
  const setUser = useAuthStore((state) => state.setUser);
  const setChecked = useAuthStore((state) => state.setChecked);

  const handleLogout = async () => {
    try {
      await authApi.logout();
    } catch {
      // Local logout should still complete if the backend request fails.
    } finally {
      setUser(null);
      setChecked(true);
      navigate("/login", { replace: true });
    }
  };

  return (
    <div className="app-layout min-h-screen bg-stone-100">
      <aside className="app-sidebar no-print fixed left-0 top-0 hidden h-screen w-64 border-r border-stone-200 bg-white p-5 shadow-sm lg:block">
        <div className="rounded-3xl bg-slate-950 p-5 text-white">
          <p className="text-xs font-black uppercase tracking-[0.3em] text-orange-400">
            DADA OPS
          </p>
          <h1 className="mt-2 text-xl font-black">Mekan Yönetimi</h1>
          <p className="mt-2 text-sm text-slate-300">
            Etkinlik, rezervasyon, kasa ve rapor takibi.
          </p>
        </div>

        <nav className="mt-6 space-y-2">
          {navItems.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              className={({ isActive }) =>
                isActive
                  ? "block rounded-2xl bg-orange-500 px-4 py-3 text-sm font-black text-white shadow-sm"
                  : "block rounded-2xl px-4 py-3 text-sm font-black text-slate-700 hover:bg-stone-100"
              }
            >
              {item.label}
            </NavLink>
          ))}
        </nav>

        <button
          type="button"
          onClick={handleLogout}
          className="mt-6 w-full rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-black text-red-600"
        >
          Çıkış yap
        </button>
      </aside>

      <main className="app-main min-h-screen px-4 py-4 lg:ml-64 lg:px-8 lg:py-6">
        <Outlet />
      </main>
    </div>
  );
}
