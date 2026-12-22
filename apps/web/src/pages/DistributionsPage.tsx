import { useCallback, useEffect, useMemo, useState } from 'react';
import { useLocation } from 'react-router-dom';
import WorkspaceLayout from '../components/layout/WorkspaceLayout';
import {
  distributionsApi,
  type CanalDistribution,
  type DistributionItem,
} from '../services/distributions.api';

function statutDolibarr(distribution: DistributionItem): string {
  if (distribution.dolibarr_sync_status === 'synchronisee') return 'Synchronisée';
  if (distribution.dolibarr_sync_status === 'en_attente') return 'En attente';
  if (distribution.dolibarr_sync_status === 'non_applicable') return 'Non applicable';
  return 'Inconnu';
}

function statutProduit(distribution: DistributionItem): string {
  return distribution.produit?.statut_stock ?? 'Non renseigné';
}

function statutQr(distribution: DistributionItem): string {
  return distribution.produit?.codeQr?.statut ?? 'Non renseigné';
}

export default function DistributionsPage() {
  const basePath = useLocation().pathname.startsWith('/company') ? '/company' : '/admin';
  const [distributions, setDistributions] = useState<DistributionItem[]>([]);
  const [canal, setCanal] = useState<'' | CanalDistribution>('');
  const [recherche, setRecherche] = useState('');
  const [chargement, setChargement] = useState(true);
  const [actualisation, setActualisation] = useState(false);
  const [erreur, setErreur] = useState('');

  const actualiser = useCallback(async (silencieux = false) => {
    if (silencieux) setActualisation(true);
    else setChargement(true);
    try {
      const resultat = await distributionsApi.lister(canal ? { canal } : undefined);
      setDistributions(resultat);
      setErreur('');
    } catch (e) {
      setErreur(e instanceof Error ? e.message : 'Impossible de charger les distributions.');
    } finally {
      setChargement(false);
      setActualisation(false);
    }
  }, [canal]);

  useEffect(() => {
    void actualiser();
    const timer = window.setInterval(() => void actualiser(true), 30_000);
    return () => window.clearInterval(timer);
  }, [actualiser]);

  const distributionsFiltrees = useMemo(() => {
    const terme = recherche.trim().toLocaleLowerCase();
    if (!terme) return distributions;
    return distributions.filter((distribution) => [
      distribution.produit?.numero_serie,
      distribution.produit?.modele,
      distribution.beneficiaire,
      distribution.menage?.nom_chef_menage,
      distribution.nom_projet,
      distribution.region,
      distribution.commune,
      distribution.localite,
    ].some((valeur) => valeur?.toLocaleLowerCase().includes(terme)));
  }, [distributions, recherche]);

  const enAttenteDolibarr = distributions.filter(
    (distribution) => distribution.dolibarr_sync_status === 'en_attente',
  ).length;

  return (
    <WorkspaceLayout basePath={basePath} tag="· COOKTRACE — Distributions">
      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 16, alignItems: 'center', flexWrap: 'wrap' }}>
        <div>
          <h1>Distributions</h1>
          <p className="sub">Suivez les produits distribués depuis le mobile, leur statut de stock et leur synchronisation Dolibarr.</p>
        </div>
        <button type="button" className="btn" onClick={() => void actualiser(true)} disabled={actualisation}>
          {actualisation ? 'Actualisation…' : 'Actualiser'}
        </button>
      </div>

      {erreur && <p role="alert" style={{ color: 'var(--danger-text)' }}>{erreur}</p>}

      <section className="card" style={{ padding: 16, marginBottom: 16, display: 'flex', gap: 20, flexWrap: 'wrap' }}>
        <div><strong>{distributions.length}</strong><div className="sub">distribution(s) enregistrée(s)</div></div>
        <div><strong>{enAttenteDolibarr}</strong><div className="sub">synchronisation(s) Dolibarr en attente</div></div>
        <label>
          Canal
          <select value={canal} onChange={(event) => setCanal(event.target.value as '' | CanalDistribution)} style={{ display: 'block', marginTop: 4 }}>
            <option value="">Tous</option>
            <option value="gratuit">Gratuit</option>
            <option value="subventionne">Subventionné</option>
          </select>
        </label>
        <label style={{ flex: '1 1 240px' }}>
          Recherche
          <input
            type="search"
            value={recherche}
            onChange={(event) => setRecherche(event.target.value)}
            placeholder="Série, ménage, projet, région…"
            style={{ display: 'block', width: '100%', marginTop: 4 }}
          />
        </label>
      </section>

      {chargement ? (
        <p role="status">Chargement des distributions…</p>
      ) : distributionsFiltrees.length === 0 ? (
        <section className="card" style={{ padding: 20 }}>
          {distributions.length === 0
            ? 'Aucune distribution enregistrée pour le moment.'
            : 'Aucune distribution ne correspond à la recherche.'}
        </section>
      ) : (
        <section className="card" style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', minWidth: 1050 }}>
            <thead>
              <tr>
                {['Date', 'Produit', 'Bénéficiaire / ménage', 'Projet', 'Localisation', 'Canal', 'Statut produit', 'Statut QR', 'Dolibarr'].map((titre) => (
                  <th key={titre} scope="col" style={{ textAlign: 'left', padding: 12, borderBottom: '1px solid var(--line)' }}>{titre}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {distributionsFiltrees.map((distribution) => (
                <tr key={distribution.id}>
                  <td style={{ padding: 12, borderBottom: '1px solid var(--line)', whiteSpace: 'nowrap' }}>
                    {new Date(distribution.date_distribution).toLocaleString('fr-FR')}
                  </td>
                  <td style={{ padding: 12, borderBottom: '1px solid var(--line)' }}>
                    <strong>{distribution.produit?.numero_serie ?? distribution.produit_id}</strong>
                    <div className="sub">{distribution.produit?.modele ?? 'Modèle non renseigné'}</div>
                  </td>
                  <td style={{ padding: 12, borderBottom: '1px solid var(--line)' }}>
                    {distribution.menage?.nom_chef_menage || distribution.beneficiaire}
                    {distribution.menage?.numero_serie && <div className="sub">Ménage : {distribution.menage.numero_serie}</div>}
                  </td>
                  <td style={{ padding: 12, borderBottom: '1px solid var(--line)' }}>{distribution.nom_projet}</td>
                  <td style={{ padding: 12, borderBottom: '1px solid var(--line)' }}>
                    {[distribution.localite, distribution.commune, distribution.region].filter(Boolean).join(', ')}
                    {distribution.latitude != null && distribution.longitude != null && (
                      <div className="sub">{distribution.latitude}, {distribution.longitude}</div>
                    )}
                  </td>
                  <td style={{ padding: 12, borderBottom: '1px solid var(--line)' }}>{distribution.canal}</td>
                  <td style={{ padding: 12, borderBottom: '1px solid var(--line)' }}>{statutProduit(distribution)}</td>
                  <td style={{ padding: 12, borderBottom: '1px solid var(--line)' }}>{statutQr(distribution)}</td>
                  <td style={{ padding: 12, borderBottom: '1px solid var(--line)' }}>
                    {statutDolibarr(distribution)}
                    {distribution.dolibarr_sync_error && (
                      <div role="note" style={{ color: 'var(--danger-text)', maxWidth: 220, overflowWrap: 'anywhere' }}>
                        {distribution.dolibarr_sync_error}
                      </div>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}
    </WorkspaceLayout>
  );
}
