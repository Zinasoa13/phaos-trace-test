import { authenticatedFetch } from './api-client';

const API_BASE = import.meta.env.VITE_API_URL ?? 'http://localhost:3000';

export type CanalDistribution = 'gratuit' | 'subventionne';
export type StatutPaiementDistribution = 'non_applicable' | 'en_attente' | 'paye';

export interface DistributionItem {
  id: string;
  canal: CanalDistribution;
  produit_id: string;
  beneficiaire: string;
  nom_beneficiaire: string;
  prenom_beneficiaire: string;
  piece_identite: string;
  nom_projet: string;
  type_projet: string;
  responsable_financement: string;
  responsable_distributeur: string;
  region: string;
  commune: string;
  district: string;
  localite: string;
  prix: number | null;
  statut_paiement: StatutPaiementDistribution;
  latitude: number | null;
  longitude: number | null;
  date_capture_appareil: string;
  date_distribution: string;
  date_creation: string;
  produit?: {
    id: string;
    numero_serie: string;
    modele?: string;
    categorie?: string;
    statut_stock?: string;
    statut_conformite?: string;
    codeQr?: {
      id: string;
      code: string;
      statut: string;
    } | null;
  } | null;
  menage_id?: string | null;
  menage?: {
    id: string;
    nom_chef_menage?: string | null;
    numero_serie?: string | null;
  } | null;
  dolibarr_sync_status?: 'en_attente' | 'synchronisee' | 'non_applicable';
  dolibarr_sync_error?: string | null;
  piecesPreuve?: Array<{
    id: string;
    url_fichier: string;
    type_mime: string;
    date_capture: string;
  }>;
}

export interface ProjetDistributionOption {
  id: string;
  nom: string;
  titre: string;
  regions: string[];
  nom_bailleur: string | null;
  nom_ministere: string | null;
  bailleur: { id: string; name: string } | null;
  ministere: { id: string; name: string } | null;
}

export interface MenageDistributionOption {
  id: string;
  nom_chef_menage: string;
  nom_complet: string;
  cin: string | null;
  telephone: string | null;
  numero_serie: string | null;
  region: string | null;
  district: string | null;
  commune: string | null;
  localite: string | null;
  projet_id: string | null;
  distribution_id: string | null;
  achat_validee: boolean;
  projet: { id: string; titre: string } | null;
  distribution: { id: string; nom_projet: string | null } | null;
}

export interface ProduitDistributionOption {
  id: string;
  numero_serie: string;
  modele: string;
  codeQr: { id: string; code: string } | null;
}

export interface CreationDistributionPayload {
  projet_id: string;
  menage_id: string;
  produit_id?: string;
  numero_serie?: string;
  canal: CanalDistribution;
  prix?: number;
  statut_paiement?: StatutPaiementDistribution;
  latitude: number;
  longitude: number;
  precision_gps?: number;
  date_capture_appareil: string;
  photos: File[];
  facture_paiement?: File | null;
}

function getAuthHeaders(): HeadersInit {
  return {
    'Content-Type': 'application/json',
    'x-channel': 'WEB',
  };
}

async function lireDonnees<T>(res: Response, fallback: string): Promise<T> {
  const json = await res.json().catch(() => ({}));
  if (!res.ok) {
    const message = Array.isArray(json.message)
      ? json.message.join(' | ')
      : json.message;
    throw new Error(message || `${fallback} (${res.status})`);
  }
  return (json.data ?? json) as T;
}

export const distributionsApi = {
  async lister(filtres?: { canal?: CanalDistribution; region?: string }): Promise<DistributionItem[]> {
    const params = new URLSearchParams();
    if (filtres?.canal) params.set('canal', filtres.canal);
    if (filtres?.region) params.set('region', filtres.region);
    const query = params.toString() ? `?${params.toString()}` : '';

    const res = await authenticatedFetch(`${API_BASE}/api/v1/distributions${query}`, {
      headers: getAuthHeaders(),
    });
    return lireDonnees<DistributionItem[]>(res, 'Erreur chargement des distributions');
  },

  async listerProjetsDisponibles(): Promise<ProjetDistributionOption[]> {
    const res = await authenticatedFetch(
      `${API_BASE}/api/v1/distributions/projets-disponibles`,
      { headers: getAuthHeaders() },
    );
    return lireDonnees<ProjetDistributionOption[]>(
      res,
      'Erreur chargement des projets disponibles',
    );
  },

  async listerProduitsDisponibles(): Promise<ProduitDistributionOption[]> {
    const res = await authenticatedFetch(
      `${API_BASE}/api/v1/distributions/produits-disponibles`,
      { headers: getAuthHeaders() },
    );
    return lireDonnees<ProduitDistributionOption[]>(
      res,
      'Erreur chargement des produits disponibles',
    );
  },

  async listerMenagesDisponibles(
    projetId?: string,
  ): Promise<MenageDistributionOption[]> {
    const params = projetId
      ? `?projet_id=${encodeURIComponent(projetId)}`
      : '';
    const res = await authenticatedFetch(
      `${API_BASE}/api/v1/distributions/menages-disponibles${params}`,
      { headers: getAuthHeaders() },
    );
    return lireDonnees<MenageDistributionOption[]>(
      res,
      'Erreur chargement des ménages disponibles',
    );
  },

  async creer(payload: CreationDistributionPayload): Promise<DistributionItem> {
    const formulaire = new FormData();
    for (const [cle, valeur] of Object.entries(payload)) {
      if (cle === 'photos' || cle === 'facture_paiement' || valeur === undefined || valeur === null || valeur === '') {
        continue;
      }
      formulaire.append(cle, String(valeur));
    }
    for (const photo of payload.photos) {
      formulaire.append('photos', photo, photo.name);
    }
    if (payload.canal === 'subventionne' && payload.facture_paiement) {
      formulaire.append('facture_paiement', payload.facture_paiement, payload.facture_paiement.name);
    }

    const res = await authenticatedFetch(`${API_BASE}/api/v1/distributions`, {
      method: 'POST',
      headers: { 'x-channel': 'WEB' },
      body: formulaire,
    });
    return lireDonnees<DistributionItem>(res, 'Erreur enregistrement de la distribution');
  },
};

export default distributionsApi;
