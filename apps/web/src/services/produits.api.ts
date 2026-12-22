import { authenticatedFetch } from './api-client';

const API_BASE = import.meta.env.VITE_API_URL ?? 'http://localhost:3000';
const MESSAGE_ACCES_REFUSE = 'Accès refusé : produit rattaché à une autre organisation';

export interface AspectsTechniquesProduit {
  type_foyer: string;
  materiaux_utilises: string;
  modeles_disponibles: string;
  masse_foyer: string | null;
  dimensions_principales: string | null;
  performance_bois_de_feu: string | null;
  performance_charbon_de_bois: string | null;
  durabilite: string | null;
  capacite_de_production_par_atelier: string | null;
  capacite_totale_de_production: string | null;
  capacite_de_stockage: string | null;
  conformite: 'conforme' | 'non_conforme';
  norme_reference?: string | null;
}

export interface Produit {
  id: string;
  numero_serie: string;
  numero_lot?: string;
  modele: string;
  reference_lot?: string;
  categorie?: string;
  combustible?: string;
  materiau?: string;
  dimensions?: string;
  conformite?: string | null;
  norme_reference?: string | null;
  chambre_combustion?: string;
  epaisseur_insert?: number;
  epaisseur_coque?: number;
  hauteur_pose_marmite?: number;
  duree_vie?: string;
  prix_indicatif?: number;
  masse?: number;
  rendement?: number;
  economie_combustible?: number;
  aspects_techniques?: AspectsTechniquesProduit;
  statut_conformite?: string;
  statut_stock?: string;
  statut_vente?: string | null;
  unites?: number;
  id_produit_dolibarr?: string | null;
  codeQr?: { id: string; code: string; statut: string };
  lotProduit?: { id: string; code_lot: string; signature_caracteristiques?: string };
  lotImport?: {
    id: string;
    nom_fichier: string;
    statut: string;
    empreinte_fichier: string;
    date_creation?: string;
  };
}

export interface ProduitDetails extends Produit {
  donnees_commerciales: {
    libelle: string | null;
    description: string | null;
    prix_reference: number | null;
    reference: string | null;
  };
  dolibarr_indisponible: boolean;
  source_donnees: 'dolibarr' | 'local_fallback';
  message_information?: string;
  situation?: SituationProduit | null;
}

export interface SituationProduit {
  possesseur: { nom: string; type: string } | null;
  dernier_mouvement: {
    type: string;
    date: string;
    responsable: string | null;
    fonction_responsable: string;
  } | null;
  garantie: {
    statut: string;
    pourcentage_restant: number;
    date_activation: string;
    date_expiration: string;
  } | null;
  incident: { detail: string | null; date: string; menage: string } | null;
}

/** Couleurs (fond, bordure, texte) du badge de chaque type de mouvement. */
export const COULEURS_MOUVEMENT: Record<string, { bg: string; border: string; text: string }> = {
  'Distribution': { bg: 'rgba(59,130,246,0.15)', border: 'rgba(59,130,246,0.5)', text: '#60a5fa' },
  'Vente finale': { bg: 'rgba(34,197,94,0.15)', border: 'rgba(34,197,94,0.5)', text: '#4ade80' },
  'Vente à revendeur': { bg: 'rgba(168,85,247,0.15)', border: 'rgba(168,85,247,0.5)', text: '#c084fc' },
  'Vente finale par revendeur': { bg: 'rgba(20,184,166,0.15)', border: 'rgba(20,184,166,0.5)', text: '#2dd4bf' },
  'Retour': { bg: 'rgba(245,158,11,0.15)', border: 'rgba(245,158,11,0.5)', text: '#fbbf24' },
  'Rebut': { bg: 'rgba(239,68,68,0.15)', border: 'rgba(239,68,68,0.5)', text: '#f87171' },
};

export const LIBELLES_INCIDENT: Record<string, string> = {
  casse: 'Casse',
  defaut_fabrication: 'Défaut de fabrication',
  inadaptation_marmites_locales: 'Inadaptation aux habitudes culinaires / marmites locales',
  poignee_desserree: 'Poignée desserrée',
  allumage_difficile: 'Allumage difficile',
};

export interface ProductHistoryProof {
  id: string;
  url_fichier: string;
  type_mime: string;
  date_capture: string;
  type_source: string;
}

export interface ProductHistoryEvent {
  id: string;
  horodatage: string;
  nature_evenement: string;
  libelle: string;
  acteur_responsable: string | null;
  localisation: string | null;
  statut_resultant: string | null;
  description?: string;
  preuves: ProductHistoryProof[];
}

export interface CaracteristiquesLotProduit {
  modele: string | null;
  categorie: string | null;
  combustible: string | null;
  materiau: string | null;
  prix_indicatif: number | null;
  masse: number | null;
  rendement: number | null;
  economie_combustible: number | null;
  chambre_combustion: string | null;
  epaisseur_insert: number | null;
  epaisseur_coque: number | null;
  hauteur_pose_marmite: number | null;
  dimensions: string | null;
  duree_vie: string | null;
  norme_reference: string;
  resultat_essai: string;
  statut_conformite: string | null;
  unites: number;
}

/** Lot de produits proposé dans le formulaire entreprise / fournisseur. */
export interface LotProduitOption {
  id: string;
  code_lot: string;
  signature_caracteristiques: string | null;
  id_entreprise_ref: string | null;
  entreprise_id: string | null;
  deja_rattache: boolean;
  nombre_produits: number;
  unites: number;
  reference_lot_groupee: string | null;
  reference_unique: string | null;
  references_produits: string[];
  caracteristiques: CaracteristiquesLotProduit;
}

/** Fiche technique d'un lot de foyers enregistré en base. */
export interface FicheTechniqueFoyer extends LotProduitOption {
  entreprise_nom: string | null;
  /** Unités par statut de stock (clé = valeur brute du statut). */
  stock: Record<string, number>;
  date_creation: string;
}

export interface CartographieFiltres {
  entrepriseId?: string;
  statut?: string;
  modele?: string;
  dateDebut?: string;
  dateFin?: string;
}

export interface PointTrajetProduit {
  id: string;
  produitId: string;
  horodatage: string;
  nature: 'entrepot' | 'distribution';
  evenement: string;
  latitude: number;
  longitude: number;
  lieu: string | null;
  responsable: string | null;
  statut: string | null;
  scoreRisque: string | null;
  indicateursTerritoriaux: {
    passagesLieu: number;
    anomaliesLieu: number;
    totalPassages: number;
  };
}

export interface TrajetProduit {
  produitId: string;
  numeroSerie: string;
  points: PointTrajetProduit[];
  agregats: {
    nombrePoints: number;
    nombreEntrepots: number;
    nombreAnomalies: number;
    distanceKm: number;
    premierPassage: string | null;
    dernierPassage: string | null;
    parTerritoire: Array<{
      lieu: string;
      passages: number;
      anomalies: number;
      dernierPassage: string;
    }>;
  };
  filtres: CartographieFiltres;
}

async function demander<T>(url: string): Promise<T> {
  const response = await authenticatedFetch(url, {
    headers: { 'x-channel': 'WEB' },
  });
  const body = await response.json().catch(() => ({}));
  if (!response.ok) {
    const message = Array.isArray(body.message) ? body.message.join(', ') : body.message;
    throw new Error(response.status === 403 ? MESSAGE_ACCES_REFUSE : message || `Erreur serveur (${response.status})`);
  }
  return body.data ?? body;
}

export const produitsApi = {
  async lister(): Promise<Produit[]> {
    const produits = await demander<Produit[]>(`${API_BASE}/api/v1/products`);
    return produits.map((produit) => ({
      ...produit,
      numero_lot:
        produit.numero_lot ??
        produit.lotProduit?.code_lot ??
        produit.reference_lot,
    }));
  },
  async validerImportProduits(
    produits: Array<Record<string, unknown>>,
    nom_fichier?: string,
  ): Promise<{
    total: number;
    produits: Array<{
      id: string;
      numero_serie: string;
      numero_lot: string;
      modele: string;
      unites: number;
      code_qr: string | null;
      statut_qr: string;
      url_image_qr: string | null;
      dolibarr: {
        id_produit_dolibarr: string | null;
        numero_serie: string;
        numero_lot: string;
        modele: string;
        unites: number;
        dolibarr_synchronise: boolean;
        dolibarr_erreur?: string;
      };
    }>;
  }> {
    const response = await authenticatedFetch(`${API_BASE}/api/v1/products/validate-import`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-channel': 'WEB' },
      body: JSON.stringify({ produits, nom_fichier }),
    });
    const body = await response.json().catch(() => ({}));
    if (!response.ok) {
      const message = Array.isArray(body.message) ? body.message.join(', ') : body.message;
      throw new Error(message || `Erreur serveur (${response.status})`);
    }
    return body.data ?? body;
  },
  rechercher(query: string): Promise<Produit[]> {
    return demander(`${API_BASE}/api/v1/products/search?q=${encodeURIComponent(query)}&mode=numero_serie`);
  },
  /**
   * Liste les lots rattachables à une entreprise. Sans `entrepriseId`, l'API
   * retourne les lots encore non rattachés (création d'entreprise).
   */
  listerLots(entrepriseId?: string): Promise<LotProduitOption[]> {
    const qs = entrepriseId ? `?entrepriseId=${encodeURIComponent(entrepriseId)}` : '';
    return demander(`${API_BASE}/api/v1/products/lots${qs}`);
  },
  listerFichesTechniques(): Promise<FicheTechniqueFoyer[]> {
    return demander(`${API_BASE}/api/v1/products/fiches-techniques`);
  },
  obtenir(id: string): Promise<ProduitDetails> {
    return demander(`${API_BASE}/api/v1/products/${encodeURIComponent(id)}/details`);
  },
  obtenirHistorique(id: string): Promise<ProductHistoryEvent[]> {
    return demander(`${API_BASE}/api/v1/products/${encodeURIComponent(id)}/history`);
  },
  obtenirTrajet(id: string, filtres: CartographieFiltres = {}): Promise<TrajetProduit> {
    const params = new URLSearchParams();
    for (const [cle, valeur] of Object.entries(filtres)) {
      if (valeur) params.set(cle, valeur);
    }
    const query = params.toString();
    return demander(`${API_BASE}/api/v1/products/${encodeURIComponent(id)}/map${query ? `?${query}` : ''}`);
  },
  async supprimerProduitsImportes(lotId?: string): Promise<{
    produits_supprimes: number;
    lots_supprimes: number;
    lots_produits_supprimes: number;
    lots_imports_supprimes: number;
  }> {
    const qs = lotId ? `?lotId=${encodeURIComponent(lotId)}` : '';
    const response = await authenticatedFetch(`${API_BASE}/api/v1/products/imports${qs}`, {
      method: 'DELETE',
      headers: { 'x-channel': 'WEB' },
    });
    const body = await response.json().catch(() => ({}));
    if (!response.ok) {
      const message = Array.isArray(body.message) ? body.message.join(', ') : body.message;
      throw new Error(message || `Erreur serveur (${response.status})`);
    }
    return body.data ?? body;
  },
  async supprimerBrouillonImport(lotId: string): Promise<{
    produits_supprimes: number;
    lots_supprimes: number;
    lots_produits_supprimes: number;
    lots_imports_supprimes: number;
  }> {
    const response = await authenticatedFetch(
      `${API_BASE}/api/v1/products/imports/draft?lotId=${encodeURIComponent(lotId)}`,
      {
        method: 'DELETE',
        headers: { 'x-channel': 'WEB' },
      },
    );
    const body = await response.json().catch(() => ({}));
    if (!response.ok) {
      const message = Array.isArray(body.message)
        ? body.message.join(', ')
        : body.message;
      throw new Error(message || `Erreur serveur (${response.status})`);
    }
    return body.data ?? body;
  },
};
