import * as SQLite from 'expo-sqlite';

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

let databasePromise: Promise<SQLite.SQLiteDatabase> | undefined;

function estObjetEnregistrement(
  value: unknown,
): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

async function database(): Promise<SQLite.SQLiteDatabase> {
  if (!databasePromise) {
    databasePromise = (async () => {
      const db = await SQLite.openDatabaseAsync('phaos_trace_offline.db');
      await db.execAsync(`
        PRAGMA journal_mode = WAL;
        PRAGMA foreign_keys = ON;
        CREATE TABLE IF NOT EXISTS distribution_queue (
          id TEXT PRIMARY KEY NOT NULL,
          payload TEXT NOT NULL,
          created_at TEXT NOT NULL,
          attempts INTEGER NOT NULL DEFAULT 0
        );
        CREATE INDEX IF NOT EXISTS idx_distribution_queue_created_at
          ON distribution_queue(created_at);
        CREATE TABLE IF NOT EXISTS mouvement_queue (
          id TEXT PRIMARY KEY NOT NULL,
          type TEXT NOT NULL,
          payload TEXT NOT NULL,
          created_at TEXT NOT NULL,
          attempts INTEGER NOT NULL DEFAULT 0,
          last_error TEXT
        );
        CREATE INDEX IF NOT EXISTS idx_mouvement_queue_created_at
          ON mouvement_queue(created_at);
        CREATE TABLE IF NOT EXISTS processed_items (
          item_type TEXT NOT NULL,
          item_id TEXT NOT NULL,
          status TEXT NOT NULL,
          updated_at TEXT NOT NULL,
          PRIMARY KEY (item_type, item_id)
        );
      `);
      return db;
    })();
  }
  return databasePromise;
}

async function marquerElementsTraitesDansDb(
  db: SQLite.SQLiteDatabase,
  type: TypeElementTraite,
  ids: string[],
  status: StatutElementTraite,
): Promise<void> {
  const uniques = [...new Set(ids.map((id) => id.trim()).filter(Boolean))];
  for (const id of uniques) {
    const existant = await db.getFirstAsync<{ status: StatutElementTraite }>(
      'SELECT status FROM processed_items WHERE item_type = ? AND item_id = ?',
      type,
      id,
    );
    const statutFinal =
      existant?.status === 'synced' || status === 'synced' ? 'synced' : 'pending';
    await db.runAsync(
      'INSERT OR REPLACE INTO processed_items (item_type, item_id, status, updated_at) VALUES (?, ?, ?, ?)',
      type,
      id,
      statutFinal,
      new Date().toISOString(),
    );
  }
}

let fileTransactions: Promise<unknown> = Promise.resolve();

async function avecTransactionDb<T>(
  action: (db: SQLite.SQLiteDatabase) => Promise<T>,
): Promise<T> {
  const precedent = fileTransactions.catch(() => undefined);
  const execution = precedent.then(async () => {
    const db = await database();
    let resultat!: T;
    await db.withTransactionAsync(async () => {
      resultat = await action(db);
    });
    return resultat;
  });
  fileTransactions = execution;
  return execution;
}

export async function ajouterDistributionEnFile<T>(id: string, payload: T): Promise<void> {
  const donnees = estObjetEnregistrement(payload) ? payload : {};
  await avecTransactionDb(async (db) => {
    await db.runAsync(
      'INSERT INTO distribution_queue (id, payload, created_at, attempts) VALUES (?, ?, ?, 0)',
      id,
      JSON.stringify(payload),
      new Date().toISOString(),
    );
    await marquerElementsTraitesDansDb(
      db,
      'produit',
      typeof donnees.produit_id === 'string' ? [donnees.produit_id] : [],
      'pending',
    );
    await marquerElementsTraitesDansDb(
      db,
      'menage',
      typeof donnees.menage_id === 'string' ? [donnees.menage_id] : [],
      'pending',
    );
  });
}

export async function marquerElementsTraites(
  type: TypeElementTraite,
  ids: string[],
  status: StatutElementTraite,
): Promise<void> {
  await avecTransactionDb((db) =>
    marquerElementsTraitesDansDb(db, type, ids, status),
  );
}

export async function supprimerElementsTraites(
  type: TypeElementTraite,
  ids: string[],
  status?: StatutElementTraite,
): Promise<void> {
  const db = await database();
  const uniques = [...new Set(ids.map((id) => id.trim()).filter(Boolean))];
  for (const id of uniques) {
    await db.runAsync(
      status
        ? 'DELETE FROM processed_items WHERE item_type = ? AND item_id = ? AND status = ?'
        : 'DELETE FROM processed_items WHERE item_type = ? AND item_id = ?',
      ...(status ? [type, id, status] : [type, id]),
    );
  }
}

export async function estElementTraite(
  type: TypeElementTraite,
  id: string,
): Promise<boolean> {
  const db = await database();
  const item = await db.getFirstAsync<{ item_id: string }>(
    'SELECT item_id FROM processed_items WHERE item_type = ? AND item_id = ?',
    type,
    id.trim(),
  );
  return Boolean(item);
}

export async function filtrerElementsTraites<T>(
  type: TypeElementTraite,
  items: T[],
  identifiant: (item: T) => string | null | undefined,
  reconcilierDisponibles = true,
): Promise<T[]> {
  const db = await database();
  const idsDisponibles = new Set(
    items.map(identifiant).filter((id): id is string => Boolean(id)),
  );
  const marques = await db.getAllAsync<{
    item_id: string;
    status: StatutElementTraite;
  }>('SELECT item_id, status FROM processed_items WHERE item_type = ?', type);

  for (const item of marques) {
    if (
      reconcilierDisponibles &&
      item.status === 'synced' &&
      idsDisponibles.has(item.item_id)
    ) {
      await db.runAsync(
        'DELETE FROM processed_items WHERE item_type = ? AND item_id = ? AND status = ?',
        type,
        item.item_id,
        'synced',
      );
    }
  }

  const encoreMarques = new Set(
    marques
      .filter(
        (item) =>
          !reconcilierDisponibles ||
          item.status === 'pending' ||
          !idsDisponibles.has(item.item_id),
      )
      .map((item) => item.item_id),
  );
  return items.filter((item) => {
    const id = identifiant(item);
    return !id || !encoreMarques.has(id);
  });
}

export async function listerDistributionsEnAttente<T>(): Promise<Array<DistributionQueueEntry<T>>> {
  const db = await database();
  const rows = await db.getAllAsync<{ id: string; payload: string; created_at: string; attempts: number }>(
    'SELECT id, payload, created_at, attempts FROM distribution_queue ORDER BY created_at ASC',
  );
  return rows.map((row) => ({
    id: row.id,
    payload: JSON.parse(row.payload) as T,
    createdAt: row.created_at,
    attempts: row.attempts,
  }));
}

export async function supprimerDistributionDeLaFile(id: string): Promise<void> {
  const db = await database();
  await db.runAsync('DELETE FROM distribution_queue WHERE id = ?', id);
}

export async function incrementerTentativeDistribution(id: string): Promise<void> {
  const db = await database();
  await db.runAsync('UPDATE distribution_queue SET attempts = attempts + 1 WHERE id = ?', id);
}

export async function compterDistributionsEnAttente(): Promise<number> {
  const db = await database();
  const row = await db.getFirstAsync<{ count: number }>('SELECT COUNT(*) AS count FROM distribution_queue');
  return row?.count ?? 0;
}

export async function ajouterMouvementEnFile<T>(
  id: string,
  type: TypeMouvementFile,
  payload: T,
): Promise<void> {
  await avecTransactionDb(async (db) => {
    await db.runAsync(
      'INSERT INTO mouvement_queue (id, type, payload, created_at, attempts) VALUES (?, ?, ?, ?, 0)',
      id,
      type,
      JSON.stringify(payload),
      new Date().toISOString(),
    );
  });
}

export async function listerMouvementsEnAttente<T>(): Promise<Array<MouvementQueueEntry<T>>> {
  const db = await database();
  const rows = await db.getAllAsync<{
    id: string;
    type: TypeMouvementFile;
    payload: string;
    created_at: string;
    attempts: number;
    last_error: string | null;
  }>(
    'SELECT id, type, payload, created_at, attempts, last_error FROM mouvement_queue ORDER BY created_at ASC',
  );
  return rows.map((row) => ({
    id: row.id,
    type: row.type,
    payload: JSON.parse(row.payload) as T,
    createdAt: row.created_at,
    attempts: row.attempts,
    derniereErreur: row.last_error,
  }));
}

export async function supprimerMouvementDeLaFile(id: string): Promise<void> {
  const db = await database();
  await db.runAsync('DELETE FROM mouvement_queue WHERE id = ?', id);
}

export async function incrementerTentativeMouvement(
  id: string,
  erreur?: string,
): Promise<void> {
  const db = await database();
  await db.runAsync(
    'UPDATE mouvement_queue SET attempts = attempts + 1, last_error = ? WHERE id = ?',
    erreur ?? null,
    id,
  );
}

export async function compterMouvementsEnAttente(): Promise<number> {
  const db = await database();
  const row = await db.getFirstAsync<{ count: number }>('SELECT COUNT(*) AS count FROM mouvement_queue');
  return row?.count ?? 0;
}
