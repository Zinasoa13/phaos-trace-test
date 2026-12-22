import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import WorkspaceLayout from '../../components/layout/WorkspaceLayout';
import UnifiedReportPanel from '../../components/reports/UnifiedReportPanel';
import { fetchStockEntreprise, type StockEntrepriseSummary } from '../../services/stock.api';

export default function SuperadminDashboardPage() {
  const [stock, setStock] = useState<StockEntrepriseSummary | null>(null);
  const [stockError, setStockError] = useState('');

  useEffect(() => {
    let active = true;
    const load = async () => {
      try {
        const data = await fetchStockEntreprise();
        if (active) {
          setStock(data);
          setStockError('');
        }
      } catch (cause: unknown) {
        if (active) setStockError(cause instanceof Error ? cause.message : 'Stock global indisponible.');
      }
    };
    void load();
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') void load();
    }, 30_000);
    window.addEventListener('focus', load);
    return () => {
      active = false;
      window.clearInterval(timer);
      window.removeEventListener('focus', load);
    };
  }, []);

  return (
    <WorkspaceLayout basePath="/admin" active="dashboard" tag="· PHAOS TRACE — Supervision globale">
      <header className="page-heading">
        <div>
          <h1>Tableau de bord consolidé</h1>
          <p className="sub">
            Vue globale des ventes, stocks, distributions, quotas et ménages servis.
          </p>
        </div>
      </header>

      {stockError && <div role="alert" className="section-error">{stockError}</div>}
      {stock && (
        <>
          {stock.erreurs_dolibarr.length > 0 && (
            <div role="status" className="section-error">{stock.erreurs_dolibarr.join(' ')}</div>
          )}
          <section className="import-summary" aria-label="Stock global">
            <article className="card"><span>Stock total entrepôts</span><strong className="metric-green">{stock.total_stock.toLocaleString('fr-FR')}</strong></article>
            <article className="card"><span>Produits suivis</span><strong>{stock.total_produits.toLocaleString('fr-FR')}</strong></article>
          </section>
          <section className="card table-card" style={{ marginTop: 16 }}>
            <div className="section-heading"><h2>Stock par regroupement (modèle + type de foyer)</h2></div>
            <div className="table-scroll">
              <table>
                <thead><tr><th>Modèle</th><th>Type de foyer</th><th>Lots</th><th>Produits</th><th>Stock total</th></tr></thead>
                <tbody>
                  {stock.regroupements.map((groupe) => (
                    <tr key={groupe.cle}>
                      <td><strong>{groupe.modele}</strong></td>
                      <td>{groupe.type_foyer}</td>
                      <td>{groupe.nombre_lots}</td>
                      <td>{groupe.nombre_produits.toLocaleString('fr-FR')}</td>
                      <td>{groupe.stock_total.toLocaleString('fr-FR')}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
          <section className="card table-card" style={{ marginTop: 16 }}>
            <div className="section-heading"><h2>Stock par entrepôt</h2></div>
            <div className="table-scroll">
              <table>
                <thead><tr><th>Entrepôt</th><th>Lots</th><th>Produits</th><th>Stock total</th></tr></thead>
                <tbody>
                  {stock.entrepots.map((entrepot) => (
                    <tr key={entrepot.entrepot_id ?? 'sans-entrepot'}>
                      <td>{entrepot.entrepot_nom || 'Non rattaché'}</td>
                      <td>{entrepot.nombre_lots}</td>
                      <td>{entrepot.nombre_produits.toLocaleString('fr-FR')}</td>
                      <td>{entrepot.stock_total.toLocaleString('fr-FR')}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
          <section className="card table-card" style={{ marginTop: 16 }}>
            <div className="section-heading"><h2>Stock par lot</h2></div>
            <div className="table-scroll">
              <table>
                <thead><tr><th>Lot</th><th>Modèle</th><th>Type de foyer</th><th>Entrepôt</th><th>Entreprise</th><th>Produits</th><th>Stock</th></tr></thead>
                <tbody>
                  {stock.lots.map((lot) => (
                    <tr key={`${lot.entrepot_id ?? 'sans-entrepot'}:${lot.entreprise_id ?? 'sans-entreprise'}:${lot.numero_lot}`}>
                      <td><code>{lot.numero_lot}</code></td>
                      <td>{lot.modele}</td>
                      <td>{lot.type_foyer || '—'}</td>
                      <td>{lot.entrepot_nom || '—'}</td>
                      <td>{lot.entreprise_nom || '—'}</td>
                      <td>{lot.nombre_produits.toLocaleString('fr-FR')}</td>
                      <td>{lot.total_unites.toLocaleString('fr-FR')}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}
      <section style={{ display: 'grid', gap: 28 }}>
        <section aria-labelledby="superadmin-entreprise">
          <h2 id="superadmin-entreprise">Indicateurs Entreprise</h2>
          <UnifiedReportPanel initialType="ENTREPRISE" />
        </section>
        <section aria-labelledby="superadmin-ministere">
          <h2 id="superadmin-ministere">Indicateurs Ministère</h2>
          <UnifiedReportPanel initialType="MINISTERE" />
        </section>
      </section>

      <div className="row" style={{ gap: 8, marginTop: 16, flexWrap: 'wrap' }}>
        <Link className="btn primary" to="/admin/carte">
          Voir la cartographie complète
        </Link>
        <Link className="btn" to="/admin/rapports">
          Ouvrir les rapports
        </Link>
      </div>
    </WorkspaceLayout>
  );
}
