import { LogOut, User } from "lucide-react";
import { Link, useNavigate } from "react-router-dom";
import ThemeToggle from "../ui/ThemeToggle";
import { useAuthStore } from "../../store/auth.store";
import { nomAffiche } from "../../utils/nomUtilisateur";

// `onChangeView` est conservé dans le type pour les appelants existants, mais le bouton « Changer de vue » a été retiré.
export default function TopBar({ admin, tag }: { admin?: boolean; tag?: string; onChangeView?: () => void }) {
  const navigate = useNavigate();
  const { isAuthenticated, user, logout } = useAuthStore();

  const nomConnecte = nomAffiche(user) || "Connecté";
  const displayTag = tag ?? (admin ? "· PHAOS — Administration" : undefined);

  const handleLogout = () => {
    logout();
    navigate("/login");
  };

  return (
    <header className="topbar">
      <div>
        <Link to="/" style={{ textDecoration: "none", color: "inherit" }}>
          <span className="logo">COOK<b>TRACE</b></span>
        </Link>
        {displayTag && <span className="tag">{displayTag}</span>}
      </div>
      <div className="row">
        <ThemeToggle />

        {isAuthenticated ? (
          <div className="row" style={{ gap: 8, alignItems: "center" }}>
            <button
              type="button"
              className="btn"
              onClick={() => navigate("/profile")}
              title="Voir mon profil"
              aria-label={`Mon profil (${nomConnecte})`}
              style={{ display: "inline-flex", alignItems: "center", gap: 6, fontSize: 12 }}
            >
              <User size={13} />
              {nomConnecte}
            </button>
            <button
              className="btn"
              onClick={handleLogout}
              title="Déconnexion"
              style={{
                background: "rgba(239,68,68,0.12)",
                borderColor: "rgba(239,68,68,0.3)",
                color: "#f87171",
              }}
            >
              <LogOut size={12} /> Quitter
            </button>
          </div>
        ) : (
          <button className="btn" onClick={() => navigate("/login")} style={{ letterSpacing: ".05em" }}>
            Connexion
          </button>
        )}
      </div>
    </header>
  );
}
