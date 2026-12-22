import React from 'react';

export interface SubscriptionExpiredLockScreenProps {
  /** Indique si l'écran de verrouillage doit être affiché. */
  isOpen: boolean;
  /** Message explicite renvoyé par l'API (ex: code SUBSCRIPTION_EXPIRED). */
  message?: string;
  /** Date d'expiration éventuelle formatée ou brute. */
  dateExpiration?: string;
  /** Pourcentage restant éventuel (généralement 0). */
  pourcentageRestant?: number;
  /** Action optionnelle pour fermer/réessayer si le parent gère l'état. */
  onRetry?: () => void;
  /** Action optionnelle pour déconnecter la session courante. */
  onLogout?: () => void;
}

export const SubscriptionExpiredLockScreen: React.FC<
  SubscriptionExpiredLockScreenProps
> = ({
  isOpen,
  message = "Votre abonnement de 30 jours est expiré ou inactif. L'accès aux fonctionnalités métier est temporairement verrouillé.",
  dateExpiration,
  pourcentageRestant,
  onRetry,
  onLogout,
}) => {
  if (!isOpen) {
    return null;
  }

  const pct =
    typeof pourcentageRestant === 'number'
      ? Math.max(0, Math.min(100, pourcentageRestant))
      : null;

  return (
    <div className="lock-overlay">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="subscription-expired-title"
        className="lock-dialog"
      >
        <div className="lock-dialog__head">
          <div className="lock-dialog__icon" aria-hidden="true">
            <svg width="24" height="24" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z"
              />
            </svg>
          </div>
          <div>
            <span className="sub-banner__code">SUBSCRIPTION_EXPIRED</span>
            <h2 id="subscription-expired-title">Abonnement expiré ou inactif</h2>
          </div>
        </div>

        <p>{message}</p>

        {(dateExpiration || pct !== null) && (
          <div className="lock-dialog__state">
            <span>
              État du cycle (30 jours) : <strong>Inactif / Expiré</strong>
            </span>
            {pct !== null && (
              <span>
                Restant : <strong>{pct}%</strong>
              </span>
            )}
            {dateExpiration && (
              <span>
                Date d'expiration : <strong>{dateExpiration}</strong>
              </span>
            )}
          </div>
        )}

        <div className="lock-dialog__hint">
          Veuillez contacter le <strong>Superadmin</strong> afin de réactiver
          votre abonnement pour une nouvelle période de 30 jours et rétablir
          l'accès à vos tableaux de bord, à la cartographie et aux opérations.
        </div>

        {(onRetry || onLogout) && (
          <div className="lock-dialog__actions">
            {onLogout && (
              <button type="button" className="btn" onClick={onLogout}>
                Se déconnecter
              </button>
            )}
            {onRetry && (
              <button type="button" className="btn primary" onClick={onRetry}>
                Vérifier à nouveau
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
};

export default SubscriptionExpiredLockScreen;
