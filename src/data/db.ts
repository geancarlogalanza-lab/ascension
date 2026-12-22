import type { Profile, Settings, Sources } from "@/domain/types.ts";

/*
  IndexedDB, with one record per workout, goal and mark. A save is a single transaction: either all
  of it is on disk or none of it is.
*/

export const LISTS = {
  workouts: "id",
  exercises: "id",
  recovery: "day",
  achievements: "id",
  unlocks: "id",
  milestones: "id",
  challenges: "id",
} as const satisfies Partial<Record<keyof Sources, string>>;

export type ListName = keyof typeof LISTS;
const LIST_NAMES = Object.keys(LISTS) as ListName[];
const STORES = [...LIST_NAMES, "meta"];
const VERSION = 1;

export type Change =
  | { store: ListName; put: object }
  | { store: ListName; remove: string }
  | { store: "meta"; key: "profile" | "settings"; value: Profile | Settings };

export type Stored = Pick<Sources, ListName> & { profile: unknown; settings: unknown };

const settled = <T>(request: IDBRequest<T>): Promise<T> =>
  new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });

const finished = (transaction: IDBTransaction): Promise<void> =>
  new Promise((resolve, reject) => {
    transaction.oncomplete = () => resolve();
    transaction.onabort = transaction.onerror = () => reject(transaction.error ?? new Error("The save was interrupted."));
  });

export class Database {
  private connection: IDBDatabase | null = null;
  constructor(readonly name: string) {}

  private async open(): Promise<IDBDatabase> {
    if (this.connection) return this.connection;
    const request = indexedDB.open(this.name, VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      for (const list of LIST_NAMES) if (!db.objectStoreNames.contains(list)) db.createObjectStore(list, { keyPath: LISTS[list] });
      if (!db.objectStoreNames.contains("meta")) db.createObjectStore("meta");
    };
    const db = await settled(request);
    const drop = () => {
      if (this.connection === db) this.connection = null;
    };
    // Another tab running a newer version needs this one to let go.
    db.onversionchange = () => {
      db.close();
      drop();
    };
    db.onclose = drop;
    return (this.connection = db);
  }

  private async begin(mode: IDBTransactionMode): Promise<IDBTransaction> {
    const start = async () => (await this.open()).transaction(STORES, mode, mode === "readwrite" ? { durability: "strict" } : undefined);
    try {
      return await start();
    } catch {
      // Phones can drop the connection while the app is in the background. Connect again once.
      this.connection = null;
      return start();
    }
  }

  /** Everything, or null when this device has no player yet. */
  async read(): Promise<Stored | null> {
    const transaction = await this.begin("readonly");
    const meta = transaction.objectStore("meta");
    const [profile, settings, ...lists] = await Promise.all([
      settled(meta.get("profile")),
      settled(meta.get("settings")),
      ...LIST_NAMES.map((list) => settled(transaction.objectStore(list).getAll())),
    ]);
    if (!profile || !settings) return null;
    return { ...(Object.fromEntries(LIST_NAMES.map((list, i) => [list, lists[i]])) as Pick<Sources, ListName>), profile, settings };
  }

  async write(changes: Change[]): Promise<void> {
    if (!changes.length) return;
    const transaction = await this.begin("readwrite");
    const done = finished(transaction);
    apply(transaction, changes);
    await done;
  }

  /** Swaps in a whole new set of records, in one step. Null leaves the device empty. */
  async replace(changes: Change[] | null): Promise<void> {
    const transaction = await this.begin("readwrite");
    const done = finished(transaction);
    for (const store of STORES) transaction.objectStore(store).clear();
    if (changes) apply(transaction, changes);
    await done;
  }

  close(): void {
    this.connection?.close();
    this.connection = null;
  }
}

function apply(transaction: IDBTransaction, changes: Change[]): void {
  try {
    for (const change of changes) {
      const store = transaction.objectStore(change.store);
      if ("put" in change) store.put(change.put);
      else if ("remove" in change) store.delete(change.remove);
      else store.put(change.value, change.key);
    }
  } catch (error) {
    transaction.abort();
    throw error;
  }
}

/** What has to be written to get from one state to the next. Records that did not change are skipped. */
export function difference(from: Sources | null, to: Sources): Change[] {
  const changes: Change[] = [];
  for (const store of LIST_NAMES) {
    if (from?.[store] === to[store]) continue;
    const key = LISTS[store];
    const idOf = (record: object) => (record as Record<string, string>)[key]!;
    const before = new Map((from?.[store] ?? []).map((record) => [idOf(record), record as object]));
    for (const record of to[store]) {
      const id = idOf(record);
      if (before.get(id) !== record) changes.push({ store, put: record });
      before.delete(id);
    }
    for (const id of before.keys()) changes.push({ store, remove: id });
  }
  if (from?.profile !== to.profile) changes.push({ store: "meta", key: "profile", value: to.profile });
  if (from?.settings !== to.settings) changes.push({ store: "meta", key: "settings", value: to.settings });
  return changes;
}
