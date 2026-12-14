/**
 * Local persistence. On device this is AsyncStorage; on web, localStorage.
 * Phase 1 is local-first: data lives on the device. When Supabase is connected
 * (see ARCHITECTURE.md → Sync), these stores become the offline cache and a
 * sync layer pushes/pulls records using the same ids.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { createJSONStorage } from 'zustand/middleware';

export const storage = createJSONStorage(() => AsyncStorage);

export const STORE_KEYS = {
  preferences: 'allward.preferences',
  habits: 'allward.habits',
  goals: 'allward.goals',
  planner: 'allward.planner',
} as const;
