import React from 'react';

export interface SubscriptionProgressGaugeProps {
  /** Pourcentage restant sur la période de 30 jours (0 à 100). */
  percentage: number;
  /** Masque ou affiche l'étiquette numérique à droite de la barre. */
  showLabel?: boolean;
  /** Hauteur de la barre. */
  size?: 'sm' | 'md' | 'lg';
}

export const SubscriptionProgressGauge: React.FC<
  SubscriptionProgressGaugeProps
> = ({ percentage, showLabel = true, size = 'md' }) => {
  const clamped = Number.isFinite(percentage)
    ? Math.max(0, Math.min(100, Math.round(percentage * 100) / 100))
    : 0;

  // Règle métier : vert > 50 %, orange 20-50 %, rouge < 20 %
  const tone = clamped > 50 ? '' : clamped >= 20 ? ' warn' : ' bad';

  return (
    <div className={`gauge ${size}${tone}`}>
      <div
        className="gauge__track"
        role="progressbar"
        aria-valuenow={clamped}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label={`Pourcentage d'abonnement restant : ${clamped}%`}
      >
        <div
          className="gauge__fill"
          style={{ '--pct': `${clamped}%` } as React.CSSProperties}
        />
      </div>
      {showLabel && <span className="gauge__label">{clamped}%</span>}
    </div>
  );
};

export default SubscriptionProgressGauge;
