/**
 * Implémentation web de la file de distributions.
 *
 * `expo-sqlite` dépend d'un fichier WASM qui n'est pas résolu par Metro pour la
 * plateforme web. Ce module `.web.ts` remplace `offline-db.ts` uniquement sur le
 * web et stocke la file dans `localStorage`, ce qui permet au bundle web de
 * fonctionner sans la base SQLite native.
 */

export interface DistributionQueueEntry<T = unknown> {
  id: string;
  payload: T;
  createdAt: string;
  attempts: number;
}

export type TypeElementTraite =
  | 'menage'
  | 'produit'
  | 'numero_serie'
  | 'code_qr'
  | 'code_qr_value'
  | 'activation_qr'
  | 'activation_numero_serie';
export type StatutElementTraite = 'pending' | 'synced';

/** Mouvements terrain (hors distributions) pouvant être saisis sans réseau. */
export type TypeMouvementFile =
  | 'VENTE_MENAGE_AGENT'
  | 'VENTE_MENAGE_REVENDEUR'
  | 'VENTE_REVENDEUR'
  | 'SAV_RETOUR'
  | 'SAV_REBUT'
  | 'SAV_SUIVI_USAGE';

export interface MouvementQueueEntry<T = unknown> {
  id: string;
  type: TypeMouvementFile;
  payload: T;
  createdAt: string;
  attempts: number;
  derniereErreur: string | null;
}

interface MouvementStocke<T = unknown> {
  id: string;
  type: TypeMouvementFile;
  payload: T;
  created_at: string;
  attempts: number;
  last_error: string | null;
}

interface LigneStockee<T = unknown> {
  id: string;
  payload: T;
  created_at: string;
  attempts: number;
}

interface StockageLocal {
  getItem(cle: string): string | null;
  setItem(cle: string, valeur: string): void;
}

const CLE_STOCKAGE = 'phaos_trace_distribution_queue';
const CLE_ELEMENTS_TRAITES = 'phaos_trace_processed_items';
const CLE_MOUVEMENTS = 'phaos_trace_mouvement_queue';

let memoire: LigneStockee[] = [];
let elementsMemoire: ElementTraiteStocke[] = [];
let mouvementsMemoire: MouvementStocke[] = [];

function stockageLocal(): StockageLocal | null {
  try {
    return (globalThis as { localStorage?: StockageLocal }).localStorage ?? null;
  } catch {
    return null;
  }
}

function lireLignes<T>(): LigneStockee<T>[] {
  const stockage = stockageLocal();
  if (!stockage) return memoire as LigneStockee<T>[];
  try {
    const brut = stockage.getItem(CLE_STOCKAGE);
    return brut ? (JSON.parse(brut) as LigneStockee<T>[]) : [];
  } catch {
    return [];
  }
}

function ecrireLignes<T>(lignes: LigneStockee<T>[]): void {
  const stockage = stockageLocal();
  if (!stockage) {
    memoire = lignes;
    return;
  }
  stockage.setItem(CLE_STOCKAGE, JSON.stringify(lignes));
}

interface ElementTraiteStocke {
  item_type: TypeElementTraite;
  item_id: string;
  status: StatutElementTraite;
}

function lireElementsTraites(): ElementTraiteStocke[] {
  const stockage = stockageLocal();
  if (!stockage) return elementsMemoire;
  const brut = stockage.getItem(CLE_ELEMENTS_TRAITES);
  return brut ? (JSON.parse(brut) as ElementTraiteStocke[]) : [];
}

function ecrireElementsTraites(elements: ElementTraiteStocke[]): void {
  const stockage = stockageLocal();
  if (!stockage) {
    elementsMemoire = elements;
    return;
  }
  stockage.setItem(CLE_ELEMENTS_TRAITES, JSON.stringify(elements));
}

function estObjetEnregistrement(
  value: unknown,
): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export async function ajouterDistributionEnFile<T>(
  id: string,
  payload: T,
): Promise<void> {
  const lignes = lireLignes<T>().filter((ligne) => ligne.id !== id);
  lignes.push({
    id,
    payload,
    created_at: new Date().toISOString(),
    attempts: 0,
  });
  ecrireLignes(lignes);
  const donnees = estObjetEnregistrement(payload) ? payload : {};
  await marquerElementsTraites(
    'produit',
    typeof donnees.produit_id === 'string' ? [donnees.produit_id] : [],
    'pending',
  );
  await marquerElementsTraites(
    'menage',
    typeof donnees.menage_id === 'string' ? [donnees.menage_id] : [],
    'pending',
  );
}

export async function marquerElementsTraites(
  type: TypeElementTraite,
  ids: string[],
  status: StatutElementTraite,
): Promise<void> {
  const elements = lireElementsTraites();
  const indexParCle = new Map(
    elements.map((item, index) => [`${item.item_type}:${item.item_id}`, index]),
  );
  for (const id of new Set(ids.map((value) => value.trim()).filter(Boolean))) {
    const cle = `${type}:${id}`;
    const index = indexParCle.get(cle);
    const statusFinal =
      (index !== undefined && elements[index].status === 'synced') ||
      status === 'synced'
        ? 'synced'
        : 'pending';
    const marque = { item_type: type, item_id: id, status: statusFinal };
    if (index === undefined) {
      indexParCle.set(cle, elements.length);
      elements.push(marque);
    } else {
      elements[index] = marque;
    }
  }
  ecrireElementsTraites(elements);
}

export async function supprimerElementsTraites(
  type: TypeElementTraite,
  ids: string[],
  status?: StatutElementTraite,
): Promise<void> {
  const aSupprimer = new Set(ids);
  ecrireElementsTraites(
    lireElementsTraites().filter(
      (item) =>
        item.item_type !== type ||
        !aSupprimer.has(item.item_id) ||
        (status !== undefined && item.status !== status),
    ),
  );
}

export async function estElementTraite(
  type: TypeElementTraite,
  id: string,
): Promise<boolean> {
  return lireElementsTraites().some(
    (item) => item.item_type === type && item.item_id === id.trim(),
  );
}

export async function filtrerElementsTraites<T>(
  type: TypeElementTraite,
  items: T[],
  identifiant: (item: T) => string | null | undefined,
  reconcilierDisponibles = true,
): Promise<T[]> {
  const marques = lireElementsTraites();
  const idsDisponibles = new Set(
    items.map(identifiant).filter((id): id is string => Boolean(id)),
  );
  const purge = new Set(
    marques
      .filter(
        (item) =>
          item.item_type === type &&
          reconcilierDisponibles &&
          item.status === 'synced' &&
          idsDisponibles.has(item.item_id),
      )
      .map((item) => item.item_id),
  );
  if (purge.size > 0) {
    ecrireElementsTraites(
      marques.filter(
        (item) => item.item_type !== type || !purge.has(item.item_id),
      ),
    );
  }
  const encoreMarques = new Set(
    marques
      .filter(
        (item) =>
          item.item_type === type &&
          (!reconcilierDisponibles ||
            item.status === 'pending' ||
            !idsDisponibles.has(item.item_id)),
      )
      .map((item) => item.item_id),
  );
  return items.filter((item) => {
    const id = identifiant(item);
    return !id || !encoreMarques.has(id);
  });
}

export async function listerDistributionsEnAttente<T>(): Promise<
  Array<DistributionQueueEntry<T>>
> {
  return lireLignes<T>()
    .sort((a, b) => a.created_at.localeCompare(b.created_at))
    .map((ligne) => ({
      id: ligne.id,
      payload: ligne.payload,
      createdAt: ligne.created_at,
      attempts: ligne.attempts,
    }));
}

export async function supprimerDistributionDeLaFile(id: string): Promise<void> {
  ecrireLignes(lireLignes().filter((ligne) => ligne.id !== id));
}

export async function incrementerTentativeDistribution(id: string): Promise<void> {
  ecrireLignes(
    lireLignes().map((ligne) =>
      ligne.id === id ? { ...ligne, attempts: ligne.attempts + 1 } : ligne,
    ),
  );
}

export async function compterDistributionsEnAttente(): Promise<number> {
  return lireLignes().length;
}

function lireMouvements<T>(): MouvementStocke<T>[] {
  const stockage = stockageLocal();
  if (!stockage) return mouvementsMemoire as MouvementStocke<T>[];
  try {
    const brut = stockage.getItem(CLE_MOUVEMENTS);
    return brut ? (JSON.parse(brut) as MouvementStocke<T>[]) : [];
  } catch {
    return [];
  }
}

function ecrireMouvements<T>(lignes: MouvementStocke<T>[]): void {
  const stockage = stockageLocal();
  if (!stockage) {
    mouvementsMemoire = lignes as MouvementStocke[];
    return;
  }
  stockage.setItem(CLE_MOUVEMENTS, JSON.stringify(lignes));
}

export async function ajouterMouvementEnFile<T>(
  id: string,
  type: TypeMouvementFile,
  payload: T,
): Promise<void> {
  const lignes = lireMouvements<T>().filter((ligne) => ligne.id !== id);
  lignes.push({
    id,
    type,
    payload,
    created_at: new Date().toISOString(),
    attempts: 0,
    last_error: null,
  });
  ecrireMouvements(lignes);
}

export async function listerMouvementsEnAttente<T>(): Promise<Array<MouvementQueueEntry<T>>> {
  return lireMouvements<T>()
    .sort((a, b) => a.created_at.localeCompare(b.created_at))
    .map((ligne) => ({
      id: ligne.id,
      type: ligne.type,
      payload: ligne.payload,
      createdAt: ligne.created_at,
      attempts: ligne.attempts,
      derniereErreur: ligne.last_error,
    }));
}

export async function supprimerMouvementDeLaFile(id: string): Promise<void> {
  ecrireMouvements(lireMouvements().filter((ligne) => ligne.id !== id));
}

export async function incrementerTentativeMouvement(
  id: string,
  erreur?: string,
): Promise<void> {
  ecrireMouvements(
    lireMouvements().map((ligne) =>
      ligne.id === id
        ? { ...ligne, attempts: ligne.attempts + 1, last_error: erreur ?? null }
        : ligne,
    ),
  );
}

export async function compterMouvementsEnAttente(): Promise<number> {
  return lireMouvements().length;
}
