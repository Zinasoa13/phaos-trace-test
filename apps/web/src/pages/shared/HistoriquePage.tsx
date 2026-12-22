import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { Download, Search } from 'lucide-react';
import WorkspaceLayout from '../../components/layout/WorkspaceLayout';
import PageHeader from '../../components/ui/PageHeader';
import Badge, { type Tone } from '../../components/ui/Badge';
import TablePagination from '../../components/ui/TablePagination';
import { useAuthStore } from '../../store/auth.store';
import {
  fetchHistorique,
  telechargerHistoriqueCsv,
  type HistoriqueReponse,
  type MouvementHistorique,
  type TypeMouvement,
} from '../../services/historique.api';

const PAR_PAGE = 50;

const TYPES: Record<TypeMouvement, { libelle: string; tone: Tone }> = {
  ENTREE: { libelle: 'Entrée en stock', tone: 'grey' },
  ACTIVATION_QR: { libelle: 'Activation QR', tone: 'blue' },
  VENTE: { libelle: 'Vente', tone: 'blue' },
  DISTRIBUTION: { libelle: 'Distribution', tone: 'green' },
  RETOUR: { libelle: 'Retour', tone: 'amber' },
  REBUT: { libelle: 'Rebut', tone: 'red' },
  SUIVI_USAGE: { libelle: "Suivi d'usage", tone: 'grey' },
  GARANTIE: { libelle: 'Garantie', tone: 'green' },
};

const TYPES_INSTITUTION: TypeMouvement[] = [
  'DISTRIBUTION',
  'VENTE',
  'RETOUR',
  'REBUT',
  'SUIVI_USAGE',
  'GARANTIE',
];

const SOUS_TYPES: Record<string, string> = {
  VENTE_REVENDEUR: 'Agent → revendeur',
  VENTE_MENAGE_AGENT: 'Agent → ménage',
  VENTE_MENAGE_REVENDEUR: 'Revendeur → acheteur final',
  gratuit: 'Gratuite',
  subventionne: 'Subventionnée',
  payant: 'Payante',
  utilisation: 'Utilisation',
  incident: 'Incident',
};

function formaterDate(valeur: string | null): string {
  if (!valeur) return '—';
  const date = new Date(valeur);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleString('fr-FR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function Ligne({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div style={{ whiteSpace: 'nowrap' }}>
      <span style={{ color: 'var(--muted)', fontSize: 11 }}>{label} : </span>
      {children}
    </div>
  );
}

function Acteurs({ m }: { m: MouvementHistorique }) {
  const lignes: ReactNode[] = [];
  if (m.menage_nom) lignes.push(<Ligne key="m" label="Ménage">{m.menage_nom}</Ligne>);
  if (m.revendeur_nom || m.revendeur_id) {
    lignes.push(
      <Ligne key="r" label="Revendeur">
        {m.revendeur_nom ?? 'Revendeur'}
        {m.revendeur_telephone && <span className="mono"> · {m.revendeur_telephone}</span>}
      </Ligne>,
    );
  }
  if (m.acheteur_nom || m.acheteur_telephone) {
    lignes.push(
      <Ligne key="a" label="Acheteur">
        {m.acheteur_nom ?? '—'}
        {m.acheteur_telephone && <span className="mono"> · {m.acheteur_telephone}</span>}
      </Ligne>,
    );
  }
  if (m.agent_nom) lignes.push(<Ligne key="g" label="Agent">{m.agent_nom}</Ligne>);
  if (m.entrepot_nom) lignes.push(<Ligne key="e" label="Entrepôt">{m.entrepot_nom}</Ligne>);
  return lignes.length ? <>{lignes}</> : <>—</>;
}

function detailsMouvement(m: MouvementHistorique): string {
  switch (m.type) {
    case 'GARANTIE':
      return m.details ? `Expire le ${new Date(m.details).toLocaleDateString('fr-FR')}` : '—';
    case 'ACTIVATION_QR':
      return m.details ? `QR ${m.details}` : '—';
    case 'ENTREE':
      return m.details ? `Réf. lot ${m.details}` : '—';
    case 'VENTE':
      return [
        m.montant !== null ? `${m.montant.toLocaleString('fr-FR')} Ar` : null,
        m.acheteur_adresse,
      ]
        .filter(Boolean)
        .join(' · ') || '—';
    case 'RETOUR':
    case 'REBUT':
      return m.motif ?? '—';
    case 'SUIVI_USAGE':
      return m.details ? m.details.replace(/_/g, ' ') : '—';
    default:
      return m.details ?? '—';
  }
}

export default function HistoriquePage() {
  const role = useAuthStore((state) => state.role)?.toUpperCase();
  const estInstitution = role === 'MINISTERE';
  const estSuperadmin = role === 'SUPERADMIN';
  const basePath = estInstitution ? '/institution' : role === 'RESPONSABLE_ENTREPRISE' ? '/company' : '/admin';
  const typesVisibles = estInstitution
    ? TYPES_INSTITUTION
    : (Object.keys(TYPES) as TypeMouvement[]);

  const [type, setType] = useState<TypeMouvement | ''>('');
  const [saisie, setSaisie] = useState('');
  const [recherche, setRecherche] = useState('');
  const [dateDebut, setDateDebut] = useState('');
  const [dateFin, setDateFin] = useState('');
  const [page, setPage] = useState(1);
  const [actualisation, setActualisation] = useState(0);
  const [exportEnCours, setExportEnCours] = useState(false);
  const [erreurExport, setErreurExport] = useState('');
  const [resultat, setResultat] = useState<{ cle: string; data: HistoriqueReponse | null; erreur: string }>({
    cle: '',
    data: null,
    erreur: '',
  });

  // Recherche différée pour ne pas interroger l'API à chaque frappe.
  useEffect(() => {
    const minuterie = window.setTimeout(() => {
      setRecherche(saisie.trim());
      setPage(1);
    }, 350);
    return () => window.clearTimeout(minuterie);
  }, [saisie]);

  const cle = JSON.stringify({ type, recherche, dateDebut, dateFin, page, actualisation });
  const chargement = resultat.cle !== cle;

  useEffect(() => {
    let annule = false;
    fetchHistorique({
      type,
      search: recherche,
      date_debut: dateDebut || undefined,
      date_fin: dateFin || undefined,
      page,
      limit: PAR_PAGE,
    })
      .then((data) => {
        if (!annule) setResultat({ cle, data, erreur: '' });
      })
      .catch((err: unknown) => {
        if (annule) return;
        setResultat((precedent) => ({
          cle,
          data: precedent.data,
          erreur: err instanceof Error ? err.message : "Impossible de charger l'historique.",
        }));
      });
    return () => {
      annule = true;
    };
  }, [cle, type, recherche, dateDebut, dateFin, page]);

  const data = resultat.data;
  const items = data?.items ?? [];
  const total = data?.total ?? 0;
  const pageCount = Math.max(1, Math.ceil(total / PAR_PAGE));
  const totalTousTypes = useMemo(
    () =>
      data
        ? typesVisibles.reduce((somme, t) => somme + (data.compteurs[t] ?? 0), 0)
        : 0,
    [data, typesVisibles],
  );

  const exporter = async () => {
    setExportEnCours(true);
    setErreurExport('');
    try {
      await telechargerHistoriqueCsv({
        type,
        search: recherche,
        date_debut: dateDebut || undefined,
        date_fin: dateFin || undefined,
      });
    } catch (err: unknown) {
      setErreurExport(err instanceof Error ? err.message : "Export de l'historique impossible.");
    } finally {
      setExportEnCours(false);
    }
  };

  const changerFiltre = (action: () => void) => {
    action();
    setPage(1);
  };
  const filtresActifs = Boolean(type || saisie || dateDebut || dateFin);

  const colonnes = estSuperadmin ? 8 : 7;

  return (
    <WorkspaceLayout basePath={basePath} tag="· PHAOS TRACE — Historique">
      <PageHeader
        title="Historique des mouvements"
        subtitle={
          estInstitution
            ? 'Tous les mouvements (distributions, ventes, retours, rebuts, suivis, garanties) des produits rattachés à vos projets.'
            : estSuperadmin
              ? 'Journal complet des mouvements produit de la plateforme.'
              : 'Tous les mouvements des produits de vos lots, anciens comme récents : entrées, activations, ventes, distributions, retours, rebuts, suivis et garanties.'
        }
      />

      <div
        role="group"
        aria-label="Filtrer par type de mouvement"
        style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 14 }}
      >
        <button
          type="button"
          className={`btn ${type === '' ? 'primary' : ''}`}
          aria-pressed={type === ''}
          onClick={() => changerFiltre(() => setType(''))}
        >
          Tous <strong style={{ marginLeft: 4 }}>{totalTousTypes}</strong>
        </button>
        {typesVisibles.map((t) => (
          <button
            key={t}
            type="button"
            className={`btn ${type === t ? 'primary' : ''}`}
            aria-pressed={type === t}
            onClick={() => changerFiltre(() => setType(t))}
          >
            {TYPES[t].libelle} <strong style={{ marginLeft: 4 }}>{data?.compteurs[t] ?? 0}</strong>
          </button>
        ))}
      </div>

      <section
        className="card"
        style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 10, marginBottom: 14, padding: 14 }}
      >
        <div style={{ position: 'relative', flex: '1 1 260px' }}>
          <Search
            size={14}
            aria-hidden="true"
            style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)', color: 'var(--muted)' }}
          />
          <input
            type="search"
            value={saisie}
            onChange={(event) => setSaisie(event.target.value)}
            placeholder="N° de série, ménage, revendeur, acheteur, projet, région…"
            aria-label="Rechercher dans l'historique"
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
        <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12 }}>
          Du
          <input
            type="date"
            value={dateDebut}
            max={dateFin || undefined}
            onChange={(event) => changerFiltre(() => setDateDebut(event.target.value))}
            style={{ padding: '6px 8px', border: '1px solid var(--line)', borderRadius: 7 }}
          />
        </label>
        <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12 }}>
          au
          <input
            type="date"
            value={dateFin}
            min={dateDebut || undefined}
            onChange={(event) => changerFiltre(() => setDateFin(event.target.value))}
            style={{ padding: '6px 8px', border: '1px solid var(--line)', borderRadius: 7 }}
          />
        </label>
        {filtresActifs && (
          <button
            type="button"
            className="btn"
            onClick={() =>
              changerFiltre(() => {
                setType('');
                setSaisie('');
                setRecherche('');
                setDateDebut('');
                setDateFin('');
              })
            }
          >
            Réinitialiser
          </button>
        )}
        <button
          type="button"
          className="btn"
          disabled={chargement}
          onClick={() => setActualisation((n) => n + 1)}
        >
          {chargement ? 'Actualisation…' : 'Actualiser'}
        </button>
        <button
          type="button"
          className="btn primary"
          disabled={exportEnCours || total === 0}
          onClick={() => void exporter()}
          title="Exporter les mouvements filtrés (CSV, ouvrable dans Excel)"
        >
          <Download size={14} aria-hidden="true" style={{ marginRight: 6, verticalAlign: '-2px' }} />
          {exportEnCours ? 'Export…' : 'Exporter CSV'}
        </button>
      </section>

      {erreurExport && (
        <p role="alert" className="section-error">
          {erreurExport}
        </p>
      )}

      {resultat.erreur && (
        <p role="alert" className="section-error">
          {resultat.erreur}
        </p>
      )}

      <div className="card" style={{ overflowX: 'auto', opacity: chargement && data ? 0.6 : 1, transition: 'opacity .2s' }}>
        <table>
          <thead>
            <tr>
              <th>Date</th>
              <th>Mouvement</th>
              <th>Produit</th>
              {estSuperadmin && <th>Entreprise</th>}
              <th>Acteurs</th>
              <th>Projet</th>
              <th>Région</th>
              <th>Détails</th>
            </tr>
          </thead>
          <tbody>
            {items.map((m) => (
              <tr key={`${m.type}-${m.source_id}-${m.produit_id ?? ''}`}>
                <td style={{ whiteSpace: 'nowrap' }}>{formaterDate(m.date_mouvement)}</td>
                <td>
                  <Badge tone={TYPES[m.type]?.tone ?? 'grey'}>{TYPES[m.type]?.libelle ?? m.type}</Badge>
                  {m.sous_type && m.type !== 'GARANTIE' && (
                    <div style={{ fontSize: 11, color: 'var(--muted)', marginTop: 4 }}>
                      {SOUS_TYPES[m.sous_type] ?? m.sous_type}
                    </div>
                  )}
                </td>
                <td>
                  {m.numero_serie && m.produit_id ? (
                    <Link
                      to={`/products/${m.produit_id}`}
                      className="mono"
                      title="Ouvrir la fiche et la chronologie du produit"
                    >
                      {m.numero_serie}
                    </Link>
                  ) : m.numero_serie ? (
                    <span className="mono">{m.numero_serie}</span>
                  ) : (
                    '—'
                  )}
                  {(m.modele || m.code_lot) && (
                    <div style={{ fontSize: 11, color: 'var(--muted)' }}>
                      {[m.modele, m.code_lot].filter(Boolean).join(' · ')}
                    </div>
                  )}
                </td>
                {estSuperadmin && <td>{m.entreprise_nom ?? '—'}</td>}
                <td>
                  <Acteurs m={m} />
                </td>
                <td>{m.projet_titre ?? '—'}</td>
                <td>{m.region ?? '—'}</td>
                <td>{detailsMouvement(m)}</td>
              </tr>
            ))}
            {!items.length && (
              <tr>
                <td colSpan={colonnes} className="empty-cell">
                  {chargement ? "Chargement de l'historique…" : 'Aucun mouvement ne correspond aux filtres.'}
                </td>
              </tr>
            )}
          </tbody>
        </table>
        <TablePagination
          page={page}
          pageCount={pageCount}
          total={total}
          debut={total ? (page - 1) * PAR_PAGE + 1 : 0}
          fin={Math.min(page * PAR_PAGE, total)}
          onPageChange={setPage}
          libelle="mouvements"
        />
      </div>
    </WorkspaceLayout>
  );
}
