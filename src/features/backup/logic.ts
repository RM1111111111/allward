/**
 * Cloud backup — pure logic (no React, no storage, no network).
 *
 * Each persisted store is saved on the device as a JSON string
 * `{ state, version }` under its key (allward.habits, allward.gym, ...).
 * A backup uploads that same document for each store, and a restore writes it
 * back and reloads the store, so the store's own version migrations still run.
 */

/** Stores that are backed up. Must match `backup_store_known` in the database
 *  (supabase/migrations/20261216000000_accounts_backup.sql); a test checks this.
 *  Progress photos are deliberately absent: they never leave the device. */
export const BACKUP_STORES = [
  'allward.preferences', 'allward.habits', 'allward.goals', 'allward.planner',
  'allward.study', 'allward.focus', 'allward.journal', 'allward.gym',
  'allward.sleep', 'allward.recovery', 'allward.sports', 'allward.nutrition',
  'allward.finances', 'allward.business', 'allward.trackers',
  'allward.challenges', 'allward.templates',
] as const;
export type BackupStore = (typeof BACKUP_STORES)[number];

const KNOWN = new Set<string>(BACKUP_STORES);
export const isBackupStore = (key: string): key is BackupStore => KNOWN.has(key);

/** Same limit as the database check, so an oversized store fails clearly here. */
export const MAX_STORE_BYTES = 4_000_000;

export interface PersistedDoc {
  state: Record<string, unknown>;
  version: number;
}

/** Reads a saved store document. Returns null for missing or damaged data. */
export function parsePersisted(raw: string | null | undefined): PersistedDoc | null {
  if (!raw) return null;
  try {
    const doc = JSON.parse(raw) as unknown;
    if (!doc || typeof doc !== 'object' || Array.isArray(doc)) return null;
    const { state, version } = doc as { state?: unknown; version?: unknown };
    if (!state || typeof state !== 'object' || Array.isArray(state)) return null;
    return { state: state as Record<string, unknown>, version: typeof version === 'number' && version >= 0 ? Math.floor(version) : 0 };
  } catch {
    return null;
  }
}

/** Short fingerprint (FNV-1a) so unchanged stores aren't uploaded again. */
export function fingerprint(s: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(16).padStart(8, '0') + ':' + s.length.toString(36);
}

/** UTF-8 size of a string, without needing TextEncoder. */
export function byteLength(s: string): number {
  let n = 0;
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    if (c < 0x80) n += 1;
    else if (c < 0x800) n += 2;
    else if (c >= 0xd800 && c <= 0xdbff) { n += 4; i++; }
    else n += 3;
  }
  return n;
}

export interface UploadRow {
  store: BackupStore;
  data: PersistedDoc;
  schema_version: number;
}

export interface UploadPlan {
  rows: UploadRow[];
  /** Fingerprints to remember once the upload succeeds. */
  fingerprints: Partial<Record<BackupStore, string>>;
  /** Stores skipped because they are too large to back up. */
  tooLarge: BackupStore[];
}

/**
 * Which stores to upload. Stores that are missing, damaged or unchanged since
 * the last successful backup are skipped (unless `force`).
 */
export function planUpload(
  raws: Partial<Record<string, string | null>>,
  lastSent: Partial<Record<string, string>>,
  force = false,
): UploadPlan {
  const plan: UploadPlan = { rows: [], fingerprints: {}, tooLarge: [] };
  for (const store of BACKUP_STORES) {
    const raw = raws[store];
    const doc = parsePersisted(raw);
    if (!doc || !raw) continue;
    const json = JSON.stringify(doc);
    if (byteLength(json) > MAX_STORE_BYTES) {
      plan.tooLarge.push(store);
      continue;
    }
    const fp = fingerprint(json);
    if (!force && lastSent[store] === fp) continue;
    plan.rows.push({ store, data: doc, schema_version: doc.version });
    plan.fingerprints[store] = fp;
  }
  return plan;
}

export interface RemoteRow {
  store: string;
  data: unknown;
  updated_at: string;
}

export interface RestorePlan {
  writes: { store: BackupStore; raw: string }[];
  fingerprints: Partial<Record<BackupStore, string>>;
  /** Rows ignored because they're unknown or damaged. */
  skipped: string[];
  latest: string | null;
}

/** Turns downloaded rows into documents to write back to the device. */
export function planRestore(rows: RemoteRow[]): RestorePlan {
  const plan: RestorePlan = { writes: [], fingerprints: {}, skipped: [], latest: null };
  for (const row of rows) {
    const doc = isBackupStore(row.store) ? parsePersisted(JSON.stringify(row.data ?? null)) : null;
    if (!doc || !isBackupStore(row.store)) {
      plan.skipped.push(String(row.store));
      continue;
    }
    const raw = JSON.stringify(doc);
    plan.writes.push({ store: row.store, raw });
    plan.fingerprints[row.store] = fingerprint(raw);
    if (!plan.latest || row.updated_at > plan.latest) plan.latest = row.updated_at;
  }
  return plan;
}

/** True when this device holds a set-up profile worth protecting. */
export function hasLocalData(preferencesRaw: string | null | undefined): boolean {
  const doc = parsePersisted(preferencesRaw);
  return !!doc && doc.state.onboardingComplete === true;
}

/** "just now", "5 min ago", "3 h ago", "yesterday", "4 days ago", or a date. */
export function describeAge(iso: string | null, now: Date = new Date()): string {
  if (!iso) return 'never';
  const t = new Date(iso).getTime();
  if (Number.isNaN(t)) return 'never';
  const mins = Math.max(0, Math.round((now.getTime() - t) / 60000));
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins} min ago`;
  const hours = Math.round(mins / 60);
  if (hours < 24) return `${hours} h ago`;
  const days = Math.round(hours / 24);
  if (days === 1) return 'yesterday';
  if (days < 7) return `${days} days ago`;
  return new Date(t).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
}
