import { Navigate, Route, Routes } from "react-router-dom";
import { useEffect, type ReactElement } from "react";
import { LoginPage } from "./pages/LoginPage";
import { DailyCashPage } from "./pages/DailyCashPage";
import { EventsPage } from "./pages/EventsPage";
import { EventDetailPage } from "./pages/EventDetailPage";
import { EventSetupPage } from "./pages/EventSetupPage";
import { ReservationsPage } from "./pages/ReservationsPage";
import { CostsPage } from "./pages/CostsPage";
import { ConsumptionPlanPage } from "./pages/ConsumptionPlanPage";
import { PricingPage } from "./pages/PricingPage";
import { ClosingReportPage } from "./pages/ClosingReportPage";
import { CostCategoriesPage } from "./pages/CostCategoriesPage";
import { UsersPage } from "./pages/UsersPage";
import { FinanceSettingsPage } from "./pages/FinanceSettingsPage";
import { FinanceReportsPage } from "./pages/FinanceReportsPage";
import { FinanceTransactionsPage } from "./pages/FinanceTransactionsPage";
import { CompanyExpensesPage } from "./pages/CompanyExpensesPage";
import { ContactsPage } from "./pages/ContactsPage";
import { StaffPage } from "./pages/StaffPage";
import { InventoryPage } from "./pages/InventoryPage";
import { DepositTrackingPage } from "./pages/DepositTrackingPage";
import { useAuthStore } from "./store/authStore";
import { MainLayout } from "./components/layout/MainLayout";
import { authApi } from "./api/authApi";
import type { ApiResponse } from "./types/api";
import type { AuthUser } from "./types/auth";

function PrivateRoute({ children }: { children: ReactElement }) {
  const user = useAuthStore((s) => s.user);
  const checked = useAuthStore((s) => s.checked);

  if (!checked) {
    return <div className="p-6 text-sm font-bold text-slate-600">Oturum kontrol ediliyor...</div>;
  }

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  return children;
}

export default function App() {
  const user = useAuthStore((s) => s.user);
  const checked = useAuthStore((s) => s.checked);
  const setUser = useAuthStore((s) => s.setUser);
  const setChecked = useAuthStore((s) => s.setChecked);

  useEffect(() => {
    let active = true;

    authApi
      .me()
      .then((response) => {
        if (!active) return;
        setUser((response.data as ApiResponse<AuthUser>).data);
      })
      .catch(() => {
        if (!active) return;
        setUser(null);
      })
      .finally(() => {
        if (active) setChecked(true);
      });

    return () => {
      active = false;
    };
  }, [setChecked, setUser]);

  if (!checked) {
    return <div className="p-6 text-sm font-bold text-slate-600">Oturum kontrol ediliyor...</div>;
  }

  return (
    <Routes>
      <Route path="/login" element={user ? <Navigate to="/" replace /> : <LoginPage />} />

      <Route
        element={
          <PrivateRoute>
            <MainLayout />
          </PrivateRoute>
        }
      >
        <Route path="/" element={<DailyCashPage />} />

        {/* Eski teknik/alternatif ana sayfa route'ları */}
        <Route path="/dashboard" element={<Navigate to="/" replace />} />
        <Route path="/operations" element={<Navigate to="/" replace />} />
        <Route path="/daily-cash" element={<Navigate to="/" replace />} />

        {/* Günlük işler */}
        <Route path="/events" element={<EventsPage />} />
        <Route path="/reservations" element={<DepositTrackingPage />} />
        <Route path="/deposit-tracking" element={<DepositTrackingPage />} />

        {/* Etkinlik detay akışları */}
        <Route path="/events/:eventId" element={<EventDetailPage />} />
        <Route path="/events/:eventId/setup" element={<EventSetupPage />} />
        <Route path="/events/:eventId/reservations" element={<ReservationsPage />} />
        <Route path="/events/:eventId/costs" element={<CostsPage />} />
        <Route path="/events/:eventId/consumption" element={<ConsumptionPlanPage />} />
        <Route path="/events/:eventId/pricing" element={<PricingPage />} />
        <Route path="/events/:eventId/closing-report" element={<ClosingReportPage />} />

        {/* Finans */}
        <Route path="/contacts" element={<ContactsPage />} />
        <Route path="/finance" element={<FinanceTransactionsPage />} />
        <Route path="/company-expenses" element={<CompanyExpensesPage />} />

        {/* Raporlar */}
        <Route path="/reports" element={<FinanceReportsPage />} />
        <Route path="/finance-reports" element={<Navigate to="/reports" replace />} />
        <Route path="/operations-report" element={<Navigate to="/reports" replace />} />

        {/* Ekip & stok */}
        <Route path="/staff" element={<StaffPage />} />
        <Route path="/staff/inventory" element={<InventoryPage />} />
        <Route path="/inventory" element={<Navigate to="/staff/inventory" replace />} />

        {/* Ayarlar / yönetim */}
        <Route path="/settings" element={<FinanceSettingsPage />} />
        <Route path="/finance-settings" element={<FinanceSettingsPage />} />
        <Route path="/cost-categories" element={<CostCategoriesPage />} />
        <Route path="/users" element={<UsersPage />} />
      </Route>

      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}