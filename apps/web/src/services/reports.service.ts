import { authenticatedFetch, readApiError } from './api-client';

const API_BASE = import.meta.env.VITE_API_URL ?? 'http://localhost:3000';

export type TypeRapport = 'ENTREPRISE' | 'MINISTERE';
export type ExportRapportFormat = 'csv' | 'xlsx' | 'pdf';

export interface UnifiedReportFilters {
  type_rapport: TypeRapport;
  region?: string;
  date_debut?: string;
  date_fin?: string;
  projet_id?: string;
  entreprise_id?: string;
  ministere_id?: string;
}

export interface UnifiedReportPoint {
  date: string;
  [key: string]: string | number;
}

export interface UnifiedReportRegion {
  region: string;
  [key: string]: string | number;
}

export interface UnifiedReportMapPoint {
  id: string;
  latitude: number;
  longitude: number;
  region: string | null;
  nom?: string;
  type?: string;
  canal?: string;
}

export interface UnifiedReportData {
  type_rapport: TypeRapport;
  filtres: UnifiedReportFilters;
  kpis: Record<string, number>;
  linecharts: Record<string, UnifiedReportPoint[]>;
  regions: UnifiedReportRegion[];
  cartographie: {
    operations: UnifiedReportMapPoint[];
    menages_valides: UnifiedReportMapPoint[];
    revendeurs: UnifiedReportMapPoint[];
  };
}

function construireQuery(filtres: UnifiedReportFilters, format?: ExportRapportFormat): string {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(filtres)) {
    if (value?.trim()) params.set(key, value.trim());
  }
  if (format) params.set('format', format);
  return params.toString();
}

export async function obtenirRapportUnifie(
  filtres: UnifiedReportFilters,
): Promise<UnifiedReportData> {
  const response = await authenticatedFetch(
    `${API_BASE}/api/v1/reports/unified?${construireQuery(filtres)}`,
    { headers: { 'Content-Type': 'application/json' } },
  );
  if (!response.ok) throw await readApiError(response);
  const body = await response.json() as { data?: UnifiedReportData };
  if (!body.data) throw new Error('La réponse du rapport unifié est invalide.');
  return body.data;
}

export async function telechargerRapportUnifie(
  filtres: UnifiedReportFilters,
  format: ExportRapportFormat,
): Promise<void> {
  const response = await authenticatedFetch(
    `${API_BASE}/api/v1/reports/unified/export?${construireQuery(filtres, format)}`,
  );
  if (!response.ok) throw await readApiError(response);
  const url = URL.createObjectURL(await response.blob());
  const lien = document.createElement('a');
  lien.href = url;
  lien.download = `rapport-${filtres.type_rapport.toLowerCase()}.${format}`;
  document.body.appendChild(lien);
  lien.click();
  lien.remove();
  URL.revokeObjectURL(url);
}

/**
 * Points de vente (entrepôts / sites) de l'organisation connectée.
 * Utilisés par la cartographie du dashboard Responsable Entreprise.
 */
export async function listerPointsDeVente(): Promise<UnifiedReportMapPoint[]> {
  const response = await authenticatedFetch(`${API_BASE}/api/v1/entrepots`, {
    headers: { 'Content-Type': 'application/json', 'x-channel': 'WEB' },
  });
  if (!response.ok) throw await readApiError(response);

  const body = (await response.json()) as
    | Array<Record<string, unknown>>
    | { data?: Array<Record<string, unknown>> };
  const entrepots = Array.isArray(body) ? body : (body.data ?? []);

  return entrepots
    .filter((entrepot) => {
      const latitude = Number(entrepot.latitude);
      const longitude = Number(entrepot.longitude);
      return (
        entrepot.latitude !== null &&
        entrepot.longitude !== null &&
        Number.isFinite(latitude) &&
        Number.isFinite(longitude)
      );
    })
    .map((entrepot) => ({
      id: String(entrepot.id),
      nom: String(entrepot.nom ?? entrepot.libelle_lieu ?? 'Point de vente'),
      latitude: Number(entrepot.latitude),
      longitude: Number(entrepot.longitude),
      region:
        typeof entrepot.region === 'string' && entrepot.region.trim()
          ? entrepot.region
          : null,
    }));
}
