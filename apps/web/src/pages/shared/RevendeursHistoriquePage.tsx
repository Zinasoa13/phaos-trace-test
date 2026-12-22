import { Fragment, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Search } from 'lucide-react';
import WorkspaceLayout from '../../components/layout/WorkspaceLayout';
import PageHeader from '../../components/ui/PageHeader';
import KpiCard from '../../components/ui/KpiCard';
import Badge from '../../components/ui/Badge';
import DetailStockRevendeur from '../../components/revendeurs/DetailStockRevendeur';
import { useAuthStore } from '../../store/auth.store';
import {
  fetchRevendeursHistorique,
  type RevendeurHistorique,
} from '../../services/historique.api';

function formaterDate(valeur: string | null): string {
  if (!valeur) return '—';
  const date = new Date(valeur);
  return Number.isNaN(date.getTime()) ? '—' : date.toLocaleDateString('fr-FR');
}

/**
 * Revendeurs ayant manipulé au moins un produit des lots de l'entreprise
 * (approvisionnés par un agent ou ayant revendu à un acheteur final),
 * reconstitués à partir de l'historique des ventes.
 */
export default function RevendeursHistoriquePage() {
  const role = useAuthStore((state) => state.role)?.toUpperCase();
  const basePath = role === 'RESPONSABLE_ENTREPRISE' ? '/company' : '/admin';
  const [actualisation, setActualisation] = useState(0);
  const [resultat, setResultat] = useState<{
    cle: number;
    items: RevendeurHistorique[];
    erreur: string;
  }>({ cle: -1, items: [], erreur: '' });
  const [recherche, setRecherche] = useState('');
  const [ouverts, setOuverts] = useState<Set<string>>(new Set());
  const basculerDetail = (id: string) => {
    setOuverts((actuels) => {
      const suivants = new Set(actuels);
      if (suivants.has(id)) suivants.delete(id);
      else suivants.add(id);
      return suivants;
    });
  };
  const chargement = resultat.cle !== actualisation;

  useEffect(() => {
    let annule = false;
    fetchRevendeursHistorique()
      .then((items) => {
        if (!annule) setResultat({ cle: actualisation, items, erreur: '' });
      })
      .catch((err: unknown) => {
        if (annule) return;
        setResultat((precedent) => ({
          cle: actualisation,
          items: precedent.items,
          erreur: err instanceof Error ? err.message : 'Impossible de charger les revendeurs.',
        }));
      });
    return () => {
      annule = true;
    };
  }, [actualisation]);

  const affiches = useMemo(() => {
    const q = recherche.trim().toLocaleLowerCase('fr');
    if (!q) return resultat.items;
    return resultat.items.filter((r) =>
      [r.nom, r.telephone, ...r.regions].some((champ) => champ?.toLocaleLowerCase('fr').includes(q)),
    );
  }, [resultat.items, recherche]);

  const totaux = useMemo(
    () =>
      resultat.items.reduce(
        (acc, r) => ({
          appro: acc.appro + r.approvisionnements,
          finales: acc.finales + r.ventes_finales,
          acheteurs: acc.acheteurs + r.acheteurs,
        }),
        { appro: 0, finales: 0, acheteurs: 0 },
      ),
    [resultat.items],
  );

  return (
    <WorkspaceLayout basePath={basePath} tag="· PHAOS TRACE — Revendeurs">
      <PageHeader
        title="Revendeurs"
        subtitle="Revendeurs ayant reçu ou revendu au moins un produit de vos lots, d'après l'historique des mouvements."
        action={
          <Link to={`${basePath}/historique`} className="btn">
            Voir l'historique
          </Link>
        }
      />

      <div className="grid g3" style={{ marginBottom: 14 }}>
        <KpiCard label="Revendeurs" value={resultat.items.length} />
        <KpiCard tone="blue" label="Approvisionnements reçus" value={totaux.appro} />
        <KpiCard tone="green" label="Ventes finales" value={totaux.finales} note={`${totaux.acheteurs} acheteur(s) final(aux)`} />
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
            value={recherche}
            onChange={(event) => setRecherche(event.target.value)}
            placeholder="Rechercher un revendeur, téléphone, région…"
            aria-label="Rechercher un revendeur"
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
        <button type="button" className="btn" disabled={chargement} onClick={() => setActualisation((n) => n + 1)}>
          {chargement ? 'Actualisation…' : 'Actualiser'}
        </button>
      </section>

      {resultat.erreur && (
        <p role="alert" className="section-error">
          {resultat.erreur}
        </p>
      )}

      <div className="card" style={{ overflowX: 'auto' }}>
        <table>
          <thead>
            <tr>
              <th>Revendeur</th>
              <th>Téléphone</th>
              <th>Approvisionnements</th>
              <th>Ventes finales</th>
              <th>Produits</th>
              <th>Acheteurs</th>
              <th>Régions</th>
              <th>Premier mouvement</th>
              <th>Dernier mouvement</th>
              <th>Stock</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {affiches.map((r) => {
              const ouvert = ouverts.has(r.id);
              const vendus = r.produits_stock.length - r.stock;
              return (
              <Fragment key={r.id}>
              <tr>
                <td>{r.nom ?? '—'}</td>
                <td className="mono">{r.telephone ?? '—'}</td>
                <td>{r.approvisionnements}</td>
                <td>{r.ventes_finales}</td>
                <td>{r.produits}</td>
                <td>{r.acheteurs}</td>
                <td>
                  {r.regions.length
                    ? r.regions.map((region) => (
                        <Badge key={region} tone="grey">
                          {region}
                        </Badge>
                      ))
                    : '—'}
                </td>
                <td>{formaterDate(r.premier_mouvement)}</td>
                <td>{formaterDate(r.dernier_mouvement)}</td>
                <td>
                  <strong>{r.stock}</strong> en stock
                  {r.produits_stock.length > 0 && (
                    <span className="cell-secondary" style={{ display: 'block', fontSize: 12 }}>
                      {r.produits_stock.length} reçu(s) · {vendus} vendu(s)
                    </span>
                  )}
                </td>
                <td>
                  <button
                    type="button"
                    className="btn"
                    onClick={() => basculerDetail(r.id)}
                    disabled={r.produits_stock.length === 0}
                    aria-expanded={ouvert}
                  >
                    {ouvert ? 'Masquer le détail' : 'Détail stock'}
                  </button>
                </td>
              </tr>
              {ouvert && (
                <tr>
                  <td colSpan={11} style={{ background: 'var(--surface-2, rgba(127,127,127,0.06))' }}>
                    <DetailStockRevendeur produits={r.produits_stock} />
                  </td>
                </tr>
              )}
              </Fragment>
              );
            })}
            {!affiches.length && (
              <tr>
                <td colSpan={11} className="empty-cell">
                  {chargement
                    ? 'Chargement des revendeurs…'
                    : recherche
                      ? 'Aucun revendeur ne correspond à la recherche.'
                      : "Aucun revendeur n'a encore manipulé vos produits."}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </WorkspaceLayout>
  );
}
