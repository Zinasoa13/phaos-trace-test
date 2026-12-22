import { authenticatedFetch, readApiError } from './api-client';

const API_BASE = import.meta.env.VITE_API_URL ?? 'http://localhost:3000';

export type TypeVente =
  | 'VENTE_REVENDEUR'
  | 'VENTE_MENAGE_AGENT'
  | 'VENTE_MENAGE_REVENDEUR';

export interface VenteProduitItem {
  id: string;
  produit_id: string;
  numero_serie?: string | null;
  quantite: number;
  prix_unitaire?: string | null;
  produit?: {
    id: string;
    numero_serie: string;
    modele?: string;
    id_produit_dolibarr?: string | null;
  };
}

export interface VentePiecePreuveItem {
  id: string;
  url_fichier: string;
  type_mime: string;
  date_capture: string;
}

export interface VenteUserSummary {
  id: string;
  username: string;
  firstName?: string;
  lastName?: string;
  telephone?: string | null;
  phoneNumber?: string | null;
  isActive?: boolean;
  agentType?: string | null;
}

export interface VenteItem {
  id: string;
  type_vente: TypeVente;
  vendeur_agent_id: string;
  revendeur_cree_id?: string | null;
  menage_id?: string | null;
  qr_code_foyer?: string | null;
  nom_acheteur: string;
  telephone_acheteur: string;
  adresse_village_fokontany: string;
  taille_menage?: number | null;
  prix_unitaire: string;
  montant_total: string;
  moyen_paiement: string;
  statut_paiement: string;
  latitude: number;
  longitude: number;
  region?: string | null;
  date_vente: string;
  produits?: VenteProduitItem[];
  piecesPreuve?: VentePiecePreuveItem[];
  vendeurAgent?: VenteUserSummary;
  revendeurCree?: VenteUserSummary | null;
}

export const ventesApi = {
  async listerVentes(typeVente?: TypeVente | ''): Promise<VenteItem[]> {
    const query = typeVente
      ? `?type_vente=${encodeURIComponent(typeVente)}`
      : '';
    const response = await authenticatedFetch(
      `${API_BASE}/api/v1/ventes${query}`,
      {
        headers: {
          'Content-Type': 'application/json',
          'x-channel': 'WEB',
        },
      },
    );

    if (!response.ok) {
      throw await readApiError(response);
    }

    const payload = (await response.json().catch(() => ({}))) as {
      data?: VenteItem[];
    };
    return Array.isArray(payload.data) ? payload.data : [];
  },
};
