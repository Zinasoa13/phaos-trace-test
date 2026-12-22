import { authenticatedFetch } from './api-client';
import { authStorage } from './auth.storage';
import { filtrerElementsTraites } from '../database/offline-db';

import { API_BASE_URL as API_BASE } from './api-base';

export interface Produit {
  id: string;
  numero_serie: string;
  modele: string;
  reference_lot?: string;
  categorie?: string;
  combustible?: string;
  materiau?: string;
  dimensions?: string;
  prix_indicatif?: number;
  masse?: number;
  rendement?: number;
  economie_combustible?: number;
  statut_conformite?: string;
  statut_stock?: string;
  codeQr?: { id: string; code: string; statut: string };
  lotProduit?: { id: string; code_lot: string; signature_caracteristiques?: string };
  lotImport?: { id: string; nom_fichier: string; statut: string; empreinte_fichier: string };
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
  'Distribution': { bg: '#dbeafe', border: '#93c5fd', text: '#1e40af' },
  'Vente finale': { bg: '#dcfce7', border: '#86efac', text: '#166534' },
  'Vente à revendeur': { bg: '#ffedd5', border: '#fdba74', text: '#c2410c' },
  'Vente finale par revendeur': { bg: '#ccfbf1', border: '#5eead4', text: '#115e59' },
  'Retour': { bg: '#fef3c7', border: '#fcd34d', text: '#92400e' },
  'Rebut': { bg: '#fee2e2', border: '#fca5a5', text: '#991b1b' },
  'Remplacement': { bg: '#ccfbf1', border: '#5eead4', text: '#0f766e' },
  'Remplacé': { bg: '#f1f5f9', border: '#cbd5e1', text: '#334155' },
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

async function demander<T>(url: string): Promise<T> {
  const token = await authStorage.getAccessToken();
  const response = await authenticatedFetch(url, { headers: { 'x-channel': 'MOBILE', ...(token ? { Authorization: `Bearer ${token}` } : {}) } });
  const body = await response.json().catch(() => ({}));
  if (!response.ok) {
    const message = Array.isArray(body.message) ? body.message.join(', ') : body.message;
    throw new Error(response.status === 403
      ? (message || 'Accès refusé : produit rattaché à une autre organisation')
      : message || `Erreur serveur (${response.status})`);
  }
  return body.data ?? body;
}

export const produitsApi = {
  async rechercher(
    query: string,
    mode?: 'numero_serie',
    disponibleUniquement = false,
  ): Promise<Produit[]> {
    const modeParam = mode ? `&mode=${mode}` : '';
    const disponiblesParam = disponibleUniquement
      ? '&disponibleUniquement=true'
      : '';
    const produits = await demander<Produit[]>(
      `${API_BASE}/api/v1/products/search?q=${encodeURIComponent(query)}${modeParam}${disponiblesParam}`,
    );
    if (!disponibleUniquement) return produits;
    let disponibles = await filtrerElementsTraites(
      'produit',
      produits,
      (produit) => produit.id,
    );
    disponibles = await filtrerElementsTraites(
      'numero_serie',
      disponibles,
      (produit) => produit.numero_serie,
    );
    disponibles = await filtrerElementsTraites(
      'code_qr',
      disponibles,
      (produit) => produit.codeQr?.id,
    );
    return filtrerElementsTraites(
      'code_qr_value',
      disponibles,
      (produit) => produit.codeQr?.code,
    );
  },
  obtenir(id: string): Promise<ProduitDetails> {
    return demander(`${API_BASE}/api/v1/products/${encodeURIComponent(id)}/details`);
  },
  obtenirHistorique(id: string): Promise<ProductHistoryEvent[]> {
    return demander(`${API_BASE}/api/v1/products/${encodeURIComponent(id)}/history`);
  },
};
