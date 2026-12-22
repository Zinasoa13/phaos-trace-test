import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import CarteCartographie from './CarteCartographie';
import FicheTerritorialePanel from './FicheTerritorialePanel';
import { listEnterprises, type OrganisationDto } from '../../services/entreprises.service';
import { cartographieService } from '../../services/cartographie.service';
import type {
  DonneesCartographie,
  FiltresCartographie,
  MouvementCartographie,
  TypeMouvementFiltre,
} from '../../types/cartographie.types';
import { cleRegion } from './CarteCartographie';

export type CartographieScope = 'superadmin' | 'entreprise' | 'ministere';

interface CartographieContenuProps {
  scope: CartographieScope;
}

function dateIlYA(jours: number): string {
  // L'API interprète une date ISO complète comme une borne basse (« depuis »).
  return new Date(Date.now() - jours * 24 * 60 * 60 * 1000).toISOString();
}

function moisCourant(): string {
  return new Date().toISOString().slice(0, 7);
}

const PERIODES: Array<{ value: string; label: string }> = [
  { value: 'ALL', label: "Tout l'historique" },
  { value: moisCourant(), label: 'Mois en cours' },
  { value: dateIlYA(30), label: '30 derniers jours' },
  { value: dateIlYA(90), label: '90 derniers jours' },
  { value: dateIlYA(365), label: '12 derniers mois' },
];

/** Traçabilité complète : partagée par le superadmin et le responsable entreprise. */
const TYPES_MOUVEMENT_COMPLETS: Array<{
  value: TypeMouvementFiltre;
  label: string;
}> = [
  { value: 'TOUS', label: 'Tous les mouvements' },
  { value: 'TOUTES_VENTES', label: 'Toutes les ventes' },
  { value: 'VENTE_FINALE', label: 'Vente finale' },
  { value: 'VENTE_A_REVENDEUR', label: 'Vente à revendeur' },
  {
    value: 'VENTE_FINALE_PAR_REVENDEUR',
    label: 'Vente finale par revendeur',
  },
  { value: 'DISTRIBUTION', label: 'Distribution' },
  { value: 'DISTRIBUTION_SUBVENTIONNEE', label: 'Distribution subventionnée' },
  { value: 'SAV_RETOUR', label: 'Retour SAV' },
  { value: 'SAV_REBUT', label: 'Rebut SAV' },
  { value: 'SAV_SUIVI', label: "Suivi d'usage" },
];

const TYPES_MOUVEMENT: Record<
  CartographieScope,
  Array<{ value: TypeMouvementFiltre; label: string }>
> = {
  superadmin: TYPES_MOUVEMENT_COMPLETS,
  entreprise: TYPES_MOUVEMENT_COMPLETS,
  // Ministère : distributions et suivis d'usage des ménages uniquement.
  ministere: [
    { value: 'TOUS', label: "Distributions et suivis d'usage" },
    { value: 'DISTRIBUTION', label: 'Distribution' },
    { value: 'SAV_SUIVI', label: "Suivi d'usage des ménages" },
  ],
};

/** Mouvements visibles par le ministère. */
const TYPES_MINISTERE = new Set(['DISTRIBUTION', 'SAV_SUIVI']);

/** Tous les espaces démarrent sur l'ensemble des mouvements qu'ils peuvent voir. */
const TYPE_MOUVEMENT_INITIAL: TypeMouvementFiltre = 'TOUS';

export default function CartographieContenu({
  scope,
}: CartographieContenuProps) {
  const estMinistere = scope === 'ministere';
  const [filtres, setFiltres] = useState<FiltresCartographie>(() => ({
    typeMouvement: TYPE_MOUVEMENT_INITIAL,
    periode: 'ALL',
  }));
  const [donnees, setDonnees] = useState<DonneesCartographie | null>(null);
  const [chargement, setChargement] = useState(true);
  const [erreur, setErreur] = useState('');
  const [regionsDisponibles, setRegionsDisponibles] = useState<string[]>([]);
  const [entreprises, setEntreprises] = useState<OrganisationDto[]>([]);
  const [regionSelectionnee, setRegionSelectionnee] = useState('');
  const [mouvementSelectionne, setMouvementSelectionne] =
    useState<MouvementCartographie | null>(null);
  const requeteId = useRef(0);

  const estSuperadmin = scope === 'superadmin';

  useEffect(() => {
    if (!estSuperadmin) return;
    let actif = true;
    void listEnterprises()
      .then((result) => {
        if (actif) setEntreprises(result.data ?? []);
      })
      .catch(() => {
        if (actif) setEntreprises([]);
      });
    return () => {
      actif = false;
    };
  }, [estSuperadmin]);

  const charger = useCallback(async () => {
    const id = ++requeteId.current;
    setChargement(true);
    setErreur('');
    try {
      const resultat = await cartographieService.obtenirDonnees(filtres);
      if (id !== requeteId.current) return;
      setDonnees(resultat);
      setRegionsDisponibles((anciennes) => {
        const reunion = new Set(anciennes);
        for (const region of resultat.regions) reunion.add(region.region);
        return Array.from(reunion).sort((a, b) => a.localeCompare(b, 'fr'));
      });
    } catch (cause: unknown) {
      if (id !== requeteId.current) return;
      setErreur(
        cause instanceof Error
          ? cause.message
          : 'Impossible de charger les données cartographiques.',
      );
    } finally {
      if (id === requeteId.current) setChargement(false);
    }
  }, [filtres]);

  useEffect(() => {
    void charger();
  }, [charger]);

  const majFiltre = <K extends keyof FiltresCartographie>(
    cle: K,
    valeur: FiltresCartographie[K],
  ) => {
    setFiltres((actuels) => ({ ...actuels, [cle]: valeur }));
    if (cle === 'region') {
      setRegionSelectionnee((valeur as string) || '');
      setMouvementSelectionne(null);
    }
  };

  const regionNormalisee = regionSelectionnee.trim().toLowerCase();
  const donneesAffichees = useMemo(() => {
    if (!donnees || !estMinistere) return donnees;
    const menages = donnees.menages
      .filter((menage) => menage.statut === 'DISTRIBUTION_EFFECTUEE')
      .map((menage) => ({ ...menage, canal: 'distribution' }));
    const mouvements = donnees.mouvements.filter((mouvement) =>
      TYPES_MINISTERE.has(mouvement.type_mouvement),
    );
    return {
      ...donnees,
      menages,
      mouvements,
      regions: donnees.regions.map((region) => ({
        ...region,
        menages_vente: 0,
        menages_non_definis: 0,
        ventes: 0,
        revendeurs: 0,
      })),
      total_menages: menages.length,
      total_mouvements: mouvements.length,
    };
  }, [donnees, estMinistere]);

  const agregatSelectionne = useMemo(
    () =>
      donneesAffichees?.regions.find(
        (region) => region.region.trim().toLowerCase() === regionNormalisee,
      ),
    [donneesAffichees, regionNormalisee],
  );

  const mouvementsRegion = useMemo(() => {
    if (!donneesAffichees) return [];
    if (!regionSelectionnee.trim()) return donneesAffichees.mouvements;
    return donneesAffichees.mouvements.filter(
      (mouvement) =>
        cleRegion(mouvement.region).toLowerCase() === regionNormalisee,
    );
  }, [donneesAffichees, regionSelectionnee, regionNormalisee]);
  const mouvementAfficheSelectionne =
    estMinistere &&
    mouvementSelectionne &&
    !TYPES_MINISTERE.has(mouvementSelectionne.type_mouvement)
      ? null
      : mouvementSelectionne;

  const reinitialiser = () => {
    setFiltres({
      typeMouvement: TYPE_MOUVEMENT_INITIAL,
      statutMenage: 'TOUS',
      periode: 'ALL',
    });
    setRegionSelectionnee('');
    setMouvementSelectionne(null);
  };

  return (
    <div style={{ display: 'grid', gap: 14 }}>
      <section className="card" aria-label="Filtres de la cartographie">
        <div
          className="filter-grid"
          style={{
            display: 'grid',
            gridTemplateColumns: estSuperadmin
              ? 'repeat(auto-fit, minmax(180px, 1fr))'
              : 'repeat(auto-fit, minmax(200px, 1fr))',
            gap: 12,
          }}
        >
          <label className="field">
            Région
            <select
              value={filtres.region ?? ''}
              onChange={(event) => majFiltre('region', event.target.value)}
            >
              <option value="">Toutes les régions</option>
              {regionsDisponibles.map((region) => (
                <option key={region} value={region}>
                  {region}
                </option>
              ))}
            </select>
          </label>

          {estSuperadmin && (
            <label className="field">
              Entreprise
              <select
                value={filtres.entrepriseId ?? ''}
                onChange={(event) =>
                  majFiltre('entrepriseId', event.target.value)
                }
              >
                <option value="">Toutes les entreprises</option>
                {entreprises.map((entreprise) => (
                  <option key={entreprise.id} value={entreprise.id}>
                    {entreprise.name}
                  </option>
                ))}
              </select>
            </label>
          )}

          <label className="field">
            Type de mouvement
            <select
              value={filtres.typeMouvement ?? TYPE_MOUVEMENT_INITIAL}
              onChange={(event) =>
                majFiltre(
                  'typeMouvement',
                  event.target.value as TypeMouvementFiltre,
                )
              }
            >
              {TYPES_MOUVEMENT[scope].map((type) => (
                <option key={type.value} value={type.value}>
                  {type.label}
                </option>
              ))}
            </select>
          </label>

          {estMinistere && (
            <label className="field">
              Statut de distribution
              <select
                value={filtres.statutMenage ?? 'TOUS'}
                onChange={(event) =>
                  majFiltre('statutMenage', event.target.value)
                }
              >
                <option value="TOUS">Tous les statuts</option>
                <option value="DISTRIBUTION_EFFECTUEE">
                  Distribution effectuée
                </option>
              </select>
            </label>
          )}

          <label className="field">
            Période
            <select
              value={filtres.periode ?? 'ALL'}
              onChange={(event) => majFiltre('periode', event.target.value)}
            >
              {PERIODES.map((periode) => (
                <option key={periode.label} value={periode.value}>
                  {periode.label}
                </option>
              ))}
            </select>
          </label>
        </div>

        <div className="row" style={{ gap: 8, marginTop: 12, flexWrap: 'wrap' }}>
          <button
            type="button"
            className="btn primary"
            onClick={() => void charger()}
            disabled={chargement}
          >
            {chargement ? 'Actualisation…' : 'Actualiser'}
          </button>
          <button type="button" className="btn" onClick={reinitialiser}>
            Réinitialiser les filtres
          </button>
          {donneesAffichees && (
            <span className="cell-secondary" style={{ alignSelf: 'center' }}>
              {donneesAffichees.total_menages.toLocaleString('fr-FR')} ménage(s) ·{' '}
              {donneesAffichees.total_mouvements.toLocaleString('fr-FR')}{' '}
              {estMinistere ? "distribution(s) et suivi(s) d'usage" : 'mouvement(s)'}
            </span>
          )}
        </div>
      </section>

      {erreur && (
        <div role="alert" className="section-error">
          {erreur}
        </div>
      )}

      {donneesAffichees && !erreur ? (
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'minmax(0, 2.2fr) minmax(280px, 1fr)',
            gap: 14,
            alignItems: 'start',
          }}
        >
          <CarteCartographie
            donnees={donneesAffichees}
            modeMinistere={estMinistere}
            regionSelectionnee={regionSelectionnee}
            onSelectRegion={(region) => {
              setRegionSelectionnee(region);
              setMouvementSelectionne(null);
            }}
            onSelectMouvement={(mouvement) => {
              setMouvementSelectionne(mouvement);
            }}
          />
          <FicheTerritorialePanel
            modeMinistere={estMinistere}
            regionSelectionnee={regionSelectionnee}
            agregat={agregatSelectionne}
            mouvements={mouvementsRegion}
            mouvementSelectionne={mouvementAfficheSelectionne}
            onSelectMouvement={setMouvementSelectionne}
          />
        </div>
      ) : (
        !erreur &&
        chargement && (
          <p role="status" className="cell-secondary">
            Chargement des données cartographiques réelles…
          </p>
        )
      )}
    </div>
  );
}
