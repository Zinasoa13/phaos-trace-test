import { authenticatedFetch, readApiError } from './api-client';

const API_BASE = import.meta.env.VITE_API_URL ?? 'http://localhost:3000';

export type StatutCouleurObjectif = 'vert' | 'orange' | 'rouge';

export interface ObjectifDistributionRegionItem {
  projet_id: string;
  projet_titre: string;
  nom_bailleur: string | null;
  nom_ministere: string | null;
  region: string;
  quota_foyers: number;
  foyers_distribues: number;
  ecart_restant: number;
  taux_realisation: number;
  quota_atteint: boolean;
  date_debut_distribution: string | null;
  date_fin_distribution: string | null;
  statut_couleur: StatutCouleurObjectif;
  statut_delai: 'A_TEMPS' | 'APPROCHE_ECHEANCE' | 'EN_RETARD';
  libelle_delai: string;
  jours_restants: number | null;
  jours_retard: number | null;
}

export interface ObjectifsDistributionRapport {
  resume: {
    total_lignes: number;
    total_rouge: number;
    total_orange: number;
    total_vert: number;
    total_cible: number;
    total_realise: number;
    total_ecart: number;
  };
  items: ObjectifDistributionRegionItem[];
}

export interface FiltresObjectifsDistribution {
  includeCompleted?: boolean;
  statut?: StatutCouleurObjectif | '';
  region?: string;
}

function construireQuery(filtres: FiltresObjectifsDistribution, format?: 'csv'): string {
  const params = new URLSearchParams();
  if (filtres.includeCompleted) params.set('includeCompleted', 'true');
  if (filtres.statut) params.set('statut', filtres.statut);
  if (filtres.region?.trim()) params.set('region', filtres.region.trim());
  if (format) params.set('format', format);
  const qs = params.toString();
  return qs ? `?${qs}` : '';
}

export async function obtenirRapportObjectifsDistribution(
  filtres: FiltresObjectifsDistribution = {},
): Promise<ObjectifsDistributionRapport> {
  const res = await authenticatedFetch(
    `${API_BASE}/api/v1/reports/superadmin/objectifs-distribution${construireQuery(filtres)}`,
    {
      headers: { 'Content-Type': 'application/json', 'x-channel': 'WEB' },
    },
  );
  if (!res.ok) {
    throw await readApiError(res);
  }
  const body = (await res.json()) as { data?: ObjectifsDistributionRapport };
  return (
    body.data ?? {
      resume: {
        total_lignes: 0,
        total_rouge: 0,
        total_orange: 0,
        total_vert: 0,
        total_cible: 0,
        total_realise: 0,
        total_ecart: 0,
      },
      items: [],
    }
  );
}

export async function telechargerCsvObjectifsDistribution(
  filtres: FiltresObjectifsDistribution = {},
): Promise<void> {
  const res = await authenticatedFetch(
    `${API_BASE}/api/v1/reports/superadmin/objectifs-distribution${construireQuery(filtres, 'csv')}`,
    {
      headers: { 'x-channel': 'WEB' },
    },
  );
  if (!res.ok) {
    throw await readApiError(res);
  }
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'objectifs-distribution-regions.csv';
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}
