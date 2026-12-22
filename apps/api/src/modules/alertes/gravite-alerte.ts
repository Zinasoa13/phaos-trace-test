export type NiveauGravite = 'CRITIQUE' | 'ELEVEE' | 'MOYENNE';
export type CouleurGravite = 'rouge' | 'orange' | 'jaune';

const GRAVITES: Record<string, NiveauGravite> = {
  STOCK_NEGATIF: 'CRITIQUE',
  DOUBLON_QR: 'CRITIQUE',
  DOUBLON_QR_CODE: 'CRITIQUE',
  QR_CODE_INCONNU: 'CRITIQUE',
  COLLISION_PRODUIT: 'CRITIQUE',
  CORRUPTED_PAYLOAD: 'CRITIQUE',
  UNAUTHORIZED_ACTIVATION: 'CRITIQUE',
  RETARD_PROJET_DISTRIBUTION: 'CRITIQUE',
  LOT_INSUFFISANT: 'ELEVEE',
  APPROCHE_ECHEANCE_PROJET_DISTRIBUTION: 'ELEVEE',
  ECART_QUOTA_DISTRIBUTION: 'ELEVEE',
  MANQUE_PREUVE_FACTURE: 'MOYENNE',
};

const SCORE_MINIMUM: Record<NiveauGravite, number> = {
  CRITIQUE: 0.9,
  ELEVEE: 0.7,
  MOYENNE: 0.4,
};

export function estGraviteImposee(type: string): boolean {
  return Object.prototype.hasOwnProperty.call(GRAVITES, type);
}

export function definirGravite(
  type: string,
  niveauParDefaut: NiveauGravite = 'MOYENNE',
): {
  niveau_gravite: NiveauGravite;
  gravite: 'grave' | 'moyenne' | 'faible';
  couleur: CouleurGravite;
  score_risque: number;
  score_risque_minimum: number;
} {
  const niveau = GRAVITES[type] ?? niveauParDefaut;
  return {
    niveau_gravite: niveau,
    gravite:
      niveau === 'CRITIQUE' ? 'grave' : niveau === 'ELEVEE' ? 'moyenne' : 'faible',
    couleur:
      niveau === 'CRITIQUE' ? 'rouge' : niveau === 'ELEVEE' ? 'orange' : 'jaune',
    score_risque: SCORE_MINIMUM[niveau],
    score_risque_minimum: SCORE_MINIMUM[niveau],
  };
}

export function prioriteGravite(niveau: string | null | undefined): number {
  switch (niveau) {
    case 'CRITIQUE':
      return 3;
    case 'ELEVEE':
      return 2;
    case 'MOYENNE':
      return 1;
    default:
      return 0;
  }
}
