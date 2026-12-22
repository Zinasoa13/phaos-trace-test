import { authenticatedFetch, readApiError } from './api-client';
/**
 * Service API pour les opérations sur les QR codes et l'activation en masse (Tâches 4.1, 4.3, 4.4 & 4.5).
 */
import type { AlerteAnomalie, RegenerationQrResult } from './alertes.api';

const API_BASE = import.meta.env.VITE_API_URL ?? 'http://localhost:3000';

export type StatutQrItem = 'non-attribue' | 'active' | 'bloque' | 'distribue';

export interface QrActivationItem {
  id: string;
  code: string;
  statut: StatutQrItem;
  url_image?: string;
  date_generation?: string;
  date_activation?: string;
  lot_id?: string;
  reference_lot?: string;
  produit_id: string;
  numero_serie: string;
  modele?: string;
  statut_stock?: string;
  statut_conformite?: string;
  motif_blocage?: string;
}

export interface VerificationDoublonResult {
  valides: string[];
  anomalies: Array<{
    id: string;
    code?: string;
    numero_serie?: string;
    produit_id?: string;
    raison: string;
  }>;
}

export interface BilanActivationMasse {
  /** Nombre réel d'éléments activés côté base (`nombre_actives`). */
  nombre_actives: number;
  /** Alias rétro-compatible. */
  nombreActives?: number;
  idsActives?: string[];
  ids_actives?: string[];
  produitsEnStock?: number;
  alertesRouges?: AlerteAnomalie[];
}

function getAuthHeaders(): HeadersInit {
  return {
    'Content-Type': 'application/json',
    'x-channel': 'WEB',
  };
}

export const qrcodesApi = {
  async activerQrPhysique(payload: {
    qrCode?: string;
    produitId?: string;
    numeroSerie: string;
    photo: File;
  }): Promise<{
    qr_id: string;
    code: string;
    produit_id: string;
    numero_serie: string;
    statut_qr: string;
    statut_produit: string;
    date_activation: string;
    preuve_photo: string;
  }> {
    const formData = new FormData();
    if (payload.qrCode) formData.append('qr_code', payload.qrCode);
    if (payload.produitId) formData.append('produit_id', payload.produitId);
    formData.append('numero_serie', payload.numeroSerie);
    formData.append('photo', payload.photo);

    const res = await authenticatedFetch(
      `${API_BASE}/api/v1/qr-codes/activate`,
      { method: 'POST', body: formData },
    );
    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
      const message = Array.isArray(json.message)
        ? json.message.join(', ')
        : json.message;
      throw new Error(message || `Erreur activation QR : ${res.statusText}`);
    }
    return json.data ?? json;
  },
  /**
   * Génère les payloads signés nécessaires à l'aperçu, sans persistance.
   */
  async previsualiserBatch(numeroSeries: string[], referenceLot: string): Promise<{
    reference_lot: string;
    qrcodes: Array<{ numero_serie: string; code: string; payload: string }>;
  }> {
    const res = await authenticatedFetch(`${API_BASE}/api/v1/qrcodes/preview-batch`, {
      method: 'POST',
      headers: getAuthHeaders(),
      body: JSON.stringify({ qrcodes: numeroSeries, reference_lot: referenceLot }),
    });

    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
      const message = Array.isArray(json.message) ? json.message.join(', ') : json.message;
      throw new Error(message || `Erreur d’aperçu QR : ${res.statusText}`);
    }
    return json.data ?? json;
  },

  /**
   * Génère, stocke et persiste en lot les QR codes pour une liste de numéros de série.
   */
  async genererBatch(numeroSeries: string[]): Promise<{
    nombre_saisies: number;
    nombres_generes: number;
    nombres_inconnus: string[];
    qrcodes: Array<{ id: string; code: string; url_image?: string; statut: string; produit_id: string }>;
  }> {
    const res = await authenticatedFetch(`${API_BASE}/api/v1/qrcodes/generate-batch`, {
      method: 'POST',
      headers: getAuthHeaders(),
      body: JSON.stringify({ qrcodes: numeroSeries }),
    });

    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
      const message = Array.isArray(json.message) ? json.message.join(', ') : json.message;
      throw new Error(message || `Erreur génération QR codes: ${res.statusText}`);
    }
    return json.data ?? json;
  },

  /**
   * Liste les QR codes / produits éligibles ou en cours d'activation (avec filtre optionnel par lot).
   */
  async listerPourActivation(lotId?: string): Promise<QrActivationItem[]> {
    const query = lotId ? `?lotId=${encodeURIComponent(lotId)}` : '';
    const res = await authenticatedFetch(`${API_BASE}/api/v1/qrcodes${query}`, {
      headers: getAuthHeaders(),
    });

    if (!res.ok) {
      throw new Error(`Erreur chargement QR codes: ${res.statusText}`);
    }

    const json = await res.json();
    return json.data ?? json ?? [];
  },

  async listerPourEntreprise(): Promise<QrActivationItem[]> {
    const res = await authenticatedFetch(`${API_BASE}/api/v1/qrcodes/entreprise`, {
      headers: getAuthHeaders(),
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
      const message = Array.isArray(json.message) ? json.message.join(', ') : json.message;
      throw new Error(message || `Erreur chargement des QR codes: ${res.statusText}`);
    }

    const records = (json.data ?? json) as Array<{
      id: string;
      code: string;
      statut: StatutQrItem;
      url_image?: string;
      date_generation?: string;
      date_activation?: string;
      produit_id?: string;
      produit?: {
        id: string;
        numero_serie: string;
        modele?: string;
        reference_lot?: string;
        statut_stock?: string;
        statut_conformite?: string;
      } | null;
    }>;
    return records.map((qr) => ({
      id: qr.id,
      code: qr.code,
      statut: qr.statut,
      url_image: qr.url_image,
      date_generation: qr.date_generation,
      date_activation: qr.date_activation,
      produit_id: qr.produit?.id ?? qr.produit_id ?? '',
      numero_serie: qr.produit?.numero_serie ?? '',
      modele: qr.produit?.modele,
      reference_lot: qr.produit?.reference_lot,
      statut_stock: qr.produit?.statut_stock,
      statut_conformite: qr.produit?.statut_conformite,
    }));
  },

  async obtenirImage(code: string): Promise<Blob> {
    const res = await authenticatedFetch(
      `${API_BASE}/api/v1/qrcodes/images/${encodeURIComponent(code)}`,
      { headers: { 'x-channel': 'WEB' } },
    );
    return res.blob();
  },

  /**
   * Vérifie l'intégrité et l'unicité avant activation en masse (Tâche 4.1).
   */
  async verifierDoublons(ids: string[]): Promise<VerificationDoublonResult> {
    const res = await authenticatedFetch(`${API_BASE}/api/v1/qrcodes/verify-duplicates`, {
      method: 'POST',
      headers: getAuthHeaders(),
      body: JSON.stringify({ ids }),
    });

    if (!res.ok) {
      throw new Error(`Erreur vérification doublons: ${res.statusText}`);
    }

    const json = await res.json();
    return json.data ?? json;
  },

  /**
   * Active en masse une liste d'identifiants de QR codes sous transaction ACID (Tâche 4.4).
   */
  async activerEnMasse(ids: string[]): Promise<BilanActivationMasse> {
    const res = await authenticatedFetch(`${API_BASE}/api/v1/qrcodes/activate-batch`, {
      method: 'POST',
      headers: getAuthHeaders(),
      body: JSON.stringify({ ids }),
    });

    if (!res.ok) {
      const errorBody = await res.json().catch(() => null);
      throw new Error(
        errorBody?.message || `Erreur activation en masse: ${res.statusText}`,
      );
    }

    const json = await res.json();
    return json.data ?? json;
  },

  /**
   * Régénère un QR code unitaire pour un produit ou QR ciblé (Tâche 4.3).
   */
  async regenerer(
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

  /**
   * Télécharge la planche d'étiquettes PDF A4 d'un lot (Tâche 3.4).
   */
  async exporterPdfLot(lotId: string): Promise<Blob> {
    const res = await authenticatedFetch(
      `${API_BASE}/api/v1/qrcodes/export-pdf?lotId=${encodeURIComponent(lotId)}`,
      {
        headers: {
          'x-channel': 'WEB',
        },
      },
    );

    if (!res.ok) {
      throw new Error(`Erreur export PDF: ${res.statusText}`);
    }

    return res.blob();
  },

  /**
   * Exporte en PDF une tranche de QR codes (ceux affichés sur la page QR Code).
   */
  async exporterPdfSelection(ids: string[], tranche?: string): Promise<Blob> {
    const params = new URLSearchParams({ ids: ids.join(',') });
    if (tranche) params.set('tranche', tranche);
    const res = await authenticatedFetch(
      `${API_BASE}/api/v1/qrcodes/export-pdf-selection?${params.toString()}`,
      { headers: { 'x-channel': 'WEB' } },
    );
    if (!res.ok) throw await readApiError(res);
    return res.blob();
  },
};
