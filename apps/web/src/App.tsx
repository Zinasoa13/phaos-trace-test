import { Routes, Route, Navigate, useLocation, useNavigate } from "react-router-dom";
import { useEffect } from 'react';
import type { ReactNode } from "react";
import { ThemeProvider } from "./context/ThemeContext";
import HomePage from "./pages/HomePage";
import AdminPage from "./pages/AdminPage";
import LoginPage from "./pages/LoginPage";
import ResetPasswordPage from "./pages/ResetPasswordPage";
import ImportReviewPage from "./pages/ImportReviewPage";
import ActivationQrPage from "./pages/ActivationQrPage";
import QrCodesPage from "./pages/QrCodesPage";
import { useAuthStore, getRoleDefaultPath } from "./store/auth.store";
import ProduitDetailPage from "./pages/ProduitDetailPage";
import UsersPage from "./pages/UsersPage";
import RevendeursPage from "./pages/admin/RevendeursPage";
import HistoriqueMouvementsPhotosPage from "./pages/admin/HistoriqueMouvementsPhotosPage";
import ImportExportPage from "./pages/ImportExportPage";
import ProduitsPage from "./pages/ProduitsPage";
import StockPage from "./pages/StockPage";
import EntrepotsPage from "./pages/EntrepotsPage";
import DistributionsPage from "./pages/DistributionsPage";
import ProjetsPage from "./pages/ProjetsPage";
import RechercheProduitPage from "./pages/RechercheProduitPage";
import AbonnementsPage from "./pages/AbonnementsPage";
import ActivationPage from "./pages/ActivationPage";
import DonorMinistryDashboardPage from "./pages/DonorMinistryDashboardPage";
import ProfilePage from "./pages/shared/ProfilePage";
import SalesHistoryPage from "./pages/ventes/SalesHistoryPage";
import WarrantySupervisionPage from "./pages/admin/WarrantySupervisionPage";
import SavArbitrationPage from "./pages/admin/SavArbitrationPage";
import SuperadminReportPage from "./pages/admin/SuperadminReportPage";
import SuperadminDashboardPage from "./pages/admin/SuperadminDashboardPage";
import UnifiedReportsPage from "./pages/reports/UnifiedReportsPage";
import EntrepriseDashboardPage from "./pages/entreprise/EntrepriseDashboardPage";
import EntrepriseCartographiePage from "./pages/entreprise/EntrepriseCartographiePage";
import EntrepriseStockPage from "./pages/entreprise/EntrepriseStockPage";
import EntrepriseQrCodesPage from "./pages/entreprise/EntrepriseQrCodesPage";
import EntrepriseRapportsPage from "./pages/entreprise/EntrepriseRapportsPage";
import EntrepriseFichesTechniquesPage from "./pages/entreprise/EntrepriseFichesTechniquesPage";
import EntrepriseDemoLabPage from "./pages/entreprise/EntrepriseDemoLabPage";
import InstitutionnelDemoLabPage from "./pages/institutionnel/InstitutionnelDemoLabPage";
import ProductTraceabilityPage from "./pages/entreprise/ProductTraceabilityPage";
import InstitutionnelDashboardPage from "./pages/institutionnel/InstitutionnelDashboardPage";
import InstitutionnelCartographiePage from "./pages/institutionnel/InstitutionnelCartographiePage";
import InstitutionnelRapportsPage from "./pages/institutionnel/InstitutionnelRapportsPage";
import InstitutionnelSuiviUsagePage from "./pages/institutionnel/InstitutionnelSuiviUsagePage";
import CartographiePage from "./pages/cartographie/CartographiePage";
import AbonnementPage from "./pages/shared/AbonnementPage";
import AcheteursPage from "./pages/shared/AcheteursPage";
import MenagesPage from "./pages/menages/MenagesPage";
import HistoriquePage from "./pages/shared/HistoriquePage";
import RevendeursHistoriquePage from "./pages/shared/RevendeursHistoriquePage";
import { useRafraichissementStore } from "./store/rafraichissement.store";
import WorkspaceLayout from "./components/layout/WorkspaceLayout";
import SubscriptionExpiredLockScreen from "./components/subscription/SubscriptionExpiredLockScreen";
import NotificationCenter from "./components/notifications/NotificationCenter";
import type { SectionId } from "./components/layout/Sidebar";

export type Space = "home" | "company" | "admin" | "institution";

const ADMIN_SECTIONS: SectionId[] = [
  "entreprises", "fiches", "menages", "verif", "alertes", "demo",
];

function ProtectedRoute({
  children,
  allowedRoles,
  strictRoles = false,
}: {
  children: ReactNode;
  allowedRoles?: string[];
  strictRoles?: boolean;
}) {
  const { isAuthenticated, role, isLoading, sessionExpired } = useAuthStore();
  const location = useLocation();

  if (isLoading) {
    return <main role="status" className="auth-loading">Vérification de la session…</main>;
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" replace state={{ from: location, sessionExpired }} />;
  }

  if (allowedRoles && allowedRoles.length > 0) {
    const userRole = (role || "").toUpperCase();
    const isSuperAdmin = userRole === "SUPERADMIN";

    const isAllowed = allowedRoles.some((r) => r.toUpperCase() === userRole);
    if (!isAllowed && (strictRoles || !isSuperAdmin)) {
      return <Navigate to={getRoleDefaultPath(role || undefined)} replace />;
    }
  }

  return <>{children}</>;
}

function SessionExpirationRedirect() {
  const sessionExpired = useAuthStore((state) => state.sessionExpired);
  const location = useLocation();
  const navigate = useNavigate();

  useEffect(() => {
    if (sessionExpired && location.pathname !== '/login') {
      navigate('/login', {
        replace: true,
        state: { from: location, sessionExpired: true },
      });
    }
  }, [sessionExpired, location, navigate]);

  return null;
}

/** Pages publiques sans cloche de notifications. */
const PAGES_SANS_NOTIFICATIONS = new Set(["/", "/login", "/reinitialiser-mot-de-passe"]);

/** Cloche de notifications commune aux espaces Superadmin, Entreprise et Ministère. */
function NotificationsGlobales() {
  const isAuthenticated = useAuthStore((state) => state.isAuthenticated);
  const subscriptionExpired = useAuthStore((state) => state.subscriptionExpired);
  const { pathname } = useLocation();

  if (!isAuthenticated || subscriptionExpired || PAGES_SANS_NOTIFICATIONS.has(pathname)) {
    return null;
  }
  return <NotificationCenter />;
}

export default function App() {
  const restoreSession = useAuthStore((state) => state.restoreSession);
  const isAuthenticated = useAuthStore((state) => state.isAuthenticated);
  const subscriptionExpired = useAuthStore((state) => state.subscriptionExpired);
  const subscriptionExpiredInfo = useAuthStore((state) => state.subscriptionExpiredInfo);
  const clearSubscriptionExpired = useAuthStore((state) => state.clearSubscriptionExpired);
  const logout = useAuthStore((state) => state.logout);
  const role = useAuthStore((state) => state.role);
  const cleRafraichissement = useRafraichissementStore((state) => state.cle);

  useEffect(() => { void restoreSession(); }, [restoreSession]);
  return (
    <ThemeProvider>
      <SessionExpirationRedirect />
      <NotificationsGlobales />
      <SubscriptionExpiredLockScreen
        isOpen={isAuthenticated && subscriptionExpired}
        message={subscriptionExpiredInfo?.message}
        dateExpiration={subscriptionExpiredInfo?.dateExpiration}
        pourcentageRestant={subscriptionExpiredInfo?.pourcentageRestant}
        onRetry={() => {
          clearSubscriptionExpired();
          void restoreSession();
        }}
        onLogout={() => void logout()}
      />
      {/* La clé change quand une notification demande d'actualiser la page courante. */}
      <Routes key={cleRafraichissement}>
        <Route path="/" element={<HomePage />} />
        <Route path="/login" element={<LoginPage />} />
        <Route path="/reinitialiser-mot-de-passe" element={<ResetPasswordPage />} />
        <Route path="/entreprise" element={<ProtectedRoute allowedRoles={["RESPONSABLE_ENTREPRISE"]} strictRoles><Navigate to="/company" replace /></ProtectedRoute>} />
        <Route path="/ministere" element={<ProtectedRoute allowedRoles={["MINISTERE"]} strictRoles><Navigate to="/institution" replace /></ProtectedRoute>} />

        <Route path="/products/search" element={<ProtectedRoute><RechercheProduitPage /></ProtectedRoute>} />
        <Route path="/products/:id" element={<ProtectedRoute><ProduitDetailPage /></ProtectedRoute>} />

        <Route path="/admin/activation" element={<ProtectedRoute allowedRoles={["SUPERADMIN"]}><ActivationPage /></ProtectedRoute>} />
        <Route path="/admin/abonnements"element={<ProtectedRoute allowedRoles={["SUPERADMIN"]}><AbonnementsPage /></ProtectedRoute>} />
        <Route path="/admin/users" element={<ProtectedRoute allowedRoles={["SUPERADMIN"]}><UsersPage /></ProtectedRoute>} />
        <Route path="/admin/acheteurs" element={<ProtectedRoute allowedRoles={["SUPERADMIN"]} strictRoles><AcheteursPage /></ProtectedRoute>} />
        <Route path="/admin/revendeurs" element={<ProtectedRoute allowedRoles={["SUPERADMIN"]}><RevendeursPage /></ProtectedRoute>} />
        <Route path="/admin/historique-mouvements" element={<ProtectedRoute allowedRoles={["SUPERADMIN"]} strictRoles><HistoriqueMouvementsPhotosPage /></ProtectedRoute>} />
        <Route path="/profile" element={<ProtectedRoute><ProfilePage /></ProtectedRoute>} />
        <Route path="/admin/dashboard" element={<ProtectedRoute allowedRoles={["SUPERADMIN"]}><SuperadminDashboardPage /></ProtectedRoute>} />
        <Route path="/admin/produits" element={<ProtectedRoute allowedRoles={["SUPERADMIN"]}><ProduitsPage /></ProtectedRoute>} />
        <Route path="/admin/stock" element={<ProtectedRoute allowedRoles={["SUPERADMIN", "RESPONSABLE_ENTREPRISE", "RESPONSABLE_PRODUIT"]}><StockPage /></ProtectedRoute>} />
        <Route path="/admin/entrepots" element={<ProtectedRoute allowedRoles={["SUPERADMIN"]}><EntrepotsPage /></ProtectedRoute>} />
        <Route path="/admin/distributions" element={<ProtectedRoute allowedRoles={["SUPERADMIN", "RESPONSABLE_ENTREPRISE", "RESPONSABLE_PRODUIT"]}><DistributionsPage /></ProtectedRoute>} />
        <Route path="/admin/ventes" element={<ProtectedRoute allowedRoles={["SUPERADMIN", "RESPONSABLE_ENTREPRISE"]}><SalesHistoryPage /></ProtectedRoute>} />
        <Route path="/admin/garantie" element={<ProtectedRoute allowedRoles={["SUPERADMIN"]}><WarrantySupervisionPage /></ProtectedRoute>} />
        <Route path="/admin/sav/arbitrage" element={<ProtectedRoute allowedRoles={["SUPERADMIN"]}><SavArbitrationPage /></ProtectedRoute>} />
        <Route path="/admin/imports" element={<ProtectedRoute allowedRoles={["SUPERADMIN"]}><ImportExportPage /></ProtectedRoute>} />
        <Route path="/admin/projets" element={<ProtectedRoute allowedRoles={["SUPERADMIN"]}><ProjetsPage /></ProtectedRoute>} />
        <Route path="/admin/rapports/objectifs-distribution" element={<ProtectedRoute allowedRoles={["SUPERADMIN"]}><SuperadminReportPage /></ProtectedRoute>} />
        <Route path="/admin/rapports" element={<ProtectedRoute allowedRoles={["SUPERADMIN", "RESPONSABLE_ENTREPRISE"]}><UnifiedReportsPage /></ProtectedRoute>} />
        <Route path="/admin/qrcodes" element={<ProtectedRoute allowedRoles={["SUPERADMIN"]}><QrCodesPage /></ProtectedRoute>} />
        <Route path="/admin/qr" element={<ProtectedRoute allowedRoles={["SUPERADMIN"]}><Navigate to="/admin/imports" replace /></ProtectedRoute>} />
        <Route path="/admin" element={<ProtectedRoute allowedRoles={["SUPERADMIN"]}><Navigate to="/admin/dashboard" replace /></ProtectedRoute>} />
        <Route path="/admin/carte" element={<ProtectedRoute allowedRoles={["SUPERADMIN"]}><CartographiePage scope="superadmin" /></ProtectedRoute>} />
        {ADMIN_SECTIONS.map((sectionId) => (
          <Route
            key={sectionId}
            path={`/admin/${sectionId}`}
            element={<ProtectedRoute allowedRoles={["SUPERADMIN"]}><AdminPage sectionId={sectionId} /></ProtectedRoute>}
          />
        ))}

        <Route
          path="/company"
          element={
            <ProtectedRoute
              allowedRoles={[
                "RESPONSABLE_ENTREPRISE",
                "RESPONSABLE_PRODUIT",
              ]}
              strictRoles
            >
              {(role || '').toUpperCase() === 'RESPONSABLE_ENTREPRISE'
                ? <EntrepriseDashboardPage />
                : <AdminPage />}
            </ProtectedRoute>
          }
        />
        <Route path="/company/dashboard" element={<ProtectedRoute allowedRoles={["RESPONSABLE_ENTREPRISE"]} strictRoles><EntrepriseDashboardPage /></ProtectedRoute>} />
        <Route path="/company/rapports" element={<ProtectedRoute allowedRoles={["RESPONSABLE_ENTREPRISE"]} strictRoles><EntrepriseRapportsPage /></ProtectedRoute>} />
        <Route path="/company/carte" element={<ProtectedRoute allowedRoles={["RESPONSABLE_ENTREPRISE"]} strictRoles><EntrepriseCartographiePage /></ProtectedRoute>} />
        <Route path="/company/demo" element={<ProtectedRoute allowedRoles={["RESPONSABLE_ENTREPRISE"]} strictRoles><EntrepriseDemoLabPage /></ProtectedRoute>} />
        <Route path="/company/fiches-techniques" element={<ProtectedRoute allowedRoles={["RESPONSABLE_ENTREPRISE"]} strictRoles><EntrepriseFichesTechniquesPage /></ProtectedRoute>} />
        <Route path="/company/traceabilite" element={<ProtectedRoute allowedRoles={["RESPONSABLE_ENTREPRISE"]} strictRoles><ProductTraceabilityPage /></ProtectedRoute>} />
        <Route path="/company/qrcodes" element={<ProtectedRoute allowedRoles={["RESPONSABLE_ENTREPRISE"]} strictRoles><EntrepriseQrCodesPage /></ProtectedRoute>} />
        <Route path="/company/abonnement" element={<ProtectedRoute allowedRoles={["RESPONSABLE_ENTREPRISE"]} strictRoles><AbonnementPage /></ProtectedRoute>} />
        <Route path="/company/profile" element={<ProtectedRoute allowedRoles={["RESPONSABLE_ENTREPRISE"]} strictRoles><ProfilePage /></ProtectedRoute>} />
        <Route path="/company/acheteurs" element={<ProtectedRoute allowedRoles={["RESPONSABLE_ENTREPRISE"]} strictRoles><AcheteursPage /></ProtectedRoute>} />
        <Route path="/company/menages" element={<ProtectedRoute allowedRoles={["RESPONSABLE_ENTREPRISE"]} strictRoles><WorkspaceLayout basePath="/company"><MenagesPage /></WorkspaceLayout></ProtectedRoute>} />
        <Route path="/company/historique" element={<ProtectedRoute allowedRoles={["RESPONSABLE_ENTREPRISE"]} strictRoles><HistoriquePage /></ProtectedRoute>} />
        <Route path="/company/revendeurs" element={<ProtectedRoute allowedRoles={["RESPONSABLE_ENTREPRISE"]} strictRoles><RevendeursHistoriquePage /></ProtectedRoute>} />
        <Route
          path="/company/stock"
          element={
            <ProtectedRoute
              allowedRoles={[
                "RESPONSABLE_ENTREPRISE",
                "RESPONSABLE_PRODUIT",
              ]}
              strictRoles
            >
              {(role || '').toUpperCase() === 'RESPONSABLE_ENTREPRISE'
                ? <EntrepriseStockPage />
                : <StockPage />}
            </ProtectedRoute>
          }
        />
        <Route
          path="/company/distributions"
          element={
            <ProtectedRoute
              allowedRoles={["RESPONSABLE_ENTREPRISE", "RESPONSABLE_PRODUIT"]}
              strictRoles
            >
              <DistributionsPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/company/ventes"
          element={
            <ProtectedRoute
              allowedRoles={["RESPONSABLE_ENTREPRISE"]}
              strictRoles
            >
              <SalesHistoryPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/company/:sectionId"
          element={
            <ProtectedRoute
              allowedRoles={[
                "RESPONSABLE_ENTREPRISE",
                "RESPONSABLE_PRODUIT",
              ]}
              strictRoles
            >
              <AdminPage />
            </ProtectedRoute>
          }
        />

        <Route
          path="/institution"
          element={
            <ProtectedRoute
              allowedRoles={["MINISTERE"]}
              strictRoles
            >
              <InstitutionnelDashboardPage />
            </ProtectedRoute>
          }
        />
        <Route path="/institution/dashboard" element={<ProtectedRoute allowedRoles={["MINISTERE"]} strictRoles><InstitutionnelDashboardPage /></ProtectedRoute>} />
        <Route path="/institution/carte" element={<ProtectedRoute allowedRoles={["MINISTERE"]} strictRoles><InstitutionnelCartographiePage /></ProtectedRoute>} />
        <Route path="/institution/rapports" element={<ProtectedRoute allowedRoles={["MINISTERE"]} strictRoles><InstitutionnelRapportsPage /></ProtectedRoute>} />
        <Route path="/institution/demo" element={<ProtectedRoute allowedRoles={["MINISTERE"]} strictRoles><InstitutionnelDemoLabPage /></ProtectedRoute>} />
        <Route path="/institution/suivi-usage" element={<ProtectedRoute allowedRoles={["MINISTERE"]} strictRoles><InstitutionnelSuiviUsagePage /></ProtectedRoute>} />
        <Route path="/institution/historique" element={<ProtectedRoute allowedRoles={["MINISTERE"]} strictRoles><HistoriquePage /></ProtectedRoute>} />
        <Route path="/institution/projets" element={<ProtectedRoute allowedRoles={["MINISTERE"]} strictRoles><ProjetsPage /></ProtectedRoute>} />
        <Route path="/institution/menages" element={<ProtectedRoute allowedRoles={["MINISTERE"]} strictRoles><WorkspaceLayout basePath="/institution"><MenagesPage /></WorkspaceLayout></ProtectedRoute>} />
        <Route path="/institution/abonnement" element={<ProtectedRoute allowedRoles={["MINISTERE"]} strictRoles><AbonnementPage /></ProtectedRoute>} />
        <Route path="/institution/profile" element={<ProtectedRoute allowedRoles={["MINISTERE"]} strictRoles><ProfilePage /></ProtectedRoute>} />
        <Route
          path="/institution/:sectionId"
          element={
            <ProtectedRoute
              allowedRoles={["MINISTERE"]}
              strictRoles
            >
              <DonorMinistryDashboardPage />
            </ProtectedRoute>
          }
        />

        <Route
          path="/admin/users/new"
          element={
            <ProtectedRoute allowedRoles={["SUPERADMIN"]}>
              <Navigate to="/admin/users" replace />
            </ProtectedRoute>
          }
        />

        <Route
          path="/admin/qrcodes/activation"
          element={
            <ProtectedRoute allowedRoles={["SUPERADMIN", "RESPONSABLE_PRODUIT"]}>
              <ActivationQrPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/admin/activation"
          element={
            <ProtectedRoute allowedRoles={["SUPERADMIN"]}>
              <Navigate to="/admin/qrcodes/activation" replace />
            </ProtectedRoute>
          }
        />


        <Route
          path="/admin/imports/:id/review"
          element={
            <ProtectedRoute allowedRoles={["SUPERADMIN"]}>
              <ImportReviewPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/admin/imports/review"
          element={
            <ProtectedRoute allowedRoles={["SUPERADMIN"]}>
              <ImportReviewPage />
            </ProtectedRoute>
          }
        />

        <Route
          path="/admin/*"
          element={<ProtectedRoute allowedRoles={["SUPERADMIN"]}><Navigate to="/admin/dashboard" replace /></ProtectedRoute>}
        />

        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </ThemeProvider>
  );
}