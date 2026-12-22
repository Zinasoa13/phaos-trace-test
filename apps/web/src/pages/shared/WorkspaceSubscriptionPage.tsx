import { useCallback, useEffect, useState } from 'react';
import WorkspaceLayout from '../../components/layout/WorkspaceLayout';
import { subscriptionsService, type MySubscriptionStatus } from '../../services/subscriptions.service';
import { SubscriptionProgressGauge } from '../../components/subscription/SubscriptionProgressGauge';
import { useAuthStore } from '../../store/auth.store';

function date(value: string | null): string {
  if (!value) return '—';
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? value : new Intl.DateTimeFormat('fr-FR', { dateStyle: 'medium' }).format(parsed);
}

export default function WorkspaceSubscriptionPage() {
  const role = useAuthStore((state) => state.role)?.toUpperCase();
  const basePath = role === 'MINISTERE' ? '/institution' : '/company';
  const [status, setStatus] = useState<MySubscriptionStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setError('');
    try {
      setStatus(await subscriptionsService.getMonAbonnement());
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Impossible de charger votre abonnement.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  return (
    <WorkspaceLayout basePath={basePath} tag="· PHAOS TRACE — Mon abonnement">
      <header className="page-heading">
        <div><h1>Abonnement & Suivi</h1><p className="sub">Consultez votre plan et son utilisation.</p></div>
        <button type="button" className="btn" disabled={loading} onClick={() => void load()}>{loading ? 'Actualisation…' : 'Actualiser'}</button>
      </header>
      {error && <div role="alert" className="section-error">{error}</div>}
      {loading && !status && <p role="status">Chargement de l’abonnement…</p>}
      {status && (
        <section className="card sub-card" aria-label="Détail de l’abonnement">
          <div className="sub-card__head">
            <h2>Plan {status.est_soumis_abonnement ? 'mensuel' : 'PHAOS TRACE'}</h2>
            <span className={`status-pill ${status.est_actif ? 'green' : status.est_soumis_abonnement ? 'red' : 'grey'}`}>
              {status.est_actif ? 'Actif' : status.est_soumis_abonnement ? 'Inactif / expiré' : 'Sans abonnement requis'}
            </span>
          </div>
          <div className="stat-grid">
            <div className="stat"><span>Début</span><strong>{date(status.date_debut)}</strong></div>
            <div className="stat"><span>Validité jusqu’au</span><strong>{date(status.date_expiration)}</strong></div>
            <div className="stat"><span>Jours restants</span><strong>{status.jours_restants}</strong></div>
          </div>
          <div className="gauge-block">
            <div className="gauge-block__row"><span>Utilisation restante</span></div>
            <SubscriptionProgressGauge percentage={status.pourcentage_restant} size="lg" />
          </div>
        </section>
      )}
    </WorkspaceLayout>
  );
}
