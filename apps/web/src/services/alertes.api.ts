import { authenticatedFetch } from './api-client';
/**
 * Service API pour la gestion des alertes et anomalies (Tâches 4.2 & 4.3).
 */

const API_BASE = import.meta.env.VITE_API_URL ?? 'http://localhost:3000';

export type GraviteAlerte = 'faible' | 'moyenne' | 'grave';
export type CouleurAlerte = 'vert' | 'jaune' | 'orange' | 'rouge';
export type StatutAlerte = 'ouverte' | 'en_cours' | 'resolue' | 'TRAITEE';
export type NiveauGravite = 'CRITIQUE' | 'ELEVEE' | 'MOYENNE';

export interface AlerteAnomalie {
  id: string;
  type_anomalie: string;
  gravite: GraviteAlerte;
  niveau_gravite?: NiveauGravite;
  couleur: CouleurAlerte;
  statut: StatutAlerte;
  description: string;
  date_detection: string;
  date_resolution?: string;
  traitee_le?: string | null;
  score_risque?: number;
  code_qr_id?: string;
  numero_serie?: string;
  produit_id?: string;
  metadata?: Record<string, unknown>;
}

export interface RegenerationQrResult {
  ancienCodeQr: unknown;
  nouveauCodeQr: unknown;
  produit?: {
    id?: string;
    numero_serie?: string;
    [key: string]: unknown;
  };
  alerte?: AlerteAnomalie;
}

function getAuthHeaders(): HeadersInit {
  return {
    'Content-Type': 'application/json',
    'x-channel': 'WEB',
  };
}

export const alertesApi = {
  /**
   * Récupère la liste des alertes (avec filtres optionnels par statut ou couleur).
   */
  async obtenirAlertes(filtres?: {
    statut?: StatutAlerte;
    couleur?: CouleurAlerte;
  }): Promise<AlerteAnomalie[]> {
    const params = new URLSearchParams();
    if (filtres?.statut) params.append('statut', filtres.statut);
    if (filtres?.couleur) params.append('couleur', filtres.couleur);

    const query = params.toString() ? `?${params.toString()}` : '';
    const res = await authenticatedFetch(`${API_BASE}/api/v1/alertes${query}`, {
      headers: getAuthHeaders(),
    });

    if (!res.ok) {
      throw new Error(`Erreur récupération alertes: ${res.statusText}`);
    }

    const json = await res.json();
    return json.data ?? [];
  },

  /**
   * Récupère une alerte par son identifiant.
   */
  async obtenirAlerteParId(id: string): Promise<AlerteAnomalie> {
    const res = await authenticatedFetch(`${API_BASE}/api/v1/alertes/${id}`, {
      headers: getAuthHeaders(),
    });

    if (!res.ok) {
      throw new Error(`Erreur récupération alerte: ${res.statusText}`);
    }

    const json = await res.json();
    return json.data;
  },

  /**
   * Modifie le statut d'une alerte ('en_cours', 'resolue').
   */
  async changerStatut(
    id: string,
    statut: StatutAlerte,
  ): Promise<AlerteAnomalie> {
    const res = await authenticatedFetch(`${API_BASE}/api/v1/alertes/${id}/statut`, {
      method: 'PATCH',
      headers: getAuthHeaders(),
      body: JSON.stringify({ statut }),
    });

    if (!res.ok) {
      throw new Error(`Erreur modification statut alerte: ${res.statusText}`);
    }

    const json = await res.json();
    return json.data;
  },

  /**
   * Déclenche le blocage d'un code QR et l'émission d'une alerte rouge.
   */
  async bloquerQrCode(
    qrId: string,
    motif: string,
  ): Promise<{ codeQr: unknown; alerte: AlerteAnomalie }> {
    const res = await authenticatedFetch(
      `${API_BASE}/api/v1/qrcodes/${encodeURIComponent(qrId)}/bloquer`,
      {
        method: 'POST',
        headers: getAuthHeaders(),
        body: JSON.stringify({ motif }),
      },
    );

    if (!res.ok) {
      throw new Error(`Erreur blocage QR code: ${res.statusText}`);
    }

    const json = await res.json();
    return json.data;
  },

  /**
   * Régénère un nouveau QR code unitaire pour un produit/QR ciblé (Tâche 4.3).
   */
  async regenererQrCode(
    qrId: string,
    produitId?: string,
  ): Promise<RegenerationQrResult> {
    const res = await authenticatedFetch(
      `${API_BASE}/api/v1/qrcodes/${encodeURIComponent(qrId)}/regenerate`,
      {
        method: 'POST',
        headers: getAuthHeaders(),
        body: JSON.stringify(produitId ? { produitId } : {}),
      },
    );

    if (!res.ok) {
      throw new Error(`Erreur régénération QR code: ${res.statusText}`);
    }

    const json = await res.json();
    return json.data ?? json;
  },
};
