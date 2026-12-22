import { History, LayoutGrid, Building2, Flame, ShieldCheck, Bell, Map, FileText, FlaskConical, Users, Upload, Search, ScanLine, CreditCard, Home, FolderOpen, Package, Boxes, Store, UserRound, UserCheck } from "lucide-react";
import type { ReactNode } from "react";
import { NavLink, useLocation } from "react-router-dom";
import { useAuthStore } from "../../store/auth.store";

export type SectionId = "dashboard" | "entreprises" | "fiches" | "menages" | "acheteurs" | "verif" | "alertes" | "carte" | "rapports" | "demo";

export const NAV: { id: SectionId; label: string; icon: ReactNode }[] = [
  { id: "dashboard", label: "Tableau de bord", icon: <LayoutGrid size={14} /> },
  { id: "entreprises", label: "Entreprises", icon: <Building2 size={14} /> },
  { id: "fiches", label: "Fiches techniques", icon: <Flame size={14} /> },
  { id: "menages", label: "Ménages", icon: <Home size={14} /> },
  { id: "acheteurs", label: "Acheteurs", icon: <Users size={14} /> },
  { id: "verif", label: "Vérification", icon: <ShieldCheck size={14} /> },
  { id: "alertes", label: "Alertes", icon: <Bell size={14} /> },
  { id: "carte", label: "Carte", icon: <Map size={14} /> },
  { id: "rapports", label: "Rapports & Résultats", icon: <FileText size={14} /> },
  { id: "demo", label: "Demo Lab", icon: <FlaskConical size={14} /> },
];

export default function Sidebar({
  basePath = "/admin",
  active,
  onSelect,
  className,
  onNavigate,
}: {
  basePath?: string;
  active?: SectionId;
  onSelect?: (s: SectionId) => void;
  className?: string;
  onNavigate?: () => void;
}) {
  const role = useAuthStore((state) => state.role)?.toUpperCase();
  const location = useLocation();
  const isSuperAdmin = role === "SUPERADMIN";
  const isEntreprise = role === "RESPONSABLE_ENTREPRISE";
  const isMinistere = role === "MINISTERE";

  if (isEntreprise || isMinistere) {
    const base = isMinistere ? "/institution" : "/company";
    const items = isMinistere
      ? [
          { path: base, label: "Tableau de bord", icon: <LayoutGrid size={14} />, end: true },
          { path: `${base}/carte`, label: "Cartographie", icon: <Map size={14} /> },
          { path: `${base}/historique`, label: "Historique", icon: <History size={14} /> },
          { path: `${base}/projets`, label: "Projets", icon: <FolderOpen size={14} /> },
          { path: `${base}/menages`, label: "Ménages", icon: <Home size={14} /> },
          { path: `${base}/suivi-usage`, label: "Suivi d'usage", icon: <ShieldCheck size={14} /> },
          { path: `${base}/rapports`, label: "Rapports Ministère", icon: <FileText size={14} /> },
          { path: `${base}/demo`, label: "Demo Lab", icon: <FlaskConical size={14} /> },
          { path: `${base}/abonnement`, label: "Abonnement", icon: <CreditCard size={14} /> },
          { path: `${base}/profile`, label: "Profil", icon: <UserRound size={14} /> },
        ]
      : [
          { path: base, label: "Tableau de bord", icon: <LayoutGrid size={14} />, end: true },
          { path: `${base}/stock`, label: "Produits & Stock Entrepôt", icon: <Boxes size={14} /> },
          { path: `${base}/qrcodes`, label: "QR Codes", icon: <ScanLine size={14} /> },
          { path: `${base}/fiches-techniques`, label: "Fiches techniques", icon: <Flame size={14} /> },
          { path: `${base}/traceabilite`, label: "Traçabilité Produit", icon: <Search size={14} /> },
          { path: `${base}/carte`, label: "Cartographie", icon: <Map size={14} /> },
          { path: `${base}/historique`, label: "Historique", icon: <History size={14} /> },
          { path: `${base}/acheteurs`, label: "Acheteurs", icon: <Users size={14} /> },
          { path: `${base}/revendeurs`, label: "Revendeurs", icon: <Store size={14} /> },
          { path: `${base}/menages`, label: "Ménages", icon: <Home size={14} /> },
          { path: `${base}/rapports`, label: "Rapports Entreprise", icon: <FileText size={14} /> },
          { path: `${base}/demo`, label: "Demo Lab", icon: <FlaskConical size={14} /> },
          { path: `${base}/abonnement`, label: "Abonnement", icon: <CreditCard size={14} /> },
          { path: `${base}/profile`, label: "Profil", icon: <UserRound size={14} /> },
        ];

    return (
      <nav className={className ?? "sidebar"} aria-label="Navigation principale">
        <div className="sidebar-head">{isMinistere ? "Espace Institution" : "Espace Entreprise"}</div>
        {items.map((item) => (
          <NavLink
            key={item.path}
            to={item.path}
            end={"end" in item ? item.end : false}
            onClick={onNavigate}
            className={({ isActive }) => `nav ${isActive ? "on" : ""}`}
            style={{ textDecoration: "none" }}
          >
            {item.icon}
            {item.label}
          </NavLink>
        ))}
      </nav>
    );
  }

  return (
    <nav className={className ?? "sidebar"} aria-label="Navigation principale">
      {NAV.map((n) => (
        <NavLink
          key={n.id}
          to={`${basePath}/${n.id}`}
          onClick={() => { onSelect?.(n.id); onNavigate?.(); }}
          className={({ isActive }) => `nav ${isActive || active === n.id ? "on" : ""}`}
          style={{ textDecoration: "none" }}
        >
          {n.icon}
          {n.label}
        </NavLink>
      ))}
      <div style={{ borderTop: '1px solid var(--line)', margin: '10px 0' }} />
      {isSuperAdmin && <>
        <NavLink to="/admin/abonnements" onClick={onNavigate} className={({ isActive }) => `nav ${isActive ? "on" : ""}`}><CreditCard size={14} />Abonnement</NavLink>
        <NavLink to="/admin/activation" onClick={onNavigate} className={({ isActive }) => `nav ${isActive ? "on" : ""}`}><UserCheck size={14} />Activation</NavLink>
        <NavLink to="/admin/garantie"onClick={onNavigate} className={({ isActive }) => `nav ${isActive ? "on" : ""}`}><ShieldCheck size={14} />GARANTIE</NavLink>
        <NavLink to="/admin/sav/arbitrage" onClick={onNavigate} className={({ isActive }) => `nav ${isActive ? "on" : ""}`}><ShieldCheck size={14} />Suivi d'usage SAV</NavLink>
        <NavLink to="/admin/users" onClick={onNavigate} className={({ isActive }) => `nav ${isActive ? "on" : ""}`}><Users size={14} />Utilisateurs</NavLink>
        <NavLink to="/admin/revendeurs" onClick={onNavigate} className={({ isActive }) => `nav ${isActive ? "on" : ""}`}><Store size={14} />Revendeurs</NavLink>
        <NavLink to="/admin/historique-mouvements" onClick={onNavigate} className={({ isActive }) => `nav ${isActive ? "on" : ""}`}><History size={14} />Historique des mouvements</NavLink>
        <NavLink to="/admin/produits" onClick={onNavigate} className={({ isActive }) => `nav ${isActive ? "on" : ""}`}><Package size={14} />Produits</NavLink>
        <NavLink to="/admin/entrepots" onClick={onNavigate} className={({ isActive }) => `nav ${isActive ? "on" : ""}`}><Boxes size={14} />Entrepôts</NavLink>
        <NavLink to="/admin/imports" onClick={onNavigate} className={({ isActive }) => `nav ${isActive ? "on" : ""}`}><Upload size={14} />Import / Export</NavLink>
        <NavLink to="/admin/projets" onClick={onNavigate} className={({ isActive }) => `nav ${isActive ? "on" : ""}`}><FolderOpen size={14} />Projets</NavLink>
        <NavLink to="/admin/rapports/objectifs-distribution" onClick={onNavigate} className={({ isActive }) => `nav ${isActive ? "on" : ""}`}><FolderOpen size={14} />Objectifs Régions</NavLink>
        <NavLink end to="/admin/qrcodes" onClick={onNavigate} className={({ isActive }) => `nav ${isActive ? "on" : ""}`}><ScanLine size={14} />QR Code</NavLink>
      </>}
      {(isSuperAdmin || role === "RESPONSABLE_ENTREPRISE" || role === "RESPONSABLE_PRODUIT") && (
        <NavLink
          to={`${basePath}/stock`}
          onClick={onNavigate}
          className={({ isActive }) => `nav ${isActive ? "on" : ""}`}
        >
          <Boxes size={14} />STOCK
        </NavLink>
      )}
      {(role === "RESPONSABLE_PRODUIT") && (
        <NavLink
          to="/admin/qrcodes/activation"
          onClick={onNavigate}
          className={({ isActive }) => `nav ${isActive ? "on" : ""}`}
        >
          <ScanLine size={14} />Activation QR code
        </NavLink>
      )}
      {(isSuperAdmin || role === "RESPONSABLE_ENTREPRISE" || role === "RESPONSABLE_PRODUIT") && (
        <NavLink
          to={`${basePath}/distributions`}
          onClick={onNavigate}
          className={({ isActive }) => `nav ${isActive ? "on" : ""}`}
        >
          <Package size={14} />Distributions
        </NavLink>
      )}
      {(isSuperAdmin || role === "RESPONSABLE_ENTREPRISE") && (
        <NavLink
          to={`${basePath}/ventes`}
          onClick={onNavigate}
          className={({ isActive }) => `nav ${isActive ? "on" : ""}`}
        >
          <FileText size={14} />Ventes
        </NavLink>
      )}
      <NavLink to="/products/search" onClick={onNavigate} className={({ isActive }) => `nav ${isActive || location.pathname.startsWith('/products/') ? "on" : ""}`}><Search size={14} />Produits / traçabilité</NavLink>
    </nav>
  );
}
