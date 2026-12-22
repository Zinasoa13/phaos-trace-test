import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ReportLineChart } from '../../components/reports/UnifiedReportCharts';
import WorkspaceLayout from '../../components/layout/WorkspaceLayout';
import { qrcodesApi } from '../../services/qrcodes.api';
import { obtenirRapportUnifie, type UnifiedReportData } from '../../services/reports.service';
import { fetchStockEntreprise, type StockEntrepriseSummary } from '../../services/stock.api';

function nombre(value: number | undefined): string {
  return (value ?? 0).toLocaleString('fr-FR');
}

export default function EntrepriseDashboardPage() {
  const navigate = useNavigate();
  const [rapport, setRapport] = useState<UnifiedReportData | null>(null);
  const [stock, setStock] = useState<StockEntrepriseSummary | null>(null);
  const [qrcodesActifs, setQrcodesActifs] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const refresh = useCallback(async () => {
    setError('');
    try {
      const [rapportEntreprise, resumeStock, qrcodes] = await Promise.all([
        obtenirRapportUnifie({ type_rapport: 'ENTREPRISE' }),
        fetchStockEntreprise(),
        qrcodesApi.listerPourEntreprise(),
      ]);
      setRapport(rapportEntreprise);
      setStock(resumeStock);
      setQrcodesActifs(qrcodes.filter((qr) => qr.statut === 'active').length);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Impossible d’actualiser le tableau de bord.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') void refresh();
    }, 30_000);
    const onFocus = () => void refresh();
    window.addEventListener('focus', onFocus);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('focus', onFocus);
    };
  }, [refresh]);

  const operationsRecentes = useMemo(() => {
    const parDate = new Map<string, { date: string; ventes: number; distributions: number }>();
    for (const point of rapport?.linecharts.ventes_par_canal ?? []) {
      parDate.set(point.date, {
        date: point.date,
        ventes: Object.entries(point)
          .filter(([key]) => key !== 'date')
          .reduce((total, [, value]) => total + Number(value || 0), 0),
        distributions: 0,
      });
    }
    for (const pointDistribution of rapport?.linecharts.distributions_effectuees ?? []) {
      const point = parDate.get(pointDistribution.date) ?? {
        date: pointDistribution.date,
        ventes: 0,
        distributions: 0,
      };
      point.distributions = Number(pointDistribution.distributions_effectuees ?? 0);
      parDate.set(pointDistribution.date, point);
    }
    return Array.from(parDate.values()).sort((a, b) => a.date.localeCompare(b.date)).slice(-8).reverse();
  }, [rapport]);

  const kpis = rapport?.kpis;

  return (
    <WorkspaceLayout basePath="/company" active="dashboard" tag="· PHAOS TRACE — Espace Entreprise">
      <header className="page-heading">
        <div>
          <h1>Tableau de bord Entreprise</h1>
          <p className="sub">Stock, ventes, distributions et activité récente de votre entreprise.</p>
        </div>
        <button type="button" className="btn" onClick={() => void refresh()} disabled={loading}>
          {loading ? 'Actualisation…' : 'Actualiser'}
        </button>
      </header>

      {error && <div role="alert" className="section-error">{error}</div>}
      {stock?.erreurs_dolibarr.map((message) => (
        <div key={message} role="status" className="section-error">{message}</div>
      ))}

      <section className="import-summary" aria-label="Indicateurs entreprise">
        <article className="card"><span>Stock total entrepôt</span><strong className="metric-green">{nombre(stock?.total_stock)}</strong></article>
        <article className="card"><span>Ventes réalisées</span><strong>{nombre(kpis?.ventes_effectuees)}</strong></article>
        <article className="card"><span>Distributions effectuées</span><strong>{nombre(kpis?.distributions_effectuees)}</strong></article>
        <article className="card"><span>QR codes actifs</span><strong>{nombre(qrcodesActifs)}</strong></article>
      </section>

      {rapport && (
        <section style={{ display: 'grid', gap: 16, marginTop: 16 }}>
          <ReportLineChart
            titre="Mouvements récents"
            points={operationsRecentes.map((point) => ({ date: point.date, ventes: point.ventes, distributions: point.distributions }))}
            series={{
              ventes: { label: 'Ventes', color: '#2563eb' },
              distributions: { label: 'Distributions', color: '#16a34a' },
            }}
          />
          <section className="card table-card" aria-label="Dernières opérations">
            <div className="section-heading"><h2>Dernières opérations</h2></div>
            {operationsRecentes.length === 0 ? (
              <p className="sub">Aucune opération enregistrée.</p>
            ) : (
              <div className="table-scroll">
                <table>
                  <thead><tr><th>Date</th><th>Type</th><th>Opérations</th></tr></thead>
                  <tbody>
                    {operationsRecentes.map((operation) => (
                      <tr key={operation.date}>
                        <td>{operation.date}</td>
                        <td>Ventes et distributions</td>
                        <td>{nombre(operation.ventes + operation.distributions)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </section>
      )}
      {!rapport && loading && <p role="status">Chargement du tableau de bord…</p>}
      <div className="row" style={{ gap: 8, marginTop: 16 }}>
        <button type="button" className="btn primary" onClick={() => navigate('/company/carte')}>Voir la cartographie complète</button>
        <button type="button" className="btn" onClick={() => navigate('/company/stock')}>Voir le stock</button>
        <button type="button" className="btn" onClick={() => navigate('/company/rapports')}>Ouvrir les rapports</button>
      </div>
    </WorkspaceLayout>
  );
}
