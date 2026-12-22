/**
 * Types de la cartographie réelle PHAOS TRACE.
 * Alignés sur la réponse de `GET /api/v1/cartographie/donnees`.
 */

export type PrecisionPosition = 'GPS_MOBILE' | 'REGION' | 'INCONNUE';

export type TypeMouvementFiltre =
  | 'TOUS'
  | 'TOUTES_VENTES'
  | 'VENTE'
  | 'DISTRIBUTION'
  | 'REVENDEUR'
  | 'VENTE_FINALE'
  | 'VENTE_A_REVENDEUR'
  | 'VENTE_FINALE_PAR_REVENDEUR'
  | 'DISTRIBUTION_SUBVENTIONNEE'
  | 'SAV_RETOUR'
  | 'SAV_REBUT'
  | 'SAV_SUIVI';

export interface AcheteurCartographie {
  id: string | null;
  type: 'REVENDEUR' | 'CLIENT';
  nom_complet: string | null;
  raison_sociale: string | null;
  telephone: string | null;
  contact: string | null;
  adresse: string | null;
  point_vente: string | null;
  identifiant: string | null;
  cin: string | null;
  organisation: string | null;
  region: string | null;
  latitude: number | null;
  longitude: number | null;
}

export interface PointCartographie {
  latitude: number | null;
  longitude: number | null;
  precision_position: PrecisionPosition;
}

export interface MenageCartographie extends PointCartographie {
  id: string;
  numero_serie?: string | null;
  nom?: string | null;
  canal?: string | null;
  region?: string | null;
  statut?: string | null;
  date_mouvement?: string | null;
}

export interface MouvementCartographie extends PointCartographie {
  id: string;
  date_mouvement: string;
  type_mouvement: string;
  produit_id?: string | null;
  numero_serie?: string | null;
  agent?: string | null;
  revendeur?: string | null;
  acheteur?: AcheteurCartographie | null;
  revendeur_vendeur?: AcheteurCartographie | null;
  menage_id?: string | null;
  menage?: string | null;
  menage_numero_serie?: string | null;
  region?: string | null;
  statut_menage?: string | null;
  /** Canal de la distribution : `gratuit` ou `subventionne`. */
  canal_distribution?: string | null;
}

export interface RegionCartographie {
  region: string;
  menages_total: number;
  menages_non_definis: number;
  menages_vente: number;
  menages_distribution: number;
  ventes: number;
  distributions: number;
  revendeurs: number;
  sav: number;
  mouvements_total: number;
  foyers_servis: number;
  taux_couverture: number;
}

export interface DonneesCartographie {
  role: string;
  menages: MenageCartographie[];
  mouvements: MouvementCartographie[];
  regions: RegionCartographie[];
  total_menages: number;
  total_mouvements: number;
}

export interface FiltresCartographie {
  region?: string;
  entrepriseId?: string;
  typeMouvement?: TypeMouvementFiltre;
  statutMenage?: string;
  periode?: string;
}
