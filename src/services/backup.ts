/**
 * Cloud backup: uploads each store's saved data to the `backups` table and
 * restores it on another device. Only the signed-in person can read or write
 * their own rows (row-level security). Progress photos are never uploaded.
 */
import { AppState } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { friendlyError } from '@/features/account/errors';
import { BACKUP_STORES, hasLocalData, planRestore, planUpload, type BackupStore } from '@/features/backup/logic';
import { storeForKey, subscribeToDataChanges, usePreferences, useSession } from '@/state';
import { useCloud } from '@/state/cloud';
import { FriendlyError } from './auth';
import { getSupabase } from './supabase';

const AUTO_BACKUP_DELAY_MS = 15_000;

function signedInUser(): { userId: string; email: string | null } {
  const s = useSession.getState();
  if (s.status !== 'signedIn' || !s.userId) throw new FriendlyError('Sign in to use cloud backup.');
  return { userId: s.userId, email: s.email };
}

async function readLocal(): Promise<Record<string, string | null>> {
  const pairs = await AsyncStorage.multiGet([...BACKUP_STORES]);
  return Object.fromEntries(pairs);
}

interface BackupResult {
  uploaded: number;
  stores: BackupStore[];
  tooLarge: BackupStore[];
}

let running: Promise<BackupResult> | null = null;

/** Uploads every store that changed since the last backup (or all, with `force`). */
export function backUpNow(opts: { force?: boolean } = {}): Promise<BackupResult> {
  if (running) return running;
  running = (async () => {
    const { userId } = signedInUser();
    const plan = planUpload(await readLocal(), opts.force ? {} : useCloud.getState().sent, opts.force);
    if (plan.rows.length) {
      const { error } = await getSupabase()
        .from('backups')
        .upsert(plan.rows.map((r) => ({ ...r, user_id: userId })), { onConflict: 'user_id,store' });
      if (error) throw new FriendlyError(friendlyError(error));
    }
    useCloud.getState().recordBackup(new Date().toISOString(), plan.fingerprints);
    return { uploaded: plan.rows.length, stores: plan.rows.map((r) => r.store), tooLarge: plan.tooLarge };
  })().finally(() => {
    running = null;
  });
  return running;
}

/** How many stores the signed-in person has backed up, and when they last changed. */
export async function fetchBackupSummary(): Promise<{ count: number; latest: string | null }> {
  signedInUser();
  const { data, error } = await getSupabase().from('backups').select('store, updated_at');
  if (error) throw new FriendlyError(friendlyError(error));
  const rows = data ?? [];
  const latest = rows.reduce<string | null>((m, r) => (!m || r.updated_at > m ? r.updated_at : m), null);
  return { count: rows.length, latest };
}

/**
 * Replaces this device's data with the cloud backup. Stores missing from the
 * backup are reset, so the device ends up matching the backup exactly.
 * Progress photos on the device are left alone.
 */
export async function restoreFromBackup(): Promise<{ restored: number; latest: string | null }> {
  const { userId, email } = signedInUser();
  const { data, error } = await getSupabase().from('backups').select('store, data, updated_at');
  if (error) throw new FriendlyError(friendlyError(error));
  const plan = planRestore(data ?? []);
  if (!plan.writes.length) throw new FriendlyError('There’s no backup to restore yet.');

  const restored = new Set(plan.writes.map((w) => w.store));
  for (const key of BACKUP_STORES) {
    if (restored.has(key)) continue;
    const st = storeForKey(key)?.getState() as { resetAll?: () => void } | undefined;
    st?.resetAll?.();
  }
  await AsyncStorage.multiSet(plan.writes.map((w) => [w.store, w.raw]));
  for (const w of plan.writes) await storeForKey(w.store)?.persist.rehydrate();

  const prefs = usePreferences.getState();
  const p = prefs.profile;
  prefs.setProfile({ name: p?.name || 'ALLWARD user', createdAt: p?.createdAt ?? new Date().toISOString(), accountType: 'cloud', email });
  useCloud.getState().link(userId, plan.fingerprints, new Date().toISOString());
  return { restored: plan.writes.length, latest: plan.latest };
}

/** Keeps this device's data and makes it the backup (replacing any older one). */
export async function keepThisDevice(): Promise<void> {
  const { userId } = signedInUser();
  useCloud.getState().link(userId, {});
  const { stores } = await backUpNow({ force: true });
  // Remove older backups of stores this device doesn't have, so the backup
  // matches this device exactly.
  if (!stores.length) return;
  const { error } = await getSupabase()
    .from('backups')
    .delete()
    .eq('user_id', userId)
    .not('store', 'in', `(${stores.map((s) => `"${s}"`).join(',')})`);
  if (error) throw new FriendlyError(friendlyError(error));
}

export type SignInOutcome = 'linked' | 'restored' | 'needsOnboarding' | 'choose';

/**
 * Decides what happens to data right after signing in:
 * - no backup yet: this device becomes the backup (or onboarding comes first);
 * - a backup and an empty device: restore it;
 * - a backup and data on this device: the person chooses (see account-sync).
 */
export async function settleAfterSignIn(): Promise<SignInOutcome> {
  const { userId } = signedInUser();
  const local = hasLocalData(await AsyncStorage.getItem('allward.preferences'));
  const { count } = await fetchBackupSummary();
  if (count === 0) {
    useCloud.getState().link(userId, {});
    if (!local) return 'needsOnboarding';
    await backUpNow({ force: true });
    return 'linked';
  }
  if (!local) {
    await restoreFromBackup();
    return 'restored';
  }
  return 'choose';
}

function autoBackupAllowed(): boolean {
  const cloud = useCloud.getState();
  const session = useSession.getState();
  return (
    cloud.backupEnabled &&
    session.status === 'signedIn' &&
    !!session.userId &&
    cloud.linkedUserId === session.userId &&
    usePreferences.getState().onboardingComplete
  );
}

/**
 * Backs up automatically a few seconds after data changes, and straight away
 * when the app goes to the background. Returns a stop function.
 */
export function startAutoBackup(): () => void {
  let timer: ReturnType<typeof setTimeout> | null = null;
  const run = () => {
    timer = null;
    if (!autoBackupAllowed()) return;
    backUpNow().catch((e: unknown) => useCloud.getState().recordError(e instanceof FriendlyError ? e.message : friendlyError(e)));
  };
  const schedule = () => {
    if (!autoBackupAllowed()) return;
    if (timer) clearTimeout(timer);
    timer = setTimeout(run, AUTO_BACKUP_DELAY_MS);
  };
  const unsubData = subscribeToDataChanges(schedule);
  const unsubSession = useSession.subscribe((s, prev) => {
    if (s.status === 'signedIn' && prev.status !== 'signedIn') schedule();
  });
  const appState = AppState.addEventListener('change', (state) => {
    if (state !== 'active' && timer) {
      clearTimeout(timer);
      run();
    }
  });
  return () => {
    if (timer) clearTimeout(timer);
    unsubData();
    unsubSession();
    appState.remove();
  };
}
