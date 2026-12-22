import { authenticatedFetch, readApiError } from './api-client';

const API_BASE = import.meta.env.VITE_API_URL ?? 'http://localhost:3000';
const ENTETES = { 'x-channel': 'WEB' };

export type TypeMouvementPhoto =
  | 'DISTRIBUTION_GRATUITE'
  | 'DISTRIBUTION_SUBVENTIONNEE'
  | 'VENTE_REVENDEUR'
  | 'VENTE_MENAGE_AGENT'
  | 'VENTE_MENAGE_REVENDEUR'
  | 'RETOUR'
  | 'REBUT';

export type TypeBeneficiairePhoto = 'MENAGE' | 'ACHETEUR' | 'REVENDEUR';

export const LIBELLES_TYPE_MOUVEMENT: Record<TypeMouvementPhoto, string> = {
  DISTRIBUTION_GRATUITE: 'Distribution gratuite',
  DISTRIBUTION_SUBVENTIONNEE: 'Distribution subventionnée',
  VENTE_REVENDEUR: 'Vente à revendeur',
  VENTE_MENAGE_AGENT: 'Vente directe à un ménage (agent)',
  VENTE_MENAGE_REVENDEUR: 'Vente finale par revendeur',
  RETOUR: 'Retour (SAV)',
  REBUT: 'Rebut (SAV)',
};

export const LIBELLES_BENEFICIAIRE: Record<TypeBeneficiairePhoto, string> = {
  MENAGE: 'Ménage',
  ACHETEUR: 'Acheteur',
  REVENDEUR: 'Revendeur',
};

export interface PhotoMouvement {
  id: string;
  type_mime: string;
  date_capture: string;
  /** PHOTO : photo terrain ; FACTURE : facture de paiement du mouvement. */
  nature: 'PHOTO' | 'FACTURE';
  type_mouvement: TypeMouvementPhoto;
  mouvement_id: string;
  date_mouvement: string | null;
  region: string | null;
  beneficiaire_type: TypeBeneficiairePhoto | null;
  beneficiaire_nom: string | null;
  numero_serie: string | null;
  entreprise_id: string | null;
  entreprise_nom: string | null;
  projet_id: string | null;
  projet_nom: string | null;
  ministere_id: string | null;
  ministere_nom: string | null;
  rang: number;
  nombre_photos_mouvement: number;
  nom_fichier: string;
}

export interface FiltresPhotos {
  mois?: string;
  region?: string;
  type_mouvement?: string;
  nature?: string;
  beneficiaire_type?: string;
  beneficiaire?: string;
  entreprise_id?: string;
  ministere_id?: string;
  page?: number;
  limite?: number;
}

export interface OptionsFiltresPhotos {
  regions: string[];
  mois: string[];
  entreprises: Array<{ id: string; nom: string }>;
  ministeres: Array<{ id: string; nom: string }>;
}

export interface PagePhotos {
  items: PhotoMouvement[];
  total: number;
  page: number;
  limite: number;
}

export async function listerPhotosMouvements(filtres: FiltresPhotos): Promise<PagePhotos> {
  const params = new URLSearchParams();
  for (const [cle, valeur] of Object.entries(filtres)) {
    if (valeur !== undefined && valeur !== null && valeur !== '') params.set(cle, String(valeur));
  }
  const res = await authenticatedFetch(`${API_BASE}/api/v1/mouvements-photos?${params.toString()}`, {
    headers: ENTETES,
  });
  if (!res.ok) throw await readApiError(res);
  const body = (await res.json()) as { data: PagePhotos };
  return body.data;
}

export async function obtenirOptionsFiltresPhotos(): Promise<OptionsFiltresPhotos> {
  const res = await authenticatedFetch(`${API_BASE}/api/v1/mouvements-photos/filtres`, {
    headers: ENTETES,
  });
  if (!res.ok) throw await readApiError(res);
  const body = (await res.json()) as { data: OptionsFiltresPhotos };
  return body.data;
}

/** Fichier de la photo (requête authentifiée), à afficher via un object URL. */
export async function obtenirFichierPhoto(id: string): Promise<Blob> {
  const res = await authenticatedFetch(
    `${API_BASE}/api/v1/mouvements-photos/${encodeURIComponent(id)}/fichier`,
    { headers: ENTETES },
  );
  if (!res.ok) throw await readApiError(res);
  return res.blob();
}

/** Télécharge la photo sous son nom normalisé ([PHAOS][…]TYPE_REGION_JJMMAAAA). */
export async function telechargerPhoto(photo: PhotoMouvement): Promise<void> {
  const blob = await obtenirFichierPhoto(photo.id);
  const url = URL.createObjectURL(blob);
  const lien = document.createElement('a');
  lien.href = url;
  lien.download = photo.nom_fichier;
  document.body.appendChild(lien);
  lien.click();
  lien.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1_000);
}

export async function supprimerPhoto(id: string): Promise<void> {
  const res = await authenticatedFetch(
    `${API_BASE}/api/v1/mouvements-photos/${encodeURIComponent(id)}`,
    { method: 'DELETE', headers: ENTETES },
  );
  if (!res.ok) throw await readApiError(res);
}
