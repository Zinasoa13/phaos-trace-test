export type StatutQrProduit = 'non_genere' | 'genere' | 'non-attribue' | 'active' | 'distribue' | 'bloque';

export interface ProduitDolibarrSyncInfo {
  id_produit_dolibarr: string | null;
  numero_serie: string;
  numero_lot: string;
  modele: string;
  unites?: number;
  dolibarr_synchronise: boolean;
  dolibarr_erreur?: string;
}

export interface ProduitImportPreview {
  numero_serie: string;
  numero_lot: string;
  lot_produit_id?: string;
  entreprise?: string;
  categorie?: string;
  modele: string;
  combustible?: string;
  materiau?: string;
  prix_indicatif?: number;
  masse?: number;
  rendement?: number;
  economie_combustible?: number;
  dimensions?: string;
  chambre_combustion?: string;
  epaisseur_insert?: number;
  epaisseur_coque?: number;
  hauteur_pose_marmite?: number;
  duree_vie?: string;
  unites: number;
  statut_conformite?: string;
  score_risque?: number;
  motifs_non_conformite?: string[];
  code_qr?: string | null;
  statut_qr: StatutQrProduit;
  url_image_qr?: string | null;
  dolibarr?: ProduitDolibarrSyncInfo;
}

export interface StockLotDetail {
  numero_lot: string;
  modele: string;
  entreprise_id: string | null;
  entreprise_nom: string | null;
  nombre_produits: number;
  total_unites: number;
  stock_dolibarr: number;
  source_stock: 'dolibarr' | 'local';
}

export interface StockEntrepriseSummary {
  total_stock: number;
  total_produits: number;
  source: 'dolibarr' | 'mixte' | 'local';
  lots: StockLotDetail[];
}
