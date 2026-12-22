import { authenticatedFetch, readApiError } from './api-client';

const API_BASE = import.meta.env.VITE_API_URL ?? 'http://localhost:3000';

export type TypeMouvementVerification =
  | 'VENTE'
  | 'DISTRIBUTION'
  | 'RETOUR'
  | 'REBUT';

export type StatutMetierMouvement =
  | 'vendu'
  | 'distribue'
  | 'retourne'
  | 'rebut';

export type StatutVerification = StatutMetierMouvement | 'anomalie';

export interface AnomalieMouvement {
  id: string;
  type_anomalie: string;
  type_libelle: string;
  description: string;
  gravite: string;
  niveau_gravite: string;
  couleur: string;
  statut: string;
  active: boolean;
  bloquante: boolean;
  date_detection: string;
  date_resolution?: string | null;
  metadata?: Record<string, unknown> | null;
}

export interface ProduitMouvement {
  id: string | null;
  numero_serie: string | null;
  modele: string | null;
  categorie: string | null;
  code_qr: string | null;
  code_qr_id: string | null;
  statut_qr: string | null;
  lot: string | null;
  entrepot: string | null;
}

export interface ActeurMouvement {
  id: string | null;
  nom: string;
  role?: string | null;
}

export interface MouvementVerification {
  id: string;
  source_id: string;
  type: TypeMouvementVerification;
  type_libelle: string;
  canal: string | null;
  canal_libelle: string | null;
  date: string;
  region: string | null;
  adresse: string | null;
  agent: ActeurMouvement | null;
  revendeur: ActeurMouvement | null;
  menage: ActeurMouvement | null;
  entrepot: ActeurMouvement | null;
  motif: string | null;
  facture_paiement_url: string | null;
  preuve_disponible: boolean;
  qr_inconnu?: boolean;
  qr_doublon?: boolean;
  facture_manquante?: boolean;
  produit: ProduitMouvement;
  statut_metier: StatutMetierMouvement;
  statut: StatutVerification;
  statut_libelle: string;
  bloque: boolean;
  anomalies: AnomalieMouvement[];
}

export interface FiltresMouvements {
  type?: TypeMouvementVerification | '';
  canal?: string;
  region?: string;
  produit_id?: string;
  code_qr?: string;
  statut?: StatutVerification | '';
  anomalies?: boolean;
  search?: string;
  page?: number;
  limit?: number;
}

export interface CompteursMouvements {
  total: number;
  ventes: number;
  distributions: number;
  retours: number;
  rebuts: number;
  anomalies: number;
  bloques: number;
}

export interface ReponseMouvements {
  items: MouvementVerification[];
  total: number;
  page: number;
  limit: number;
  compteurs: CompteursMouvements;
}

function construireQuery(filtres: FiltresMouvements): string {
  const params = new URLSearchParams();
  for (const [cle, valeur] of Object.entries(filtres)) {
    if (valeur === undefined || valeur === null || valeur === '') continue;
    if (typeof valeur === 'boolean') {
      if (valeur) params.set(cle, 'true');
      continue;
    }
    if (typeof valeur === 'number') {
      params.set(cle, String(valeur));
      continue;
    }
    if (typeof valeur === 'string' && valeur.trim()) {
      params.set(cle, valeur.trim());
    }
  }
  const query = params.toString();
  return query ? `?${query}` : '';
}

/** Liste les mouvements produits avec leur statut de vérification et anomalies. */
export async function listerMouvementsVerifies(
  filtres: FiltresMouvements = {},
): Promise<ReponseMouvements> {
  const res = await authenticatedFetch(
    `${API_BASE}/api/v1/verification/mouvements${construireQuery(filtres)}`,
    { method: 'GET' },
  );
  if (!res.ok) throw await readApiError(res);

  const body = (await res.json()) as
    | ReponseMouvements
    | { success?: boolean; data?: ReponseMouvements };

  if (body && typeof body === 'object' && 'data' in body && body.data) {
    return body.data;
  }
  return body as ReponseMouvements;
}

/** Fiche détaillée d'un mouvement et de son produit associé. */
export async function obtenirMouvementVerifie(
  id: string,
): Promise<MouvementVerification> {
  const res = await authenticatedFetch(
    `${API_BASE}/api/v1/verification/mouvements/${encodeURIComponent(id)}`,
    { method: 'GET' },
  );
  if (!res.ok) throw await readApiError(res);

  const body = (await res.json()) as
    | MouvementVerification
    | { success?: boolean; data?: MouvementVerification };

  if (body && typeof body === 'object' && 'data' in body && body.data) {
    return body.data;
  }
  return body as MouvementVerification;
}

export const verificationService = {
  listerMouvements: listerMouvementsVerifies,
  obtenirMouvement: obtenirMouvementVerifie,
};
