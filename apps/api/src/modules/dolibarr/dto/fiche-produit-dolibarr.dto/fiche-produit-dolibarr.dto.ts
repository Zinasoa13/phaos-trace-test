/**
 * DTOs de synchronisation des fiches produit vers Dolibarr — Tâche 3.3
 *
 * IMPORTANT : ces objets ne contiennent AUCUNE donnée liée au QR code
 * (ni url_image, ni code brut, ni signature HMAC, ni hash).
 */

/**
 * Représentation interne d'une fiche produit à synchroniser vers Dolibarr.
 * Utilisée dans les couches service pour construire le payload.
 */
export class FicheProduitDolibarrDto {
  /** Référence métier unique = numéro de série PHAOS (ex. PHS-2026-FBA-000042) */
  ref!: string;

  /** Libellé / désignation du produit (modele) */
  libelle!: string;

  /** Prix indicatif HT en FCFA (peut être null si non renseigné) */
  prix?: number;

  /** Catégorie de produit (ex. "Foyer amélioré") */
  categorie?: string;

  /** Type de combustible (ex. "bois", "charbon") */
  combustible?: string;

  /** Matériau principal */
  materiau?: string;

  /** Masse en kg */
  masse?: number;

  /** Rendement thermique (%) */
  rendement?: number;

  /** Économie de combustible (%) */
  economie_combustible?: number;

  /** Dimensions (ex. "30x25x20 cm") */
  dimensions?: string;
}

/**
 * Payload exact envoyé à l'API Dolibarr POST /products.
 *
 * Champs conformes à l'API REST Dolibarr v14+ :
 *   https://your-dolibarr/api/index.php/products
 *
 * QR code EXCLU de ce payload.
 */
export interface DolibarrCreateProduitPayload {
  /** Référence unique du produit dans Dolibarr */
  ref: string;

  /** Libellé affiché dans Dolibarr */
  label: string;

  /** Prix de vente HT */
  price?: number;

  /**
   * Type produit Dolibarr :
   *   0 = produit physique (bien),
   *   1 = service
   * On utilise 0 pour les foyers PHAOS (bien physique).
   */
  type: 0 | 1;

  /** Statut commercial (1 = à vendre) */
  status: 1;

  /** Statut achat */
  status_buy: 0 | 1;

  /** Note / description enrichie avec attributs techniques (sans QR) */
  note_public?: string;

  /** Poids du produit en kg */
  weight?: number;

  /** Unité de poids */
  weight_units?: string;

  /** Attributs extras libres */
  array_options?: Record<string, string | number | undefined>;
}
