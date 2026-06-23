import { Link, Outlet, useLocation, useNavigate } from "react-router-dom";
import { authApi } from "../../api/authApi";
import { useAuthStore } from "../../store/authStore";

const activePaths: Record<string, string[]> = {
  "/": ["/", "/operations", "/daily-cash", "/dashboard"],
  "/reservations": ["/reservations", "/deposit-tracking"],
  "/events": ["/events"],
  "/contacts": ["/contacts"],
  "/finance": ["/finance", "/company-expenses"],
  "/staff": ["/staff"],
  "/reports": ["/reports", "/finance-reports", "/operations-report"],
  "/settings": ["/settings", "/finance-settings", "/cost-categories", "/users", "/company-expenses"]
};

const menu = [
  { to: "/", label: "Bugun", hint: "Gunluk operasyon ve kasa" },
  { to: "/reservations", label: "Rezervasyonlar", hint: "Kapora, telefon ve otomatik akis" },
  { to: "/events", label: "Etkinlikler", hint: "Bugunku, yaklasan ve kapanan planlar" },
  { to: "/contacts", label: "Cari Hesaplar", hint: "Musteri, tedarikci ve bakiye takibi" },
  { to: "/finance", label: "Finans", hint: "Tum gelir, gider ve hesap hareketleri" },
  { to: "/staff", label: "Ekip ve Stok", hint: "Personel, hak edis ve stok hareketleri" },
  { to: "/reports", label: "Rapor Merkezi", hint: "Gun sonu, genel toplam ve performans" },
  { to: "/settings", label: "Finans Ayarlari", hint: "Kategori, kanal, hesap ve kurgu" }
];

const sectionContent: Array<{ match: (pathname: string) => boolean; eyebrow: string; title: string; description: string }> = [
  {
    match: (pathname) => pathname === "/" || pathname.startsWith("/operations") || pathname.startsWith("/daily-cash") || pathname.startsWith("/dashboard"),
    eyebrow: "Gunluk Operasyon",
    title: "Bugunku mekan akisi",
    description: "Kasa, rezervasyon, etkinlik ve maliyet akislarini ayni gun gorun."
  },
  {
    match: (pathname) => pathname.startsWith("/reservations") || pathname.startsWith("/deposit-tracking"),
    eyebrow: "Rezervasyon Akisi",
    title: "Kapora ve misafir takibi",
    description: "Telefon, otomatik ve diger kanallardan gelen rezervasyonlari sade sekilde yonetin."
  },
  {
    match: (pathname) => pathname.startsWith("/events"),
    eyebrow: "Etkinlik Akisi",
    title: "Etkinlik plani ve operasyon",
    description: "Bugun ne var, sirada ne var ve hangi etkinlik kapanmis tek omurgada gorunsun."
  },
  {
    match: (pathname) => pathname.startsWith("/contacts"),
    eyebrow: "Cari Yonetimi",
    title: "Bakiye ve tahsilat takibi",
    description: "Musteri, tedarikci, sanatci ve personel bakiyelerini ayni dilde yonetin."
  },
  {
    match: (pathname) => pathname.startsWith("/staff"),
    eyebrow: "Ekip ve Stok",
    title: "Personel ve stok yonetimi",
    description: "Sabit ekip, ek personel ve stok hareketlerini tek bolumden yonetin."
  },
  {
    match: (pathname) => pathname === "/finance" || pathname.startsWith("/company-expenses"),
    eyebrow: "Finans Merkezi",
    title: "Gelir, gider ve hesap hareketleri",
    description: "Isletmenin tum para hareketlerini tek kayit defterinden yonetin."
  },
  {
    match: (pathname) => pathname.startsWith("/reports") || pathname.startsWith("/finance-reports") || pathname.startsWith("/operations-report"),
    eyebrow: "Rapor Merkezi",
    title: "Yonetici ozeti ve detay raporlar",
    description: "Once ana tabloyu gorun, sonra gider, tahsilat ve etkinlik detayina inin."
  },
  {
    match: (pathname) => pathname.startsWith("/settings") || pathname.startsWith("/finance-settings") || pathname.startsWith("/cost-categories") || pathname.startsWith("/users") || pathname.startsWith("/company-expenses"),
    eyebrow: "Finans Ayarlari",
    title: "Kurgu, kategori ve tanimlar",
    description: "Mekanin muhasebe ve operasyon dilini buradan yonetin."
  }
];

export function MainLayout() {
  const location = useLocation();
  const navigate = useNavigate();
  const setUser = useAuthStore((s) => s.setUser);
  const section = sectionContent.find((item) => item.match(location.pathname)) ?? sectionContent[0];

  const logout = async () => {
    await authApi.logout().catch(() => undefined);
    setUser(null);
    navigate("/login");
  };

  return (
    <div className="app-shell">
      <div className="mx-auto grid max-w-[1500px] gap-4 lg:grid-cols-[290px_1fr]">
        <aside className="glass-panel sticky top-5 h-fit p-5">
          <div className="rounded-3xl bg-slate-950 p-5 text-white">
            <div className="text-xs font-bold uppercase tracking-[0.24em] text-amber-300">Dada Ops</div>
            <h1 className="mt-3 text-2xl font-black leading-tight">Mekan Yonetim Paneli</h1>
            <p className="mt-3 text-sm leading-6 text-slate-300">Rezervasyon, muhasebe, personel ve stok akislarini tek omurgada yonetin.</p>
          </div>

          <nav className="mt-5 space-y-2">
            {menu.map((item) => {
              const aliases = activePaths[item.to] ?? [item.to];
              const active = aliases.some((path) => path === "/" ? location.pathname === "/" : location.pathname === path || location.pathname.startsWith(`${path}/`));
              return (
                <Link
                  key={item.to}
                  to={item.to}
                  className={`block rounded-2xl px-4 py-3 transition ${
                    active
                      ? "bg-amber-600 text-white shadow-lg shadow-amber-900/15"
                      : "text-slate-700 hover:bg-white hover:shadow-sm"
                  }`}
                >
                  <div className="text-sm font-black">{item.label}</div>
                  <div className={active ? "text-xs text-amber-100" : "text-xs text-slate-500"}>{item.hint}</div>
                </Link>
              );
            })}
          </nav>

          <button onClick={logout} className="mt-5 w-full rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-bold text-red-700 hover:bg-red-100">
            Çıkış yap
          </button>
        </aside>

        <main className="min-w-0">
          <header className="glass-panel mb-4 flex flex-col gap-3 p-4 md:flex-row md:items-center md:justify-between">
            <div>
              <div className="eyebrow">{section.eyebrow}</div>
              <h2 className="mt-1 text-xl font-black text-slate-950">{section.title}</h2>
              <p className="mt-1 text-sm text-slate-600">{section.description}</p>
            </div>
            <Link to="/" className="btn-primary">Bugunun ekranina don</Link>
          </header>
          <Outlet />
        </main>
      </div>
    </div>
  );
}
