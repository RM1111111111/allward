import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { storage, STORE_KEYS } from './storage';
import { DEFAULT_ENABLED, FEATURES, type FeatureId } from '@/features/registry/features';
import { defaultLayout, moveWidget, reconcileLayout, type WidgetId, type WidgetLayoutItem, type WidgetSize } from '@/features/dashboard/widgets';
import { DEFAULT_SCHEDULE_PREFS } from '@/features/planner/logic';
import type { SchedulePrefs } from '@/features/planner/types';
import type { AppearanceMode } from '@/theme/theme';
import { BRAND } from '@/theme/tokens';
import { normalizeHex } from '@/theme/color';
import { FREE_ENTITLEMENT, type Entitlement } from '@/services/entitlements';
import { bus } from '@/services/events';

export interface Profile {
  name: string;
  /** 'device' = local-only profile (no cloud account yet). */
  accountType: 'device' | 'cloud';
  email: string | null;
  createdAt: string;
}

export interface NotificationPrefs {
  enabled: boolean;
  quietStart: number;
  quietEnd: number;
  categories: { habits: boolean; planner: boolean; goals: boolean; ai: boolean; groups: boolean };
}

interface PreferencesState {
  profile: Profile | null;
  onboardingComplete: boolean;
  enabledFeatures: FeatureId[];
  appearance: { mode: AppearanceMode; accent: string };
  dashboard: WidgetLayoutItem[];
  aiPermissions: Partial<Record<FeatureId, boolean>>;
  schedule: SchedulePrefs;
  notifications: NotificationPrefs;
  entitlement: Entitlement;

  setProfile: (p: Profile) => void;
  updateProfileName: (name: string) => void;
  completeOnboarding: () => void;
  setEnabledFeatures: (ids: FeatureId[]) => void;
  toggleFeature: (id: FeatureId) => void;
  setAppearanceMode: (m: AppearanceMode) => void;
  setAccent: (hex: string) => boolean;
  resetAppearance: () => void;
  setWidgetVisible: (id: WidgetId, visible: boolean) => void;
  setWidgetSize: (id: WidgetId, size: WidgetSize) => void;
  moveWidget: (id: WidgetId, dir: -1 | 1) => void;
  resetDashboard: () => void;
  setAiPermission: (id: FeatureId, allowed: boolean) => void;
  setSchedule: (patch: Partial<SchedulePrefs>) => void;
  setNotifications: (patch: Partial<NotificationPrefs>) => void;
  setNotificationCategory: (k: keyof NotificationPrefs['categories'], v: boolean) => void;
  resetAll: () => void;
}

const initial = {
  profile: null as Profile | null,
  onboardingComplete: false,
  enabledFeatures: [...DEFAULT_ENABLED] as FeatureId[],
  appearance: { mode: 'dark' as AppearanceMode, accent: BRAND.accent },
  dashboard: defaultLayout(),
  aiPermissions: {} as Partial<Record<FeatureId, boolean>>,
  schedule: DEFAULT_SCHEDULE_PREFS,
  notifications: {
    enabled: true,
    quietStart: 22 * 60,
    quietEnd: 7 * 60,
    categories: { habits: true, planner: true, goals: true, ai: false, groups: true },
  } as NotificationPrefs,
  entitlement: FREE_ENTITLEMENT,
};

const VALID_IDS = new Set(FEATURES.map((f) => f.id));

export const usePreferences = create<PreferencesState>()(
  persist(
    (set, get) => ({
      ...initial,
      setProfile: (profile) => set({ profile }),
      updateProfileName: (name) => {
        const p = get().profile;
        if (p) set({ profile: { ...p, name: name.trim() } });
      },
      completeOnboarding: () => set({ onboardingComplete: true }),
      setEnabledFeatures: (ids) => {
        const clean = Array.from(new Set(ids.filter((i) => VALID_IDS.has(i))));
        set({ enabledFeatures: clean });
        bus.emit({ type: 'features.changed', enabled: clean });
      },
      toggleFeature: (id) => {
        const cur = get().enabledFeatures;
        get().setEnabledFeatures(cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id]);
      },
      setAppearanceMode: (mode) => set((s) => ({ appearance: { ...s.appearance, mode } })),
      setAccent: (hex) => {
        const n = normalizeHex(hex);
        if (!n) return false;
        set((s) => ({ appearance: { ...s.appearance, accent: n } }));
        return true;
      },
      resetAppearance: () => set({ appearance: { ...initial.appearance } }),
      setWidgetVisible: (id, visible) =>
        set((s) => ({ dashboard: reconcileLayout(s.dashboard).map((w) => (w.id === id ? { ...w, visible } : w)) })),
      setWidgetSize: (id, size) =>
        set((s) => ({ dashboard: reconcileLayout(s.dashboard.map((w) => (w.id === id ? { ...w, size } : w))) })),
      moveWidget: (id, dir) => set((s) => ({ dashboard: moveWidget(s.dashboard, s.enabledFeatures, id, dir) })),
      resetDashboard: () => set({ dashboard: defaultLayout() }),
      setAiPermission: (id, allowed) => set((s) => ({ aiPermissions: { ...s.aiPermissions, [id]: allowed } })),
      setSchedule: (patch) => set((s) => ({ schedule: { ...s.schedule, ...patch } })),
      setNotifications: (patch) => set((s) => ({ notifications: { ...s.notifications, ...patch } })),
      setNotificationCategory: (k, v) =>
        set((s) => ({ notifications: { ...s.notifications, categories: { ...s.notifications.categories, [k]: v } } })),
      resetAll: () => set({ ...initial, dashboard: defaultLayout() }),
    }),
    {
      name: STORE_KEYS.preferences,
      storage,
      version: 1,
      partialize: (s) => ({
        profile: s.profile,
        onboardingComplete: s.onboardingComplete,
        enabledFeatures: s.enabledFeatures,
        appearance: s.appearance,
        dashboard: s.dashboard,
        aiPermissions: s.aiPermissions,
        schedule: s.schedule,
        notifications: s.notifications,
        entitlement: s.entitlement,
      }),
      merge: (persisted, current) => {
        const p = (persisted ?? {}) as Partial<PreferencesState>;
        return {
          ...current,
          ...p,
          enabledFeatures: (p.enabledFeatures ?? current.enabledFeatures).filter((i) => VALID_IDS.has(i)),
          dashboard: reconcileLayout(p.dashboard ?? current.dashboard),
          schedule: { ...current.schedule, ...(p.schedule ?? {}) },
          notifications: { ...current.notifications, ...(p.notifications ?? {}) },
        };
      },
    },
  ),
);

export const useIsEnabled = (id: FeatureId) => usePreferences((s) => s.enabledFeatures.includes(id));
