import { useState } from "react";
import { useNavigate } from "react-router-dom";
import PageHeader from "../components/ui/PageHeader";
import Callout from "../components/ui/Callout";
import { useAuthStore } from "../store/auth.store";
import { FICHES_ROLES, ORDRE_ROLES, roleDemo, type RoleDemo } from "../data/demoScenarios";

/**
 * Ce que chaque rôle peut réellement faire. Le superadmin voit tous les rôles ;
 * les autres rôles voient uniquement le leur.
 */
export default function DemoLabSection() {
  const navigate = useNavigate();
  const roleConnecte = roleDemo(useAuthStore((state) => state.role));
  const estSuperadmin = roleConnecte === "SUPERADMIN";
  const [roleAffiche, setRoleAffiche] = useState<RoleDemo | null>(roleConnecte);

  if (!roleConnecte || !roleAffiche) {
    return (
      <>
        <PageHeader title="COOKTRACE DEMO LAB" subtitle="Parcours guidés." />
        <Callout>Aucun parcours guidé n’est disponible pour ce rôle.</Callout>
      </>
    );
  }

  const fiche = FICHES_ROLES[roleAffiche];

  return (
    <>
      <PageHeader
        title="COOKTRACE DEMO LAB"
        subtitle={estSuperadmin
          ? "Ce que chaque rôle peut faire sur la plateforme, étape par étape."
          : `Ce que vous pouvez faire en tant que ${fiche.libelle.toLowerCase()}, étape par étape.`}
      />

      {estSuperadmin && (
        <div className="demo-roles" role="tablist" aria-label="Rôle affiché">
          {ORDRE_ROLES.map((r) => (
            <button
              key={r}
              type="button"
              role="tab"
              aria-selected={r === roleAffiche}
              className={`demo-role ${r === roleAffiche ? "on" : ""}`}
              onClick={() => setRoleAffiche(r)}
            >
              {FICHES_ROLES[r].libelle}
            </button>
          ))}
        </div>
      )}

      <section className="card demo-role-card">
        <header className="demo-role-card__head">
          <h2>{fiche.libelle}</h2>
          <span className="chip chip-blue">{fiche.plateforme}</span>
        </header>
        <p className="demo-card__resume">{fiche.resume}</p>
        <p className="demo-card__resume"><strong>Accès :</strong> {fiche.acces}</p>
        <div className="demo-droits">
          <div>
            <h3 className="demo-droits__titre demo-droits__titre--ok">Peut faire</h3>
            <ul>{fiche.peutFaire.map((t) => <li key={t}>{t}</li>)}</ul>
          </div>
          <div>
            <h3 className="demo-droits__titre demo-droits__titre--non">Ne peut pas</h3>
            <ul>{fiche.nePeutPas.map((t) => <li key={t}>{t}</li>)}</ul>
          </div>
        </div>
      </section>

      <h3 className="demo-section-title">Parcours pas à pas</h3>
      <div className="grid g2">
        {fiche.scenarios.map((scenario, i) => (
          <article className="card demo-card" key={scenario.titre}>
            <header className="demo-card__head">
              <h2><span className="num">{i + 1}</span>{scenario.titre}</h2>
              {scenario.cible && roleAffiche === roleConnecte ? (
                <button type="button" className="link" style={{ color: "var(--orange)" }} onClick={() => navigate(scenario.cible!)}>
                  Lancer →
                </button>
              ) : !scenario.cible ? (
                <span className="chip chip-grey">Mobile</span>
              ) : null}
            </header>
            <p className="demo-card__resume">{scenario.resume}</p>
            <ol className="demo-card__etapes">
              {scenario.etapes.map((etape) => <li key={etape}>{etape}</li>)}
            </ol>
          </article>
        ))}
      </div>

      <div style={{ marginTop: 12 }}>
        <Callout>
          Ces droits reflètent les autorisations réelles de la plateforme. « Lancer » ouvre la page concernée de votre espace ; les parcours « Mobile » se font dans l’application mobile.
        </Callout>
      </div>
    </>
  );
}
