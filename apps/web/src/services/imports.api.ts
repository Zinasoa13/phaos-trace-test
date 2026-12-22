import { authenticatedFetch, readApiError } from './api-client';
import type { AspectsTechniquesProduit } from './produits.api';
/**
 * Service API et persistance locale pour la relecture des imports tabulaires (Tâche 2.6).
 */

const API_BASE = import.meta.env.VITE_API_URL ?? 'http://localhost:3000';

export type StatutConformite =
  | 'conforme'
  | 'non_conforme_mineur'
  | 'non_conforme_majeur'
  | 'en_attente';

export interface ImportRow {
  id: string;
  id_produit?: string;
  entreprise?: string;
  numero_serie: string;
  reference_lot?: string;
  categorie?: string;
  modele: string;
  combustible?: string;
  materiau?: string;
  prix_indicatif?: number;
  masse?: number;
  rendement?: number;
  economie_combustible?: number;
  dimensions?: string;
  conformite?: string | null;
  norme_reference?: string;
  chambre_combustion?: string;
  epaisseur_insert?: number;
  epaisseur_coque?: number;
  hauteur_pose_marmite?: number;
  duree_vie?: string;
  unites?: number;
  statut_conformite: StatutConformite;
  score_risque?: number;
  motifs_non_conformite?: string[];
  lot_import_id?: string;
  lot_produit_id?: string;
  code_qr_id?: string;
  id_produit_dolibarr?: string;
  codeQr?: { id: string; code: string; statut: string; url_image?: string };
}

export type UpdateImportRowPayload = Partial<
  Omit<
    ImportRow,
    'id' | 'numero_serie' | 'lot_import_id' | 'statut_conformite' | 'score_risque' | 'motifs_non_conformite'
  >
>;

export interface LocalDraftMeta {
  importId: string;
  savedAt: string;
  rowCount: number;
  rows: ImportRow[];
}

export interface ImportHistoryItem {
  id: string;
  nom_fichier: string;
  empreinte_fichier: string;
  nombre_lignes: number;
  statut: string;
  date_creation: string;
  type_import?: 'produits' | 'menages';
}

export interface ImportParseError {
  numero_ligne: number;
  donnees_brutes: Record<string, unknown>;
  erreurs: string[];
}

/** Élément importé incomplet, nommé (produit, ménage ou client) avec ses champs vides. */
export interface ElementDonneesManquantes {
  reference: string;
  champs: string[];
}

export async function previewImportProductsFile(file: File, codeEntreprise = 'PHAOS') {
  const body = new FormData();
  body.append('file', file);
  body.append('codeEntreprise', codeEntreprise);
  const res = await authenticatedFetch(`${API_BASE}/api/v1/imports/excel/preview`, {
    method: 'POST',
    headers: { 'x-channel': 'WEB' },
    body,
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(Array.isArray(json.message) ? json.message.join(', ') : json.message || `Erreur HTTP ${res.status}`);
  return json.data as {
    nom_fichier: string;
    /** Produits incomplets (une entrée par ligne du fichier / lot). */
    donnees_manquantes?: ElementDonneesManquantes[];
    total_lignes: number;
    lignes_valides: number;
    lignes_invalides: number;
    erreurs: ImportParseError[];
    produits: Array<{
      id?: string;
      lot_import_id?: string;
      numero_serie: string;
      numero_lot: string;
      entreprise?: string;
      categorie?: string;
      modele: string;
      combustible?: string;
      materiau?: string;
      prix_indicatif?: number;
      masse?: number;
      rendement?: number;
      economie_combustible?: number;
      dimensions?: string;
      conformite?: string | null;
      norme_reference?: string;
      chambre_combustion?: string;
      epaisseur_insert?: number;
      epaisseur_coque?: number;
      hauteur_pose_marmite?: number;
      duree_vie?: string;
      quantite?: number;
      unites: number;
      statut_conformite?: string;
      score_risque?: number;
      motifs_non_conformite?: string[];
      aspects_techniques: AspectsTechniquesProduit;
      code_qr?: string | null;
      statut_qr: string;
    }>;
  };
}

export async function fetchImportHistory(): Promise<ImportHistoryItem[]> {
  const res = await authenticatedFetch(`${API_BASE}/api/v1/imports`, { headers: getAuthHeaders() });
  if (!res.ok) throw new Error(`Chargement de l'historique impossible (${res.status})`);
  const json = await res.json();
  return json.data ?? [];
}

function getAuthHeaders(): HeadersInit {
  return {
    'Content-Type': 'application/json',
    'x-channel': 'WEB',
  };
}

/**
 * Calcule en temps réel le statut de conformité et le score de risque côté client.
 * Aligné avec les règles de ControleConformiteService.
 */
export function calculateClientCompliance(row: Partial<ImportRow>): {
  statut_conformite: StatutConformite;
  score_risque: number;
  motifs: string[];
} {
  const motifs: string[] = [];
  let score = 0;
  let hasMajor = false;

  // 1. Modèle, combustible, catégorie
  if (!row.modele || row.modele.trim() === '') {
    motifs.push('Modèle absent');
    score += 50;
    hasMajor = true;
  }
  if (!row.combustible || row.combustible.trim() === '') {
    motifs.push('Combustible absent');
    score += 50;
    hasMajor = true;
  }
  if (!row.categorie || row.categorie.trim() === '') {
    motifs.push('Catégorie absente');
    score += 50;
    hasMajor = true;
  }

  // 2. Rendement thermique
  const r = row.rendement;
  if (r === undefined || r === null || isNaN(r)) {
    motifs.push('Rendement non spécifié');
    score += 50;
    hasMajor = true;
  } else {
    const valR = r <= 1 && r > 0 ? r * 100 : r;
    if (valR < 20 || valR > 85) {
      motifs.push(`Rendement hors limites (${valR.toFixed(1)}%)`);
      score += 50;
      hasMajor = true;
    } else if (valR < 25) {
      motifs.push(`Rendement limite (${valR.toFixed(1)}% < 25%)`);
      score += 25;
    }
  }

  // 3. Économie de combustible
  const e = row.economie_combustible;
  if (e === undefined || e === null || isNaN(e)) {
    motifs.push('Économie non spécifiée');
    score += 20;
  } else {
    const valE = e <= 1 && e > 0 ? e * 100 : e;
    if (valE < 20 || valE > 90) {
      motifs.push(`Économie critique (${valE.toFixed(1)}%)`);
      score += 40;
      hasMajor = true;
    } else if (valE < 30) {
      motifs.push(`Économie sous l'objectif (${valE.toFixed(1)}% < 30%)`);
      score += 15;
    }
  }

  // 4. Masse
  const m = row.masse;
  if (m === undefined || m === null || isNaN(m)) {
    motifs.push('Masse non renseignée');
    score += 10;
  } else if (m < 0.5 || m > 80) {
    motifs.push(`Masse inhabituelle (${m} kg)`);
    score += 15;
  }

  // 5. Dimensions
  if (!row.dimensions || row.dimensions.trim() === '') {
    motifs.push('Dimensions non renseignées');
    score += 10;
  }

  const scoreFinal = Math.min(100, score);
  let statut: StatutConformite;
  if (hasMajor || scoreFinal >= 50) {
    statut = 'non_conforme_majeur';
  } else if (scoreFinal > 0) {
    statut = 'non_conforme_mineur';
  } else {
    statut = 'conforme';
  }

  return {
    statut_conformite: statut,
    score_risque: scoreFinal,
    motifs,
  };
}

/**
 * Récupère les lignes d'un lot d'import depuis le backend.
 */
export async function fetchImportRows(importId: string): Promise<ImportRow[]> {
  // Aucun identifiant d'import : pas d'appel API, liste vide (aucune donnée fictive).
  if (!importId || !importId.trim()) return [];
  try {
    const res = await authenticatedFetch(`${API_BASE}/api/v1/imports/${encodeURIComponent(importId)}/rows`, {
      method: 'GET',
      headers: getAuthHeaders(),
    });

    if (!res.ok) {
      throw new Error(`Erreur HTTP ${res.status}`);
    }

    const json = await res.json();
    return json.data ?? [];
  } catch (err) {
    console.warn(`[ImportsAPI] Impossible de charger l'import distant :`, err);
    // Aucune donnée fictive : liste vide si l'API est indisponible.
    return [];
  }
}

/**
 * Met à jour une ligne d'import via PATCH /api/v1/imports/:id/rows/:rowId.
 * Garantit que le numéro de série n'est jamais transmis ni altéré.
 */
export async function updateImportRowApi(
  importId: string,
  rowId: string,
  data: UpdateImportRowPayload,
): Promise<ImportRow> {
  const res = await authenticatedFetch(
    `${API_BASE}/api/v1/imports/${encodeURIComponent(importId)}/rows/${encodeURIComponent(rowId)}`,
    {
      method: 'PATCH',
      headers: getAuthHeaders(),
      body: JSON.stringify(data),
    },
  );

  if (!res.ok) {
    const errorJson = await res.json().catch(() => null);
    const msg = errorJson?.message || `Erreur serveur HTTP ${res.status}`;
    throw new Error(Array.isArray(msg) ? msg.join(', ') : msg);
  }

  const json = await res.json();
  return json.data;
}

/**
 * Envoie les fiches produits du lot vers Dolibarr (sans QR code).
 */
export async function syncImportToDolibarr(importId: string): Promise<{
  total: number;
  synchronises: number;
  ignores: number;
  succes: { numero_serie: string; id_dolibarr: string }[];
  echecs: { numero_serie: string; erreur: string }[];
}> {
  const res = await authenticatedFetch(
    `${API_BASE}/api/v1/imports/${encodeURIComponent(importId)}/sync-dolibarr`,
    {
      method: 'POST',
      headers: getAuthHeaders(),
    },
  );

  const json = await res.json().catch(() => ({}));
  if (!res.ok) {
    const message = Array.isArray(json.message)
      ? json.message.join(', ')
      : json.message || `Erreur HTTP ${res.status}`;
    throw new Error(message);
  }
  return json.data;
}

// ---------------------------------------------------------------------------
// Persistance locale (localStorage)
// ---------------------------------------------------------------------------

const STORAGE_KEY_PREFIX = 'phaos_import_review_';

/**
 * Enregistre localement l'état actuel du tableau corrigé (sans altérer les numéros de série).
 */
export function saveLocalImportState(importId: string, rows: ImportRow[]): void {
  try {
    const meta: LocalDraftMeta = {
      importId,
      savedAt: new Date().toISOString(),
      rowCount: rows.length,
      rows,
    };
    localStorage.setItem(`${STORAGE_KEY_PREFIX}${importId}`, JSON.stringify(meta));
  } catch (e) {
    console.error('[ImportsAPI] Échec de la sauvegarde locale :', e);
  }
}

/**
 * Charge l'état sauvegardé localement d'un tableau d'import.
 */
export function loadLocalImportState(importId: string): ImportRow[] | null {
  try {
    const raw = localStorage.getItem(`${STORAGE_KEY_PREFIX}${importId}`);
    if (!raw) return null;
    const meta: LocalDraftMeta = JSON.parse(raw);
    return meta.rows ?? null;
  } catch (e) {
    console.error('[ImportsAPI] Échec de lecture du brouillon local :', e);
    return null;
  }
}

/**
 * Récupère les métadonnées de la dernière sauvegarde locale.
 */
export function getLocalDraftMeta(importId: string): { savedAt: string; rowCount: number } | null {
  try {
    const raw = localStorage.getItem(`${STORAGE_KEY_PREFIX}${importId}`);
    if (!raw) return null;
    const meta: LocalDraftMeta = JSON.parse(raw);
    return { savedAt: meta.savedAt, rowCount: meta.rowCount };
  } catch {
    return null;
  }
}

/**
 * Supprime le brouillon local pour un import donné.
 */
export function clearLocalImportState(importId: string): void {
  localStorage.removeItem(`${STORAGE_KEY_PREFIX}${importId}`);
}

export interface MenageImportItem {
  ligne: number;
  feuille?: string;
  // Champs malagasy d'origine
  numero_ordre?: string;
  numero_serie?: string;
  faritra?: string;
  distrika?: string;
  kaominina?: string;
  fokontany?: string;
  anarana_sy_fanampiny_loham_pianakaviana?: string;
  lahy_vavy?: string;
  asa_fanao?: string;
  type_foyer?: string;
  laharan_ny_karapanondro?: string;
  laharana_telefaonina?: string;
  adiresy_mazava?: string;
  isan_ny_ao_an_trano?: number | null;
  lehibe?: number | null;
  ankizy?: number | null;
  sonia?: string;
  // Restitution française
  nom: string;
  nom_chef_menage: string;
  entreprise: string;
  telephone?: string;
  village?: string;
  commune?: string;
  district?: string;
  region?: string;
  menage: string;
  sexe?: string;
  situation_professionnelle?: string;
  cin?: string;
  adresse?: string;
  nombre_personnes?: number | null;
  nombre_adultes?: number | null;
  nombre_enfants?: number | null;
  observations?: string;
  achat_validee: boolean;
  statut_achat: 'validee' | 'non_validee';
  statut_achat_libelle?: string;
}

export interface MenageImportErrorItem {
  numero_ligne: number;
  erreurs: string[];
}

export interface FeuilleMenagesImport {
  nom: string;
  ligne_entete: number;
  colonnes_detectees: string[];
  total_lignes: number;
  lignes_valides: number;
  lignes_invalides: number;
}

export interface ImportMenagesResult {
  type_import: 'menages';
  import_id: string;
  nom_fichier: string;
  /** Ménages enregistrés avec des champs manquants, nommés un par un. */
  donnees_manquantes?: ElementDonneesManquantes[];
  empreinte_sha256: string;
  est_doublon: boolean;
  total_lignes: number;
  lignes_valides: number;
  lignes_invalides: number;
  menages_crees: number;
  menages_lies_ou_mis_a_jour: number;
  achats_valides: number;
  achats_non_valides: number;
  /** Lignes sans type de foyer (signalées dans les anomalies). */
  types_foyer_manquants?: number;
  distribution_id: string;
  distribution_nom: string;
  distribution_region: string;
  projet_id: string;
  projet_titre: string;
  projet_regions: string[];
  ministere_nom?: string | null;
  bailleur_nom?: string | null;
  feuilles_detectees: string[];
  colonnes_detectees: string[];
  menages: MenageImportItem[];
  erreurs: MenageImportErrorItem[];
}

export async function uploadMenagesImportFile(
  file: File,
  options: { distributionId: string; projetId: string },
): Promise<ImportMenagesResult> {
  const body = new FormData();
  body.append('file', file);
  body.append('distributionId', options.distributionId);
  body.append('projetId', options.projetId);
  const res = await authenticatedFetch(`${API_BASE}/api/v1/imports/excel-menages`, {
    method: 'POST',
    headers: { 'x-channel': 'WEB' },
    body,
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(
      Array.isArray(json.message)
        ? json.message.join(', ')
        : json.message || `Erreur HTTP ${res.status}`,
    );
  }
  return json.data as ImportMenagesResult;
}

export interface PersistedMenageItem {
  id: string;
  nom_chef_menage: string;
  nom?: string | null;
  entreprise?: string | null;
  telephone?: string | null;
  village?: string | null;
  commune?: string | null;
  district?: string | null;
  region?: string | null;
  menage?: string | null;
  sexe?: string | null;
  nombre_personnes?: number | null;
  nombre_adultes?: number | null;
  nombre_enfants?: number | null;
  situation_professionnelle?: string | null;
  cin?: string | null;
  adresse?: string | null;
  source_energie?: string | null;
  source_energie_precision?: string | null;
  // Colonnes malagasy persistées (Tâche 1.3)
  numero_ordre?: string | null;
  numero_serie?: string | null;
  canal?: 'non-définis' | 'vente' | 'distribution';
  faritra?: string | null;
  distrika?: string | null;
  kaominina?: string | null;
  fokontany?: string | null;
  anarana_sy_fanampiny_loham_pianakaviana?: string | null;
  lahy_vavy?: string | null;
  asa_fanao?: string | null;
  type_foyer?: string | null;
  /** Vrai pour les ménages importés depuis l'ajout du type de foyer (contrôlé). */
  type_foyer_requis?: boolean;
  laharan_ny_karapanondro?: string | null;
  laharana_telefaonina?: string | null;
  adiresy_mazava?: string | null;
  isan_ny_ao_an_trano?: number | null;
  lehibe?: number | null;
  ankizy?: number | null;
  sonia?: string | null;
  achat_validee: boolean;
  statut_achat: 'validee' | 'non_validee';
  lot_import_id?: string | null;
  /** Distribution ciblée par l'import (chaînage Ménage → Distribution). */
  distribution_id?: string | null;
  distribution?: {
    id: string;
    nom_projet?: string | null;
    region?: string | null;
    commune?: string | null;
    district?: string | null;
    date_distribution?: string | null;
  } | null;
  /** Projet ciblé par l'import (chaînage Ménage → Projet → Ministère/Bailleur). */
  projet_id?: string | null;
  projet?: {
    id: string;
    titre?: string;
    regions?: string[];
    nom_ministere?: string | null;
    nom_bailleur?: string | null;
    ministere?: { id: string; name: string } | null;
    bailleur?: { id: string; name: string } | null;
  } | null;
  date_creation: string;
}

export async function fetchImportedMenages(): Promise<PersistedMenageItem[]> {
  const res = await authenticatedFetch(`${API_BASE}/api/v1/imports/menages`, {
    method: 'GET',
    headers: { 'x-channel': 'WEB' },
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(
      Array.isArray(json.message)
        ? json.message.join(', ')
        : json.message || `Erreur HTTP ${res.status}`,
    );
  }
  return Array.isArray(json.data) ? (json.data as PersistedMenageItem[]) : [];
}

export interface DeleteImportResult {
  import_id: string;
  nom_fichier: string;
  type_import: 'produits' | 'menages';
  menages_supprimes: number;
  produits_supprimes: number;
}

export async function deleteImportFile(
  importId: string,
): Promise<DeleteImportResult> {
  const res = await authenticatedFetch(
    `${API_BASE}/api/v1/imports/${encodeURIComponent(importId)}`,
    {
      method: 'DELETE',
      headers: { 'x-channel': 'WEB' },
    },
  );
  const json = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(
      Array.isArray(json.message)
        ? json.message.join(', ')
        : json.message || `Erreur HTTP ${res.status}`,
    );
  }
  return json.data as DeleteImportResult;
}

export type TypeClientInstitutionnel = 'MINISTERE';

export interface ClientInstitutionnelItem {
  id: string;
  id_ministere: string;
  dolibarr_tiers_id: string | null;
  type: TypeClientInstitutionnel;
  nom: string;
  /** null si absent : signalé « Manquant » et dans les anomalies. */
  nom_responsable: string | null;
  contact: string | null;
  adresse: string | null;
  email: string | null;
  projet_ids?: string[];
  nom_projet: string | null;
  descriptions_projets?: string | null;
  regions: string[];
  est_actif: boolean;
  statut_abonnement: string | null;
  date_expiration_abonnement: string | null;
}

export interface ImportClientsInstitutionnelsResult {
  import_id: string;
  nom_fichier: string;
  /** Clients créés avec des champs manquants, nommés un par un. */
  donnees_manquantes?: ElementDonneesManquantes[];
  empreinte_sha256: string;
  total_lignes: number;
  comptes_crees: number;
  lignes_en_erreur: number;
  clients: {
    organization_id: string;
    user_id: string;
    type: TypeClientInstitutionnel;
    nom: string;
    nom_responsable: string;
    email: string;
    dolibarr_tiers_id: string | null;
    nom_projet: string | null;
    regions: string[];
    statut_abonnement: string;
    dolibarr_erreur?: string;
  }[];
  erreurs: { ligne: number; motif: string; email?: string; nom?: string }[];
}

export async function uploadClientsInstitutionnelsFile(
  file: File,
  typeClient?: TypeClientInstitutionnel,
): Promise<ImportClientsInstitutionnelsResult> {
  const body = new FormData();
  body.append('file', file);
  if (typeClient) body.append('typeClient', typeClient);

  const res = await authenticatedFetch(
    `${API_BASE}/api/v1/imports/clients-institutionnels`,
    {
      method: 'POST',
      headers: { 'x-channel': 'WEB' },
      body,
    },
  );
  const json = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(
      Array.isArray(json.message)
        ? json.message.join(', ')
        : json.message || `Erreur HTTP ${res.status}`,
    );
  }
  return json.data as ImportClientsInstitutionnelsResult;
}

export async function fetchClientsInstitutionnels(
  type: 'ALL' | TypeClientInstitutionnel = 'ALL',
): Promise<ClientInstitutionnelItem[]> {
  const res = await authenticatedFetch(
    `${API_BASE}/api/v1/imports/clients-institutionnels?type=${encodeURIComponent(type)}`,
    { headers: getAuthHeaders() },
  );
  const json = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(
      Array.isArray(json.message)
        ? json.message.join(', ')
        : json.message || `Erreur HTTP ${res.status}`,
    );
  }
  return Array.isArray(json.data) ? (json.data as ClientInstitutionnelItem[]) : [];
}

/** Champs modifiables d'un client ministère. '' ou null efface (sauf le nom). */
export interface MiseAJourClientInstitutionnel {
  nom?: string;
  nom_responsable?: string | null;
  contact?: string | null;
  adresse?: string | null;
  email?: string | null;
}

/** Répercussion d'une modification / suppression sur le tiers Dolibarr. */
export interface ResultatDolibarrClient {
  statut: 'MIS_A_JOUR' | 'CREE' | 'SUPPRIME' | 'CLOS' | 'SANS_TIERS' | 'NON_CONFIGURE' | 'ECHEC';
  tiers_id?: string | null;
  erreur?: string;
}

/** Phrase courte décrivant le résultat Dolibarr, et s'il s'agit d'un avertissement. */
export function libelleDolibarr(resultat?: ResultatDolibarrClient): { texte: string; alerte: boolean } {
  switch (resultat?.statut) {
    case 'MIS_A_JOUR':
      return { texte: 'Tiers Dolibarr mis à jour.', alerte: false };
    case 'CREE':
      return { texte: `Tiers Dolibarr créé / rattaché (id ${resultat.tiers_id ?? '?'}).`, alerte: false };
    case 'SUPPRIME':
      return { texte: 'Tiers Dolibarr supprimé.', alerte: false };
    case 'CLOS':
      return { texte: 'Tiers Dolibarr passé au statut « clos » (il porte déjà des documents).', alerte: false };
    case 'SANS_TIERS':
      return { texte: 'Aucun tiers Dolibarr lié.', alerte: false };
    case 'ECHEC':
      return { texte: `Dolibarr non synchronisé : ${resultat.erreur ?? 'erreur inconnue'}`, alerte: true };
    default:
      return { texte: 'Synchronisation Dolibarr non configurée.', alerte: true };
  }
}

/** Superadmin : modifie un client ministère (contact mis au format 03X XX XXX XX). */
export async function updateClientInstitutionnel(
  id: string,
  donnees: MiseAJourClientInstitutionnel,
): Promise<{ dolibarr?: ResultatDolibarrClient }> {
  const res = await authenticatedFetch(
    `${API_BASE}/api/v1/imports/clients-institutionnels/${encodeURIComponent(id)}`,
    {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', 'x-channel': 'WEB' },
      body: JSON.stringify(donnees),
    },
  );
  if (!res.ok) throw await readApiError(res);
  const json = (await res.json()) as { data?: { dolibarr?: ResultatDolibarrClient } };
  return json.data ?? {};
}

/** Superadmin : supprime un client ministère sans projet ni historique, et ses comptes. */
export async function deleteClientInstitutionnel(
  id: string,
): Promise<{ dolibarr?: ResultatDolibarrClient }> {
  const res = await authenticatedFetch(
    `${API_BASE}/api/v1/imports/clients-institutionnels/${encodeURIComponent(id)}`,
    { method: 'DELETE', headers: { 'x-channel': 'WEB' } },
  );
  if (!res.ok) throw await readApiError(res);
  const json = (await res.json()) as { data?: { dolibarr?: ResultatDolibarrClient } };
  return json.data ?? {};
}

export async function exportClientsInstitutionnelsExcel(
  type: 'ALL' | TypeClientInstitutionnel = 'ALL',
): Promise<void> {
  const res = await authenticatedFetch(
    `${API_BASE}/api/v1/imports/clients-institutionnels/export?type=${encodeURIComponent(type)}`,
    { headers: { 'x-channel': 'WEB' } },
  );
  if (!res.ok) {
    throw new Error(`Export Excel impossible (${res.status})`);
  }
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'bailleurs-ministeres.xlsx';
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export type CategoriePurgeImport = 'INSTITUTIONS' | 'MENAGES' | 'PRODUITS';

export interface PurgeImportResult {
  categorie: CategoriePurgeImport;
  elements_supprimes: number;
  lots_supprimes: number;
}

export async function purgeImportedData(
  categorie: CategoriePurgeImport,
  lotId?: string,
): Promise<PurgeImportResult> {
  const qs = lotId ? `?lotId=${encodeURIComponent(lotId)}` : '';
  const res = await authenticatedFetch(
    `${API_BASE}/api/v1/imports/purge/${encodeURIComponent(categorie)}${qs}`,
    {
      method: 'DELETE',
      headers: { 'x-channel': 'WEB' },
    },
  );
  const json = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(
      Array.isArray(json.message)
        ? json.message.join(', ')
        : json.message || `Erreur HTTP ${res.status}`,
    );
  }
  return json.data as PurgeImportResult;
}

export async function deleteImportedMenages(lotId?: string): Promise<PurgeImportResult> {
  return purgeImportedData('MENAGES', lotId);
}

export async function deleteImportedClientsInstitutionnels(): Promise<PurgeImportResult> {
  return purgeImportedData('INSTITUTIONS');
}
