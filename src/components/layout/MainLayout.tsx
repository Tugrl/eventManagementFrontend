import { NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import { authApi } from "../../api/authApi";
import { useAuthStore } from "../../store/authStore";

type NavItem = {
  to: string;
  label: string;
  description: string;
  end?: boolean;
};

type NavGroup = {
  title: string;
  items: NavItem[];
};

const navGroups: NavGroup[] = [
  {
    title: "Günlük İşler",
    items: [
      {
        to: "/",
        label: "Bugün",
        description: "Günlük operasyon merkezi",
        end: true,
      },
      {
        to: "/events",
        label: "Etkinlikler",
        description: "Etkinlik takvimi ve detayları",
      },
      {
        to: "/reservations",
        label: "Rezervasyonlar",
        description: "Kapora ve müşteri takibi",
      },
    ],
  },
  {
    title: "Finans",
    items: [
      {
        to: "/contacts",
        label: "Cari Hesaplar",
        description: "Alacak, borç ve ödeme takibi",
      },
      {
        to: "/finance",
        label: "Kasa & Banka",
        description: "Finans hareketleri",
      },
    ],
  },
  {
    title: "Ekip & Stok",
    items: [
      {
        to: "/staff",
        label: "Personel",
        description: "Ekip ve servis hakedişi hazırlığı",
        end: true,
      },
      {
        to: "/staff/inventory",
        label: "Stok",
        description: "Stok ve tüketim takibi",
      },
    ],
  },
  {
    title: "Rapor & Yönetim",
    items: [
      {
        to: "/reports",
        label: "Raporlar",
        description: "Gün sonu ve yönetici raporları",
      },
      {
        to: "/settings",
        label: "Ayarlar",
        description: "Hesap, kategori ve yöntemler",
      },
    ],
  },
];

const navItems = navGroups.flatMap((group) => group.items);

function getPageTitle(pathname: string) {
  if (pathname === "/") return "Bugün";

  const activeItem = [...navItems]
    .sort((a, b) => b.to.length - a.to.length)
    .find((item) => pathname === item.to || pathname.startsWith(`${item.to}/`));

  if (activeItem) return activeItem.label;

  if (pathname.startsWith("/events/")) return "Etkinlik Detayı";

  return "DADA OPS";
}

function SidebarLink({ item }: { item: NavItem }) {
  return (
    <NavLink
      to={item.to}
      end={item.end}
      className={({ isActive }) =>
        isActive
          ? "block rounded-2xl bg-orange-500 px-4 py-3 text-white shadow-sm"
          : "block rounded-2xl px-4 py-3 text-slate-700 transition hover:bg-stone-100 hover:text-slate-950"
      }
    >
      <span className="block text-sm font-black">{item.label}</span>
      <span className="mt-0.5 block text-xs font-semibold opacity-75">{item.description}</span>
    </NavLink>
  );
}

export function MainLayout() {
  const navigate = useNavigate();
  const location = useLocation();
  const setUser = useAuthStore((state) => state.setUser);
  const setChecked = useAuthStore((state) => state.setChecked);

  const handleLogout = async () => {
    try {
      await authApi.logout();
    } catch {
      // Backend oturumu zaten kapanmış olabilir. Yerel durumu yine de temizliyoruz.
    } finally {
      setUser(null);
      setChecked(true);
      navigate("/login", { replace: true });
    }
  };

  return (
    <div className="min-h-screen bg-stone-100">
      <aside className="no-print fixed left-0 top-0 hidden h-screen w-72 border-r border-stone-200 bg-white p-5 shadow-sm lg:block">
        <div className="rounded-3xl bg-slate-950 p-5 text-white">
          <p className="text-xs font-black uppercase tracking-[0.3em] text-orange-400">DADA OPS</p>
          <h1 className="mt-2 text-xl font-black">Mekân Yönetimi</h1>
          <p className="mt-2 text-sm text-slate-300">Etkinlik, rezervasyon, kasa ve gün sonu takibi.</p>
        </div>

        <nav className="mt-6 space-y-5">
          {navGroups.map((group) => (
            <div key={group.title}>
              <p className="mb-2 px-3 text-[11px] font-black uppercase tracking-[0.22em] text-slate-400">
                {group.title}
              </p>
              <div className="space-y-1">
                {group.items.map((item) => (
                  <SidebarLink key={item.to} item={item} />
                ))}
              </div>
            </div>
          ))}
        </nav>

        <button
          type="button"
          onClick={() => void handleLogout()}
          className="mt-6 w-full rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-black text-red-600 transition hover:bg-red-100"
        >
          Çıkış yap
        </button>
      </aside>

      <div className="no-print sticky top-0 z-30 border-b border-stone-200 bg-white/95 px-4 py-3 shadow-sm backdrop-blur lg:hidden">
        <div className="flex items-center justify-between gap-3">
          <div>
            <p className="text-xs font-black uppercase tracking-[0.22em] text-orange-500">DADA OPS</p>
            <h1 className="text-lg font-black text-slate-950">{getPageTitle(location.pathname)}</h1>
          </div>

          <button
            type="button"
            onClick={() => void handleLogout()}
            className="rounded-2xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-black text-red-600"
          >
            Çıkış
          </button>
        </div>

        <nav className="mt-3 flex gap-2 overflow-x-auto pb-1">
          {navItems.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              className={({ isActive }) =>
                isActive
                  ? "whitespace-nowrap rounded-full bg-orange-500 px-4 py-2 text-xs font-black text-white"
                  : "whitespace-nowrap rounded-full bg-stone-100 px-4 py-2 text-xs font-black text-slate-700"
              }
            >
              {item.label}
            </NavLink>
          ))}
        </nav>
      </div>

      <main className="min-h-screen px-4 py-4 lg:ml-72 lg:px-8 lg:py-6">
        <Outlet />
      </main>
    </div>
  );
}