import React, { useEffect, useState } from 'react';
import { Clock, Lock } from 'lucide-react';
import { useAuthStore } from '../../store/auth.store';
import {
  subscriptionsService,
  type MySubscriptionStatus,
} from '../../services/subscriptions.service';

const CLIENT_SUBSCRIPTION_ROLES = new Set([
  'RESPONSABLE_ENTREPRISE',
  'MINISTERE',
]);

function formatShortDate(dateIso?: string | null): string {
  if (!dateIso) return '—';
  const parsed = new Date(dateIso);
  if (Number.isNaN(parsed.getTime())) return dateIso;
  return new Intl.DateTimeFormat('fr-FR', { dateStyle: 'medium' }).format(parsed);
}

/**
 * Tâche 1.6 — Bannière d'information affichée dans l'en-tête client.
 * Indique l'état actif de l'abonnement (cycle de 30 jours, % restant / échéance)
 * et bascule immédiatement en alerte de verrouillage dès l'expiration.
 */
export const ActiveSubscriptionHeaderBanner: React.FC = () => {
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  const role = useAuthStore((s) => s.role);
  const subscriptionExpired = useAuthStore((s) => s.subscriptionExpired);
  const subscriptionExpiredInfo = useAuthStore((s) => s.subscriptionExpiredInfo);
  const setSubscriptionExpired = useAuthStore((s) => s.setSubscriptionExpired);

  const [status, setStatus] = useState<MySubscriptionStatus | null>(null);

  const upperRole = (role || '').toUpperCase();
  const isClientRole = CLIENT_SUBSCRIPTION_ROLES.has(upperRole);

  useEffect(() => {
    if (!isAuthenticated || !isClientRole) {
      setStatus(null);
      return;
    }

    let active = true;
    subscriptionsService
      .getMonAbonnement()
      .then((data) => {
        if (!active) return;
        setStatus(data);
        if (data.est_soumis_abonnement && !data.est_actif) {
          setSubscriptionExpired({
            message:
              "Votre abonnement d'un mois est expiré ou inactif. Veuillez contacter le Superadmin.",
            dateExpiration: data.date_expiration ?? undefined,
            pourcentageRestant: data.pourcentage_restant,
          });
        }
      })
      .catch(() => {
        // Les erreurs réseau ponctuelles n'écrasent pas l'état existant
      });

    return () => {
      active = false;
    };
  }, [isAuthenticated, isClientRole, setSubscriptionExpired]);

  if (!isAuthenticated || !isClientRole) {
    return null;
  }

  const isLocked =
    subscriptionExpired || (status !== null && status.est_soumis_abonnement && !status.est_actif);

  if (isLocked) {
    return (
      <div role="alert" className="sub-banner bad">
        <span className="sub-banner__status">
          <Lock size={14} aria-hidden="true" />
          Abonnement expiré ou bloqué
        </span>
        <span className="sub-banner__cycle">
          {subscriptionExpiredInfo?.message ??
            'Contactez le Superadmin pour réactiver votre cycle de 30 jours.'}
        </span>
        <span className="sub-banner__meter">
          <span className="sub-banner__code">ABONNEMENT_EXPIRE</span>
        </span>
      </div>
    );
  }

  if (!status) {
    return null;
  }

  const pct = Math.max(0, Math.min(100, Math.round(status.pourcentage_restant * 10) / 10));
  // Mêmes seuils que la jauge : > 50 % vert, 20-50 % orange, < 20 % rouge.
  const tone = pct > 50 ? '' : pct >= 20 ? ' warn' : ' bad';

  return (
    <div role="status" className={`sub-banner${tone}`}>
      <span className="sub-banner__status">
        <span className="sub-banner__dot" aria-hidden="true" />
        Abonnement actif
      </span>
      <span className="sub-banner__cycle">Cycle mensuel · 30 jours</span>

      <span className="sub-banner__meter">
        <span
          className="sub-banner__bar"
          role="progressbar"
          aria-valuenow={pct}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-label="Abonnement restant"
        >
          <i style={{ '--pct': `${pct}%` } as React.CSSProperties} />
        </span>
        <span className="sub-banner__pct">
          {pct}% · {status.jours_restants} j
        </span>
        {status.date_expiration && (
          <span className="sub-banner__due">
            <Clock size={12} aria-hidden="true" />
            Échéance <strong>{formatShortDate(status.date_expiration)}</strong>
          </span>
        )}
      </span>
    </div>
  );
};

export default ActiveSubscriptionHeaderBanner;
