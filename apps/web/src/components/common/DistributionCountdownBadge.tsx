import { useEffect, useState } from 'react';
import type { CompteAReboursProjet, Projet } from '../../services/projets.api';

function calculerLocal(projet: Projet, nowMs: number): CompteAReboursProjet {
  if (projet.hors_fenetre_distribution) {
    return {
      statut_delai: 'EN_RETARD',
      couleur: 'rouge',
      libelle: 'Enregistrée hors fenêtre prévue',
      jours_restants: 0,
      heures_restantes: 0,
      jours_retard: null,
      hors_fenetre: true,
    };
  }
  if (projet.distribution_id) {
    return {
      statut_delai: 'A_TEMPS',
      couleur: 'vert',
      libelle: 'Distribution enregistrée dans les temps',
      jours_restants: 0,
      heures_restantes: 0,
      jours_retard: 0,
      hors_fenetre: false,
    };
  }
  const finRaw = projet.date_fin_distribution || projet.date_distribution_prevue;
  if (!finRaw) {
    return {
      statut_delai: 'A_TEMPS',
      couleur: 'vert',
      libelle: 'Aucune échéance',
      jours_restants: null,
      heures_restantes: null,
      jours_retard: null,
      hors_fenetre: false,
    };
  }
  const finMs = new Date(finRaw).getTime();
  const debutMs = projet.date_debut_distribution
    ? new Date(projet.date_debut_distribution).getTime()
    : null;
  const diffMs = finMs - nowMs;
  const MS_PAR_JOUR = 86_400_000;
  const MS_PAR_HEURE = 3_600_000;

  if (diffMs < 0) {
    const joursRetard = Math.max(1, Math.ceil(Math.abs(diffMs) / MS_PAR_JOUR));
    return {
      statut_delai: 'EN_RETARD',
      couleur: 'rouge',
      libelle: `En retard de ${joursRetard} j`,
      jours_restants: 0,
      heures_restantes: 0,
      jours_retard: joursRetard,
      hors_fenetre: false,
    };
  }

  const dureeTotaleMs = debutMs !== null ? Math.max(1, finMs - debutMs) : null;
  const approche =
    diffMs <= 3 * MS_PAR_JOUR ||
    (dureeTotaleMs !== null && diffMs / dureeTotaleMs <= 0.2);
  const joursRestants = Math.floor(diffMs / MS_PAR_JOUR);
  const heuresRestantes = Math.floor((diffMs % MS_PAR_JOUR) / MS_PAR_HEURE);

  return {
    statut_delai: approche ? 'APPROCHE_ECHEANCE' : 'A_TEMPS',
    couleur: approche ? 'orange' : 'vert',
    libelle: `${joursRestants}j ${heuresRestantes}h restants`,
    jours_restants: joursRestants,
    heures_restantes: heuresRestantes,
    jours_retard: 0,
    hors_fenetre: false,
  };
}

const STYLES_COULEUR: Record<
  'vert' | 'orange' | 'rouge',
  { bg: string; border: string; text: string; dot: string }
> = {
  vert: {
    bg: 'rgba(22, 163, 74, 0.12)',
    border: 'rgba(22, 163, 74, 0.35)',
    text: '#15803d',
    dot: '#16a34a',
  },
  orange: {
    bg: 'rgba(217, 119, 6, 0.12)',
    border: 'rgba(217, 119, 6, 0.35)',
    text: '#b45309',
    dot: '#d97706',
  },
  rouge: {
    bg: 'rgba(220, 38, 38, 0.12)',
    border: 'rgba(220, 38, 38, 0.35)',
    text: '#b91c1c',
    dot: '#dc2626',
  },
};

export default function DistributionCountdownBadge({ projet }: { projet: Projet }) {
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    const timer = window.setInterval(() => setNowMs(Date.now()), 60_000);
    return () => window.clearInterval(timer);
  }, []);

  const info = projet.compte_a_rebours ?? calculerLocal(projet, nowMs);
  const palette = STYLES_COULEUR[info.couleur] ?? STYLES_COULEUR.vert;

  return (
    <span
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: 6,
        padding: '3px 9px',
        borderRadius: 999,
        fontSize: 12,
        fontWeight: 600,
        backgroundColor: palette.bg,
        border: `1px solid ${palette.border}`,
        color: palette.text,
        whiteSpace: 'nowrap',
      }}
      title={info.statut_delai}
    >
      <span
        style={{
          width: 7,
          height: 7,
          borderRadius: '50%',
          backgroundColor: palette.dot,
        }}
      />
      {info.libelle}
    </span>
  );
}
