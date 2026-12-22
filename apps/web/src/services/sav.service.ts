import { authenticatedFetch, readApiError } from './api-client';

const API_BASE = import.meta.env.VITE_API_URL ?? 'http://localhost:3000';

export interface SuiviUsageItem {
  id: string;
  produit_id: string;
  agent_id: string;
  id_menage: string;
  nom_menage: string;
  /** MENAGE : bénéficiaire (vente agent / distribution) ; ACHETEUR : vente finale par revendeur. */
  type_beneficiaire?: 'MENAGE' | 'ACHETEUR';
  menage_id?: string | null;
  vente_id?: string | null;
  sensibilisation_realisee: boolean;
  categorie_suivi: 'utilisation' | 'incident';
  detail_utilisation?: string | null;
  detail_incident?: string | null;
  satisfaction_etoiles: number;
  latitude: number;
  longitude: number;
  date_suivi: string;
  produit?: {
    id: string;
    numero_serie: string;
    modele?: string;
    statut_stock?: string;
    entrepot_id?: string | null;
  };
  agent?: {
    id: string;
    username?: string;
    firstName?: string;
    lastName?: string;
  };
  garantie?: {
    id: string;
    date_activation: string;
    date_expiration: string;
    statut: 'actif' | 'expiree' | 'desactivee';
    pourcentage_restant: number;
    motif_desactivation?: 'rebut' | 'retour' | null;
  } | null;
}

export interface ArbitrageSavPayload {
  decision: 'retour' | 'rebut';
  motif_decision: string;
  entrepot_id?: string;
}

export interface ArbitrageSavResponse {
  suiviId: string;
  decision: 'retour' | 'rebut';
  motif_decision: string;
  administrateur_id: string;
  date_arbitrage: string;
}

export const savService = {
  async listerSuivisUsage(): Promise<SuiviUsageItem[]> {
    const response = await authenticatedFetch(
      `${API_BASE}/api/v1/sav/suivi-usage`,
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
      data?: SuiviUsageItem[];
    };
    return Array.isArray(payload.data) ? payload.data : [];
  },

  async arbitrerSuiviUsage(
    suiviId: string,
    body: ArbitrageSavPayload,
  ): Promise<ArbitrageSavResponse> {
    const response = await authenticatedFetch(
      `${API_BASE}/api/v1/sav/suivi-usage/${encodeURIComponent(suiviId)}/arbitrer`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-channel': 'WEB',
        },
        body: JSON.stringify(body),
      },
    );
    if (!response.ok) {
      throw await readApiError(response);
    }
    const payload = (await response.json().catch(() => ({}))) as {
      data: ArbitrageSavResponse;
    };
    return payload.data;
  },
};
