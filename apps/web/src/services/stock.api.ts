import { authenticatedFetch, readApiError } from './api-client';

const API_BASE = import.meta.env.VITE_API_URL ?? 'http://localhost:3000';

export interface StockLotDetail {
  numero_lot: string;
  modele: string;
  type_foyer?: string;
  entreprise_id: string | null;
  entreprise_nom: string | null;
  entrepot_id?: string | null;
  entrepot_nom?: string | null;
  nombre_produits: number;
  total_unites: number;
  stock_dolibarr: number;
  source_stock: 'dolibarr' | 'local';
}

export interface StockRegroupement {
  cle: string;
  modele: string;
  type_foyer: string;
  nombre_lots: number;
  nombre_produits: number;
  total_unites: number;
  stock_total: number;
  lots: Array<{
    numero_lot: string;
    entrepot_id: string | null;
    entrepot_nom: string | null;
    entreprise_id: string | null;
    entreprise_nom: string | null;
    nombre_produits: number;
    total_unites: number;
    stock_dolibarr: number;
  }>;
}

export interface StockEntrepotDetail {
  entrepot_id: string | null;
  entrepot_nom: string | null;
  nombre_lots: number;
  nombre_produits: number;
  total_unites: number;
  stock_total: number;
  lots: StockLotDetail[];
}

export interface StockEntrepriseSummary {
  total_stock: number;
  total_produits: number;
  source: 'dolibarr' | 'mixte' | 'local';
  erreurs_dolibarr: string[];
  lots: StockLotDetail[];
  regroupements: StockRegroupement[];
  entrepots: StockEntrepotDetail[];
}

export async function fetchStockEntreprise(organizationId?: string): Promise<StockEntrepriseSummary> {
  const qs = organizationId ? `?organizationId=${encodeURIComponent(organizationId)}` : '';
  const res = await authenticatedFetch(`${API_BASE}/api/v1/stock${qs}`, {
    headers: { 'Content-Type': 'application/json', 'x-channel': 'WEB' },
  });
  if (!res.ok) throw await readApiError(res);
  const body = (await res.json()) as { data: StockEntrepriseSummary };
  return body.data;
}
