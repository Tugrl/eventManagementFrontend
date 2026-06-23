import { NavLink } from "react-router-dom";

const tabs = [
  { to: "/staff", label: "Personel", end: true },
  { to: "/staff/inventory", label: "Stok", end: false }
];

export function TeamStockTabs() {
  return (
    <nav className="grid grid-cols-2 gap-2 rounded-3xl border border-stone-200 bg-white p-2" aria-label="Ekip ve stok bölümleri">
      {tabs.map((tab) => (
        <NavLink
          key={tab.to}
          to={tab.to}
          end={tab.end}
          className={({ isActive }) => isActive
            ? "rounded-2xl bg-slate-950 px-4 py-3 text-center text-sm font-black text-white shadow-sm"
            : "rounded-2xl px-4 py-3 text-center text-sm font-black text-slate-600 transition hover:bg-stone-100 hover:text-slate-950"
          }
        >
          {tab.label}
        </NavLink>
      ))}
    </nav>
  );
}
