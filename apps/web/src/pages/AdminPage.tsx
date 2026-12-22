import { type ReactNode } from "react";
import { useParams, useNavigate, useLocation } from "react-router-dom";
import { type SectionId } from "../components/layout/Sidebar";
import WorkspaceLayout from "../components/layout/WorkspaceLayout";
import DashboardSection from "../sections/DashboardSection";
import EntreprisesSection from "../sections/EntreprisesSection";
import FichesTechniquesSection from "../sections/FichesTechniquesSection";
import MenagesPage from "./menages/MenagesPage";
import AcheteursPage from "./shared/AcheteursPage";
import VerificationPage from "./admin/VerificationPage";
import AlertesSection from "../sections/AlertesSection";
import CartographieContenu from "../components/cartographie/CartographieContenu";
import RapportsSection from "../sections/RapportsSection";
import DemoLabSection from "../sections/DemoLabSection";
import PointsDeVenteMap from "../components/company/PointsDeVenteMap";
import { useAuthStore } from "../store/auth.store";

export default function AdminPage({ onChangeView, sectionId: sectionIdOverride }: { onChangeView?: () => void; sectionId?: SectionId }) {
  const { sectionId: routeSectionId } = useParams<{ sectionId?: string }>();
  const sectionId = sectionIdOverride ?? routeSectionId;
  const navigate = useNavigate();
  const location = useLocation();
  const role = useAuthStore((state) => state.role)?.toUpperCase();

  const currentPath = location.pathname;
  let basePath = "/admin";
  let tag = "· PHAOS — Administration";

  if (currentPath.startsWith("/company")) {
    basePath = "/company";
    tag = "· Entreprise 1 — Gestion";
  } else if (currentPath.startsWith("/institution")) {
    basePath = "/institution";
    tag = "· Vision Institutionnelle";
  }

  const validSections: SectionId[] = [
    "dashboard",
    "entreprises",
    "fiches",
    "menages",
    "verif",
    "alertes",
    "carte",
    "rapports",
    "demo",
  ];

  const currentSection: SectionId = validSections.includes(sectionId as SectionId)
    ? (sectionId as SectionId)
    : "dashboard";

  const isCompanySpace = basePath === "/company";
  const cartographieScope = role === "SUPERADMIN"
    ? "superadmin"
    : role === "MINISTERE"
      ? "ministere"
      : "entreprise";

  const views: Record<SectionId, ReactNode> = {
    dashboard: isCompanySpace ? (
      <div className="space-y-6">
        <DashboardSection />
        <PointsDeVenteMap />
      </div>
    ) : (
      <DashboardSection />
    ),
    entreprises: <EntreprisesSection />,
    fiches: <FichesTechniquesSection />,
    menages: <MenagesPage />,
    acheteurs: <AcheteursPage />,
    verif: <VerificationPage />,
    alertes: <AlertesSection />,
    carte: <CartographieContenu scope={cartographieScope} />,
    rapports: <RapportsSection />,
    demo: <DemoLabSection />,
  };

  return (
    <WorkspaceLayout basePath={basePath} active={currentSection} tag={tag} onChangeView={onChangeView ?? (() => navigate("/"))}>
      {views[currentSection]}
    </WorkspaceLayout>
  );
}
