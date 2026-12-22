import { authenticatedFetch, readApiError } from './api-client';

const API_BASE = import.meta.env.VITE_API_URL ?? 'http://localhost:3000';

export interface RegionMadagascar {
  nom: string;
  chefLieu: string;
}

export interface InstitutionOption {
  id: string;
  name: string;
  type: 'MINISTERE';
  code: string;
  dolibarrTiersId: string | null;
}

export type StatutDelaiProjet = 'A_TEMPS' | 'APPROCHE_ECHEANCE' | 'EN_RETARD';

export interface CompteAReboursProjet {
  statut_delai: StatutDelaiProjet;
  couleur: 'vert' | 'orange' | 'rouge';
  libelle: string;
  jours_restants: number | null;
  heures_restantes: number | null;
  jours_retard: number | null;
  hors_fenetre: boolean;
}

export interface RegionQuotaPayload {
  region: string;
  quota_foyers: number;
}

export interface ProjetRegion {
  id: string;
  projet_id: string;
  region: string;
  quota_foyers: number;
  foyers_distribues: number;
  quota_atteint: boolean;
  taux_realisation?: number;
}

export interface Projet {
  id: string;
  titre: string;
  description: string | null;
  regions: string[];
  regionsQuotas?: ProjetRegion[];
  quota_total_foyers?: number;
  total_foyers_distribues?: number;
  ministere_id: string | null;
  nom_ministere: string | null;
  bailleur_id: string | null;
  nom_bailleur: string | null;
  distribution_id: string | null;
  date_distribution_prevue: string | null;
  date_debut_distribution?: string | null;
  date_fin_distribution?: string | null;
  statut_delai?: StatutDelaiProjet;
  hors_fenetre_distribution?: boolean;
  compte_a_rebours?: CompteAReboursProjet;
  date_creation: string;
  date_mise_a_jour: string;
  distribution?: {
    id: string;
    nom_projet?: string;
    beneficiaire?: string;
    region?: string;
  } | null;
  ministere?: { id: string; name: string } | null;
  bailleur?: { id: string; name: string } | null;
}

export interface ProjetPayload {
  titre: string;
  description?: string;
  regions: string[];
  regions_quotas?: RegionQuotaPayload[];
  bailleurMinistereId?: string;
  ministere_id?: string;
  nom_ministere?: string;
  bailleur_id?: string;
  nom_bailleur?: string;
  distribution_id?: string;
  date_distribution_prevue?: string;
  date_debut_distribution?: string;
  date_fin_distribution?: string;
}

export interface AlerteDistributionItem {
  type: 'RETARD_PROJET_DISTRIBUTION'
    | 'APPROCHE_ECHEANCE_PROJET_DISTRIBUTION'
    | 'ECART_QUOTA_DISTRIBUTION';
  projet_id: string;
  projet: string;
  region: string;
  quota_cible: number;
  foyers_distribues: number;
  ecart_quota: number;
  niveau_gravite: 'CRITIQUE' | 'ELEVEE' | 'MOYENNE';
  gravite: 'grave' | 'moyenne' | 'faible';
  couleur: 'rouge' | 'orange' | 'jaune';
  score_risque: number;
  score_risque_minimum: number;
  jours_retard?: number | null;
  jours_restants?: number | null;
}

export interface AlertesDistribution {
  alertes: AlerteDistributionItem[];
  kpis: {
    retard: number;
    approche_echeance: number;
    ecart_quota: number;
  };
}

function getAuthHeaders(): HeadersInit {
  return {
    'Content-Type': 'application/json',
    'x-channel': 'WEB',
  };
}

async function lireData<T>(res: Response): Promise<T> {
  if (!res.ok) {
    throw await readApiError(res);
  }
  const body = (await res.json().catch(() => ({}))) as { data?: T };
  return body.data as T;
}

export async function listerProjets(): Promise<Projet[]> {
  const res = await authenticatedFetch(`${API_BASE}/api/v1/projets`, {
    headers: getAuthHeaders(),
  });
  return (await lireData<Projet[]>(res)) ?? [];
}

export async function listerAlertesDistribution(): Promise<AlertesDistribution> {
  const res = await authenticatedFetch(
    `${API_BASE}/api/v1/projets/alertes-distribution`,
    { headers: getAuthHeaders() },
  );
  return lireData<AlertesDistribution>(res);
}

export async function listerRegions(): Promise<RegionMadagascar[]> {
  const res = await authenticatedFetch(`${API_BASE}/api/v1/projets/regions`, {
    headers: getAuthHeaders(),
  });
  return (await lireData<RegionMadagascar[]>(res)) ?? [];
}

export async function listerInstitutions(): Promise<InstitutionOption[]> {
  const res = await authenticatedFetch(`${API_BASE}/api/v1/projets/institutions`, {
    headers: getAuthHeaders(),
  });
  return (await lireData<InstitutionOption[]>(res)) ?? [];
}

export async function creerProjet(payload: ProjetPayload): Promise<Projet> {
  const res = await authenticatedFetch(`${API_BASE}/api/v1/projets`, {
    method: 'POST',
    headers: getAuthHeaders(),
    body: JSON.stringify(payload),
  });
  return lireData<Projet>(res);
}

export async function modifierProjet(
  id: string,
  payload: Partial<ProjetPayload>,
): Promise<Projet> {
  const res = await authenticatedFetch(`${API_BASE}/api/v1/projets/${id}`, {
    method: 'PUT',
    headers: getAuthHeaders(),
    body: JSON.stringify(payload),
  });
  return lireData<Projet>(res);
}

export async function supprimerProjet(id: string): Promise<void> {
  const res = await authenticatedFetch(`${API_BASE}/api/v1/projets/${id}`, {
    method: 'DELETE',
    headers: getAuthHeaders(),
  });
  if (!res.ok) {
    throw await readApiError(res);
  }
}
