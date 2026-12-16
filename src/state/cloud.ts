import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { storage } from './storage';

/**
 * Cloud backup settings for this device. Not itself backed up.
 *
 * `linkedUserId` is set only after the sign-in flow has settled what happens to
 * this device's data (restored from the backup, or kept and uploaded).
 * Automatic backup runs only while it matches the signed-in user, so a new
 * phone can never overwrite a good backup with an empty app.
 */
export interface CloudState {
  backupEnabled: boolean;
  linkedUserId: string | null;
  lastBackupAt: string | null;
  lastRestoreAt: string | null;
  lastError: string | null;
  /** Fingerprint of each store as last uploaded, to skip unchanged ones. */
  sent: Record<string, string>;

  setBackupEnabled: (on: boolean) => void;
  link: (userId: string, sent: Record<string, string>, restoredAt?: string) => void;
  unlink: () => void;
  recordBackup: (at: string, sent: Record<string, string>) => void;
  recordError: (message: string) => void;
  resetAll: () => void;
}

const initial = {
  backupEnabled: true,
  linkedUserId: null as string | null,
  lastBackupAt: null as string | null,
  lastRestoreAt: null as string | null,
  lastError: null as string | null,
  sent: {} as Record<string, string>,
};

export const useCloud = create<CloudState>()(
  persist(
    (set) => ({
      ...initial,
      setBackupEnabled: (backupEnabled) => set({ backupEnabled }),
      link: (linkedUserId, sent, restoredAt) =>
        set((s) => ({ linkedUserId, sent, lastError: null, lastRestoreAt: restoredAt ?? s.lastRestoreAt })),
      unlink: () => set({ ...initial }),
      recordBackup: (lastBackupAt, sent) => set((s) => ({ lastBackupAt, lastError: null, sent: { ...s.sent, ...sent } })),
      recordError: (lastError) => set({ lastError }),
      resetAll: () => set({ ...initial }),
    }),
    { name: 'allward.cloud', storage, version: 1 },
  ),
);
