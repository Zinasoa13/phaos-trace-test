import type { MouseEvent, ReactNode } from "react";
import { useNavigate } from "react-router-dom";
import { QrCode, Store, ShieldCheck, BarChart3, Factory, SlidersHorizontal, Landmark, ArrowRight } from "lucide-react";
import TopBar from "../components/layout/TopBar";
import Footer from "../components/layout/Footer";
import type { Space } from "../App";
import { useAuthStore } from "../store/auth.store";

const SPACES: { id: Space; letter: string; icon: ReactNode; title: string; sub: string; text: string; cta: string }[] = [
  { id: "company", letter: "A", icon: <Factory />, title: "ENTREPRISE 1", sub: "Espace de gestion commerciale et opérationnelle", text: "Gérez vos Fatana, vos stocks, vos ventes, vos bénéficiaires et vos résultats en temps réel.", cta: "Accéder à l'espace entreprise" },
  { id: "admin", letter: "B", icon: <SlidersHorizontal />, title: "PHAOS — ADMINISTRATION", sub: "Espace de supervision et d'accompagnement", text: "Administrez les entreprises accompagnées, les QR codes, les données, les vérifications et les performances.", cta: "Accéder au pilotage PHAOS" },
  { id: "institution", letter: "C", icon: <Landmark />, title: "VISION INSTITUTIONNELLE", sub: "Espace de suivi et d'analyse des résultats", text: "Consultez les indicateurs consolidés, la couverture géographique, les distributions vérifiées et les résultats de la cuisson propre.", cta: "Consulter le tableau de bord institutionnel" },
];

export default function HomePage({ onSelect }: { onSelect?: (s: Space) => void }) {
  const navigate = useNavigate();
  const isAuthenticated = useAuthStore((state) => state.isAuthenticated);
  const role = useAuthStore((state) => state.role);

  const handleSelect = (spaceId: Space) => {
    onSelect?.(spaceId);
    if (spaceId === "home") {
      navigate("/");
      return;
    }
    const destinations = {
      company: { expectedRole: "RESPONSABLE_ENTREPRISE", targetPath: "/company" },
      admin: { expectedRole: "SUPERADMIN", targetPath: "/admin" },
      institution: { expectedRole: "MINISTERE", targetPath: "/institution" },
    } as const;
    const destination = destinations[spaceId];
    if (isAuthenticated && role?.toUpperCase() === destination.expectedRole) {
      navigate(destination.targetPath);
      return;
    }
    navigate("/login", { state: { authSpace: { expectedRole: destination.expectedRole } } });
  };

  // Halo orange qui suit la souris : on met à jour des variables CSS
  // directement sur l'élément, sans re-rendu React.
  const suivreSouris = (e: MouseEvent<HTMLElement>) => {
    const zone = e.currentTarget.getBoundingClientRect();
    e.currentTarget.style.setProperty("--mx", `${e.clientX - zone.left}px`);
    e.currentTarget.style.setProperty("--my", `${e.clientY - zone.top}px`);
  };

  return (
    <>
      <TopBar />
      <section className="hero hero-photo" onMouseMove={suivreSouris}>
        <div className="hero-voile-survol" aria-hidden="true" />
        <div className="hero-spot" aria-hidden="true" />
        <div className="container hero-content" style={{ maxWidth: 900 }}>
        <small style={{ color: "var(--orange)", letterSpacing: ".15em", fontWeight: 700 }}>FROM FATANA TO IMPACT</small>
        <h1>PHAOS COOK<b>TRACE</b></h1>
        <p style={{ fontSize: 16 }}>Plateforme intégrée de traçabilité et de suivi des foyers améliorés</p>
        <div>{[[<QrCode size={13} />, "Identifier"], [<Store size={13} />, "Distribuer"], [<ShieldCheck size={13} />, "Vérifier"], [<BarChart3 size={13} />, "Mesurer"]].map(([i, l], k) => <span className="pill" key={k}>{i}{l}</span>)}</div>
        <p style={{ color: "var(--hero-quote)", maxWidth: 640, fontWeight: 600, marginTop: 28 }}>« Une solution numérique proposée par PHAOS pour renforcer la traçabilité, professionnaliser la distribution et mesurer les résultats des initiatives de cuisson propre à Madagascar. »</p>
      </div></section>
      <section className="container" style={{ maxWidth: 900, padding: "36px 16px" }}>
        <p style={{ textAlign: "center", letterSpacing: ".1em", fontWeight: 700, color: "var(--muted)" }}>CHOISISSEZ VOTRE ESPACE</p>
        <div className="grid g3">
          {SPACES.map((s) => (
            <div key={s.id} className="card space">
              <div className="row" style={{ justifyContent: "space-between" }}><div className="ico">{s.icon}</div><span style={{ fontSize: 30, fontWeight: 800, color: "var(--faint)" }}>{s.letter}</span></div>
              <h3>{s.title}</h3><p className="acc">{s.sub}</p><p style={{ color: "var(--muted)", minHeight: 60 }}>{s.text}</p>
              <button className="btn dark" style={{ width: "100%", display: "flex", justifyContent: "space-between" }} onClick={() => handleSelect(s.id)}>{s.cta}<ArrowRight size={13} /></button>
            </div>
          ))}
        </div>
        <p style={{ textAlign: "center", fontSize: 10, color: "var(--muted)", marginTop: 20 }}>Chaque espace nécessite une authentification avec un compte correspondant au profil sélectionné.</p>
      </section>
      <Footer />
    </>
  );
}
