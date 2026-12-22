import { useCallback, useEffect, useMemo, useState } from 'react';
import { Search } from 'lucide-react';
import WorkspaceLayout from '../../components/layout/WorkspaceLayout';
import Modal from '../../components/ui/Modal';
import PageHeader from '../../components/ui/PageHeader';
import KpiCard from '../../components/ui/KpiCard';
import { ListeSuivis, ResumeSuivi } from '../../components/suivi/SuiviUsage';
import {
  OPTIONS_FILTRE_SUIVI,
  correspondFiltreSuivi,
  type FiltreSuivi,
} from '../../components/suivi/suiviUsage.utils';
import LieuGps from '../../components/geo/LieuGps';
import {
  fetchAcheteurs,
  type AcheteurItem,
  type TypeOperationAcheteur,
} from '../../services/acheteurs.api';
import { useAuthStore } from '../../store/auth.store';

const LIBELLES_OPERATION: Record<TypeOperationAcheteur, string> = {
  VENTE_REVENDEUR: 'Vente à revendeur',
  VENTE_MENAGE_REVENDEUR: 'Vente finale par revendeur',
};

function formaterDate(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleString('fr-FR', {
    dateStyle: 'short',
    timeStyle: 'short',
  });
}

function texteProduits(acheteur: AcheteurItem): string {
  return acheteur.produits
    .map((produit) => produit.numero_serie ?? produit.modele ?? produit.id)
    .join(', ') || '—';
}

function coordonnee(value: number | null): string {
  return value == null ? '—' : value.toFixed(6);
}

export default function AcheteursPage() {
  const role = useAuthStore((state) => state.role)?.toUpperCase();
  const [acheteurs, setAcheteurs] = useState<AcheteurItem[]>([]);
  const [recherche, setRecherche] = useState('');
  const [filtreSuivi, setFiltreSuivi] = useState<FiltreSuivi>('tous');
  const [selection, setSelection] = useState<AcheteurItem | null>(null);
  const [chargement, setChargement] = useState(true);
  const [erreur, setErreur] = useState('');

  const chargerAcheteurs = useCallback(async () => {
    setChargement(true);
    setErreur('');
    try {
      setAcheteurs(await fetchAcheteurs());
    } catch (cause: unknown) {
      setErreur(
        cause instanceof Error
          ? cause.message
          : 'Impossible de charger la liste des acheteurs.',
      );
    } finally {
      setChargement(false);
    }
  }, []);

  useEffect(() => {
    void chargerAcheteurs();
  }, [chargerAcheteurs]);

  const acheteursAffiches = useMemo(() => {
    const query = recherche.trim().toLocaleLowerCase('fr');
    return acheteurs.filter((item) => {
      // Seuls les clients finaux enregistrés par un revendeur sont affichés.
      if (item.type_vente !== 'VENTE_MENAGE_REVENDEUR') return false;
      if (!correspondFiltreSuivi(item.suivis ?? [], filtreSuivi)) return false;
      if (!query) return true;
      const champs = [
        item.acheteur.nom_complet,
        item.acheteur.raison_sociale,
        item.acheteur.telephone,
        item.acheteur.contact,
        item.acheteur.adresse,
        item.acheteur.identifiant,
        item.region,
        item.revendeur_vendeur?.nom_complet,
        texteProduits(item),
      ];
      return champs.some((champ) =>
        champ?.toLocaleLowerCase('fr').includes(query),
      );
    });
  }, [acheteurs, recherche, filtreSuivi]);

  // Indicateurs de suivi d'usage sur l'ensemble des acheteurs (hors filtres).
  const indicateurs = useMemo(() => {
    const clients = acheteurs.filter((item) => item.type_vente === 'VENTE_MENAGE_REVENDEUR');
    const suivis = clients.flatMap((item) => item.suivis ?? []);
    const moyenne = suivis.length
      ? suivis.reduce((somme, suivi) => somme + suivi.satisfaction_etoiles, 0) / suivis.length
      : null;
    return {
      acheteurs: clients.length,
      suivis: clients.filter((item) => (item.suivis ?? []).length > 0).length,
      jamais: clients.filter((item) => (item.suivis ?? []).length === 0).length,
      incidents: suivis.filter((suivi) => suivi.categorie_suivi === 'incident').length,
      satisfaction: moyenne,
    };
  }, [acheteurs]);

  return (
    <WorkspaceLayout
      basePath={role === 'RESPONSABLE_ENTREPRISE' ? '/company' : '/admin'}
      tag="· PHAOS TRACE — Acheteurs"
    >
      <PageHeader
        title="Acheteurs"
        subtitle={
          role === 'RESPONSABLE_ENTREPRISE'
            ? 'Clients finaux enregistrés lors des ventes finales par revendeur, pour les produits de votre entreprise.'
            : 'Clients finaux enregistrés lors des ventes finales par revendeur.'
        }
      />

      <div className="grid g4" style={{ marginBottom: 14 }}>
        <KpiCard label="Acheteurs" value={indicateurs.acheteurs} />
        <KpiCard
          tone="green"
          label="Acheteurs suivis (SAV)"
          value={indicateurs.suivis}
          note={`${indicateurs.jamais} jamais suivi(s)`}
        />
        <KpiCard tone="red" label="Incidents signalés" value={indicateurs.incidents} />
        <KpiCard
          tone="blue"
          label="Satisfaction moyenne"
          value={indicateurs.satisfaction === null ? '—' : `${indicateurs.satisfaction.toFixed(1)} / 5`}
        />
      </div>

      <section
        className="card"
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          gap: 10,
          marginBottom: 14,
          padding: 14,
        }}
      >

        <div style={{ position: 'relative', flex: '1 1 260px' }}>
          <Search
            size={14}
            aria-hidden="true"
            style={{
              position: 'absolute',
              left: 10,
              top: '50%',
              transform: 'translateY(-50%)',
              color: 'var(--muted)',
            }}
          />
          <input
            type="search"
            value={recherche}
            onChange={(event) => setRecherche(event.target.value)}
            placeholder="Rechercher un client, revendeur, produit, région…"
            aria-label="Rechercher un acheteur"
            style={{
              boxSizing: 'border-box',
              width: '100%',
              padding: '8px 12px 8px 30px',
              border: '1px solid var(--line)',
              borderRadius: 7,
              background: 'var(--card-bg)',
              color: 'var(--ink)',
            }}
          />
        </div>
        <select
          aria-label="Filtrer par suivi d'usage"
          value={filtreSuivi}
          onChange={(event) => setFiltreSuivi(event.target.value as FiltreSuivi)}
          style={{
            padding: '8px 10px',
            border: '1px solid var(--line)',
            borderRadius: 7,
            background: 'var(--card-bg)',
            color: 'var(--ink)',
          }}
        >
          {OPTIONS_FILTRE_SUIVI.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
        <button
          type="button"
          className="btn"
          onClick={() => void chargerAcheteurs()}
          disabled={chargement}
        >
          {chargement ? 'Actualisation…' : 'Actualiser'}
        </button>
      </section>

      {erreur && (
        <p role="alert" className="section-error">
          {erreur}
        </p>
      )}

      <div className="card" style={{ overflowX: 'auto' }}>
        <table>
          <thead>
            <tr>
              <th>Acheteur</th>
              <th>Vendu par (revendeur)</th>
              <th>Téléphone</th>
              <th>Produit / N° série</th>
              <th>Région</th>
              <th>Date</th>
              <th>Suivi d'usage</th>
              <th>Détails</th>
            </tr>
          </thead>
          <tbody>
            {acheteursAffiches.map((item) => (
              <tr key={item.id}>
                <td>
                  {item.acheteur.nom_complet ??
                    item.acheteur.raison_sociale ??
                    '—'}
                </td>
                <td>
                  {item.revendeur_vendeur?.nom_complet ?? '—'}
                </td>
                <td className="mono">{item.acheteur.telephone ?? '—'}</td>
                <td>{texteProduits(item)}</td>
                <td>{item.region ?? '—'}</td>
                <td>{formaterDate(item.date_vente)}</td>
                <td>
                  <ResumeSuivi suivis={item.suivis ?? []} />
                </td>
                <td>
                  <button
                    type="button"
                    className="btn"
                    onClick={() => setSelection(item)}
                  >
                    Voir la fiche
                  </button>
                </td>
              </tr>
            ))}
            {!chargement && acheteursAffiches.length === 0 && (
              <tr>
                <td colSpan={8} className="empty-cell">
                  Aucun acheteur ne correspond aux filtres.
                </td>
              </tr>
            )}
            {chargement && acheteursAffiches.length === 0 && (
              <tr>
                <td colSpan={8} className="empty-cell">
                  Chargement des acheteurs…
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {selection && (
        <Modal
          title={`Fiche acheteur — ${LIBELLES_OPERATION[selection.type_vente]}`}
          onClose={() => setSelection(null)}
          size="wide"
        >
          <div style={{ display: 'grid', gap: 12, fontSize: 14 }}>
            <section>
              <h3 style={{ margin: '0 0 8px' }}>Acheteur</h3>
              <dl
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'minmax(130px, auto) 1fr',
                  gap: '6px 12px',
                  margin: 0,
                }}
              >
                <dt>Nom</dt>
                <dd style={{ margin: 0 }}>{selection.acheteur.nom_complet ?? '—'}</dd>
                <dt>Téléphone / contact</dt>
                <dd style={{ margin: 0 }}>
                  {selection.acheteur.telephone ??
                    selection.acheteur.contact ??
                    '—'}
                </dd>
                <dt>Adresse</dt>
                <dd style={{ margin: 0 }}>{selection.acheteur.adresse ?? '—'}</dd>
                <dt>Point de vente</dt>
                <dd style={{ margin: 0 }}>
                  <LieuGps
                    latitude={selection.acheteur.latitude}
                    longitude={selection.acheteur.longitude}
                  />
                </dd>
                <dt>CIN / identifiant</dt>
                <dd style={{ margin: 0 }}>
                  {selection.acheteur.cin ??
                    selection.acheteur.identifiant ??
                    '—'}
                </dd>
                <dt>Région</dt>
                <dd style={{ margin: 0 }}>{selection.acheteur.region ?? selection.region ?? '—'}</dd>
                <dt>Coordonnées GPS</dt>
                <dd style={{ margin: 0 }}>
                  {coordonnee(selection.acheteur.latitude)},{' '}
                  {coordonnee(selection.acheteur.longitude)}
                </dd>
              </dl>
            </section>

            {selection.revendeur_vendeur && (
              <section>
                <h3 style={{ margin: '0 0 8px' }}>Revendeur vendeur</h3>
                <dl
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'minmax(130px, auto) 1fr',
                    gap: '6px 12px',
                    margin: 0,
                  }}
                >
                  <dt>Nom</dt>
                  <dd style={{ margin: 0 }}>{selection.revendeur_vendeur.nom_complet ?? '—'}</dd>
                  <dt>Téléphone</dt>
                  <dd style={{ margin: 0 }}>{selection.revendeur_vendeur.telephone ?? '—'}</dd>
                  <dt>Adresse</dt>
                  <dd style={{ margin: 0 }}>{selection.revendeur_vendeur.adresse ?? '—'}</dd>
                  <dt>Identifiant</dt>
                  <dd style={{ margin: 0 }}>{selection.revendeur_vendeur.identifiant ?? '—'}</dd>
                </dl>
              </section>
            )}

            <section>
              <h3 style={{ margin: '0 0 8px' }}>Produits</h3>
              {selection.produits.length ? (
                <ul style={{ margin: 0, paddingLeft: 20 }}>
                  {selection.produits.map((produit) => (
                    <li key={`${selection.id}-${produit.id}`}>
                      {produit.numero_serie ?? 'N° série inconnu'}
                      {produit.modele ? ` — ${produit.modele}` : ''}
                    </li>
                  ))}
                </ul>
              ) : (
                <p style={{ margin: 0 }}>Aucun produit associé.</p>
              )}
            </section>

            <section>
              <h3 style={{ margin: '0 0 8px' }}>
                Suivis d'usage ({(selection.suivis ?? []).length})
              </h3>
              <ListeSuivis suivis={selection.suivis ?? []} sujet="cet acheteur" />
            </section>

            <p style={{ margin: 0 }}>
              <strong>Type :</strong>{' '}
              {LIBELLES_OPERATION[selection.type_vente]}
              {' · '}
              <strong>Date :</strong> {formaterDate(selection.date_vente)}
              {' · '}
              <strong>Région :</strong> {selection.region ?? '—'}
            </p>
          </div>
        </Modal>
      )}
    </WorkspaceLayout>
  );
}
