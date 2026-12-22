/**
 * Données produit normalisées depuis le fichier Excel technique.
 * Les propriétés historiques restent dérivées pour les services métier qui
 * consomment encore le modèle produit précédent; elles ne sont pas des colonnes Excel.
 */
export class ProduitParseDto {
  type_foyer?: string;
  materiaux_utilises?: string;
  modeles_disponibles?: string;
  masse_foyer?: string;
  dimensions_principales?: string;
  performance_bois_de_feu?: string;
  performance_charbon_de_bois?: string;
  durabilite?: string;
  capacite_de_production_par_atelier?: string;
  capacite_totale_de_production?: string;
  capacite_de_stockage?: string;
  conformite?: string;

  id_produit?: string;
  entreprise?: string;
  numero_serie!: string;
  modele!: string;
  combustible!: string;
  categorie!: string;
  materiau?: string;
  prix_indicatif?: number;
  masse?: number;
  rendement?: number;
  economie_combustible?: number;
  dimensions?: string;
  norme_reference?: string;
  chambre_combustion?: string;
  epaisseur_insert?: number;
  epaisseur_coque?: number;
  hauteur_pose_marmite?: number;
  duree_vie?: string;
  quantite?: number;
  unites?: number;
  reference_lot?: string;
  numero_ligne!: number;
}
