import { Link, Outlet, useLocation, useNavigate } from "react-router-dom";
import { authApi } from "../../api/authApi";
import { useAuthStore } from "../../store/authStore";

const menu = [
  { to: "/", label: "Bugün", hint: "Gün sonu, kasa ve hızlı işlem" },
  { to: "/events", label: "Etkinlikler", hint: "Rezervasyon, gelir ve kar/zarar" },
  { to: "/deposit-tracking", label: "Rezervasyonlar", hint: "Kapora ve banka tahsilatı" },
  { to: "/company-expenses", label: "Giderler", hint: "Kasadan çıkanlar ve şirket giderleri" },
  { to: "/contacts", label: "Cari", hint: "Borç, alacak ve bakiye" },
  { to: "/inventory", label: "Stok / Fire", hint: "Kişi başı tüketim ve zayi" },
  { to: "/staff", label: "Personel", hint: "Sabit, ek ve hakediş" },
  { to: "/operations-report", label: "Raporlar", hint: "Gün sonu ve etkinlik çıktıları" },
  { to: "/finance-settings", label: "Ayarlar", hint: "Kasa, kanal ve kategori" }
];

export function MainLayout() {
  const location = useLocation();
  const navigate = useNavigate();
  const setUser = useAuthStore((s) => s.setUser);

  const logout = async () => {
    await authApi.logout().catch(() => undefined);
    setUser(null);
    navigate("/login");
  };

  return (
    <div className="app-shell">
      <div className="mx-auto grid max-w-[1500px] gap-4 lg:grid-cols-[290px_1fr]">
        <aside className="glass-panel sticky top-5 h-fit p-4">
          <div className="rounded-xl bg-slate-950 p-5 text-white">
            <div className="text-xs font-bold uppercase tracking-[0.18em] text-amber-300">Dada Ops</div>
            <h1 className="mt-3 text-2xl font-black leading-tight">Mekan Muhasebesi</h1>
            <p className="mt-3 text-sm leading-6 text-slate-300">Gün sonu, etkinlik, kapora ve giderler tek akışta.</p>
          </div>

          <nav className="mt-4 space-y-1.5">
            {menu.map((item) => {
              const active = item.to === "/" ? location.pathname === "/" : location.pathname.startsWith(item.to);
              return (
                <Link
                  key={item.to}
                  to={item.to}
                  className={`block rounded-xl px-4 py-3 transition ${
                    active
                      ? "bg-amber-600 text-white shadow-sm"
                      : "text-slate-700 hover:bg-white hover:shadow-sm"
                  }`}
                >
                  <div className="text-sm font-black">{item.label}</div>
                  <div className={active ? "text-xs text-amber-100" : "text-xs text-slate-500"}>{item.hint}</div>
                </Link>
              );
            })}
          </nav>

          <button onClick={logout} className="mt-5 w-full rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-bold text-red-700 hover:bg-red-100">
            Çıkış yap
          </button>
        </aside>

        <main className="min-w-0">
          <header className="glass-panel mb-4 flex flex-col gap-3 p-4 md:flex-row md:items-center md:justify-between">
            <div>
              <div className="eyebrow">Canlı Operasyon</div>
              <p className="mt-1 text-sm text-slate-600">Günlük gelir, gider, kapora ve kasa kapanışı</p>
            </div>
            <Link to="/" className="btn-primary">Gün Sonu</Link>
          </header>
          <Outlet />
        </main>
      </div>
    </div>
  );
}

