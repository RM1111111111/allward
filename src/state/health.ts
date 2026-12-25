import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { storage } from './storage';
import type { HealthDay, HealthNight, HealthNutritionDay, HealthPlatform, HealthSnapshot, HealthWorkout, HrvMetric } from '@/features/health/types';

/**
 * Data read from Apple Health / Health Connect.
 *
 * Device-only: it is never included in cloud backup and never sent to
 * ALLWARD AI. It can always be read again from the phone's health app.
 */
interface HealthState {
  /** Set while connected. */
  platform: HealthPlatform | null;
  connectedAt: string | null;
  /** Which app the stored data came from (kept after disconnecting if the user chose to keep it). */
  dataFrom: HealthPlatform | null;
  lastSyncAt: string | null;
  hrvMetric: HrvMetric | null;
  nights: HealthNight[];
  days: HealthDay[];
  workouts: HealthWorkout[];
  /** Daily food and drink totals that other apps wrote to the health store. */
  nutrition: HealthNutritionDay[];
  connect: (platform: HealthPlatform, at: string, hrvMetric: HrvMetric) => void;
  applySync: (snapshot: HealthSnapshot, at: string) => void;
  /** Stops syncing. With keepData false, everything read from the phone is removed too. */
  disconnect: (keepData: boolean) => void;
  deleteData: () => void;
  resetAll: () => void;
}

const EMPTY = { nights: [], days: [], workouts: [], nutrition: [] };

export const useHealth = create<HealthState>()(
  persist(
    (set) => ({
      platform: null,
      connectedAt: null,
      dataFrom: null,
      lastSyncAt: null,
      hrvMetric: null,
      ...EMPTY,
      // Data from a different app is never mixed with what's stored.
      connect: (platform, at, hrvMetric) => set((s) => (s.dataFrom && s.dataFrom !== platform
        ? { platform, connectedAt: at, hrvMetric, dataFrom: platform, lastSyncAt: null, ...EMPTY }
        : { platform, connectedAt: at, hrvMetric, dataFrom: platform })),
      applySync: (snapshot, at) => set({ ...snapshot, lastSyncAt: at }),
      disconnect: (keepData) => set(keepData ? { platform: null, connectedAt: null } : { platform: null, connectedAt: null, dataFrom: null, lastSyncAt: null, hrvMetric: null, ...EMPTY }),
      deleteData: () => set((s) => ({ ...EMPTY, lastSyncAt: null, dataFrom: s.platform })),
      resetAll: () => set({ platform: null, connectedAt: null, dataFrom: null, lastSyncAt: null, hrvMetric: null, ...EMPTY }),
    }),
    { name: 'allward.health', storage, version: 1 },
  ),
);
