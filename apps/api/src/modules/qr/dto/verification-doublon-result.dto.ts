/**
 * DTO et types pour le moteur de détection de doublons et contrôle d'intégrité avant activation.
 * Tâche 4.1 — PHAOS TRACE
 */

/**
 * Typologie des anomalies et motifs de rejet lors de la vérification de doublons.
 */
export enum TypeAnomalieDoublon {
  /** Code QR en double au sein de la sélection transmise pour activation (doublon intra-lot) */
  DOUBLON_INTRA_SELECTION = 'DOUBLON_INTRA_SELECTION',

  /** Identifiant ou code QR inexistant dans la base de données */
  CODE_INEXISTANT = 'CODE_INEXISTANT',

  /** Code QR déjà activé par le passé */
  DEJA_ACTIVE = 'DEJA_ACTIVE',

  /** Code QR actuellement bloqué suite à une anomalie ou litige antérieur */
  CODE_BLOQUE = 'CODE_BLOQUE',

  /** Code QR déjà distribué sur le terrain */
  DEJA_DISTRIBUE = 'DEJA_DISTRIBUE',

  /** Statut préalable invalide (doit être 'non-attribue' pour être activé) */
  STATUT_INVALIDE = 'STATUT_INVALIDE',

  /** Aucun produit associé trouvé en base (violation d'intégrité référentielle) */
  PRODUIT_MANQUANT = 'PRODUIT_MANQUANT',

  /** Collision de produit : le produit rattaché est déjà associé à un autre code dans la sélection */
  COLLISION_PRODUIT = 'COLLISION_PRODUIT',
}

/**
 * Détail d'une anomalie détectée sur un élément inspecté.
 */
export interface AnomalieDoublonItem {
  /** Identifiant ou code brut soumis à l'analyse */
  id_ou_code: string;

  /** Identifiant UUID du CodeQR (si trouvé en base) */
  code_qr_id?: string;

  /** Code textuel du QR (ex: QR-PHS-2026-FBA-000042) */
  code?: string;

  /** Numéro de série du produit lié */
  numero_serie?: string;

  /** Identifiant UUID du produit lié */
  produit_id?: string;

  /** Catégorie de l'anomalie détectée */
  type_anomalie: TypeAnomalieDoublon;

  /** Description détaillée et motif explicite de l'écart */
  motif: string;

  /** Statut actuel du code en base de données */
  statut_actuel?: string;

  /** Date d'activation antérieure (si applicable) */
  date_activation?: Date;
}

/**
 * Détail d'un QR code sain, conforme et éligible à l'activation.
 */
export interface CodeQrValideItem {
  /** UUID du CodeQR */
  id: string;

  /** Code textuel unique du QR */
  code: string;

  /** UUID du produit associé */
  produit_id: string;

  /** Numéro de série du produit associé (lisible en clair) */
  numero_serie: string;

  /** Modèle du produit */
  modele?: string;

  /** Statut actuel ('non-attribue') */
  statut: string;

  /** Date de génération du QR code */
  date_generation: Date;
}

/**
 * DTO résultat retourné par le vérificateur de doublons (Tâche 4.1).
 */
export class VerificationDoublonResultDto {
  /** Nombre total d'identifiants analysés */
  total_soumis!: number;

  /** Nombre d'éléments conformes prêts pour l'activation */
  total_valides!: number;

  /** Nombre total d'anomalies détectées */
  total_anomalies!: number;

  /** True si 100% de la sélection est saine (aucune anomalie) */
  est_valide!: boolean;

  /** Liste des éléments conformes et éligibles à l'activation */
  valides!: CodeQrValideItem[];

  /** Liste détaillée des anomalies détectées (doublons intra, inter-lots, statuts invalides) */
  anomalies!: AnomalieDoublonItem[];
}
