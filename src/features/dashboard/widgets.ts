/**
 * Dashboard widget registry + pure layout logic.
 * A widget only renders when its required feature is enabled, but its place in
 * the user's layout is remembered, so disabling and re-enabling a feature
 * restores the dashboard exactly as it was.
 */
import type { FeatureId } from '@/features/registry/features';

export type WidgetId = 'today' | 'week' | 'upcoming' | 'freeTime' | 'habits' | 'goals' | 'tasks'
  | 'study' | 'focus' | 'journal' | 'gym' | 'sleep' | 'recovery' | 'sports' | 'nutrition' | 'finances' | 'business' | 'challenges' | 'trackers';
export type WidgetSize = 'small' | 'large';

export interface WidgetDefinition {
  id: WidgetId;
  name: string;
  description: string;
  /** Feature that must be enabled. null = always available. */
  requires: FeatureId | null;
  defaultSize: WidgetSize;
  sizes: WidgetSize[];
}

export const WIDGETS: WidgetDefinition[] = [
  { id: 'today', name: "Today's progress", description: 'Habits completed today', requires: 'habits', defaultSize: 'small', sizes: ['small', 'large'] },
  { id: 'freeTime', name: 'Free time', description: 'Real free time left today', requires: 'calendar', defaultSize: 'small', sizes: ['small', 'large'] },
  { id: 'week', name: 'This week', description: 'Week at a glance', requires: 'calendar', defaultSize: 'large', sizes: ['large'] },
  { id: 'upcoming', name: 'Up next', description: 'Your next commitments', requires: 'calendar', defaultSize: 'large', sizes: ['small', 'large'] },
  { id: 'tasks', name: 'Tasks', description: "Today's tasks", requires: 'calendar', defaultSize: 'large', sizes: ['small', 'large'] },
  { id: 'habits', name: 'Habits', description: 'Streaks and consistency', requires: 'habits', defaultSize: 'small', sizes: ['small', 'large'] },
  { id: 'goals', name: 'Goals', description: 'Progress toward goals', requires: 'goals', defaultSize: 'large', sizes: ['small', 'large'] },
  { id: 'study', name: 'Study', description: 'Study time and next deadline', requires: 'study', defaultSize: 'small', sizes: ['small', 'large'] },
  { id: 'focus', name: 'Focus', description: 'Focus time today', requires: 'focus', defaultSize: 'small', sizes: ['small', 'large'] },
  { id: 'journal', name: 'Journal', description: 'Journaling streak', requires: 'journal', defaultSize: 'small', sizes: ['small', 'large'] },
  { id: 'gym', name: 'Gym', description: 'Workouts this week', requires: 'gym', defaultSize: 'small', sizes: ['small', 'large'] },
  { id: 'sleep', name: 'Sleep', description: 'Last night’s sleep', requires: 'sleep', defaultSize: 'small', sizes: ['small', 'large'] },
  { id: 'recovery', name: 'Recovery', description: 'Today’s readiness', requires: 'recovery', defaultSize: 'small', sizes: ['small', 'large'] },
  { id: 'sports', name: 'Sports', description: 'Training load and next fixture', requires: 'sports', defaultSize: 'small', sizes: ['small', 'large'] },
  { id: 'finances', name: 'Money', description: 'Spending this month and budget left', requires: 'finances', defaultSize: 'small', sizes: ['small', 'large'] },
  { id: 'business', name: 'Business', description: 'Profit this month', requires: 'business', defaultSize: 'small', sizes: ['small', 'large'] },
  { id: 'nutrition', name: 'Nutrition', description: 'Calories and protein today', requires: 'nutrition', defaultSize: 'small', sizes: ['small', 'large'] },
  { id: 'challenges', name: 'Challenges', description: 'Today’s challenge checklist', requires: 'challenges', defaultSize: 'small', sizes: ['small', 'large'] },
  { id: 'trackers', name: 'Trackers', description: 'Trackers logged today', requires: 'customTrackers', defaultSize: 'small', sizes: ['small', 'large'] },
];

export const WIDGET_MAP = Object.fromEntries(WIDGETS.map((w) => [w.id, w])) as Record<WidgetId, WidgetDefinition>;

export interface WidgetLayoutItem {
  id: WidgetId;
  size: WidgetSize;
  visible: boolean;
}

export function defaultLayout(): WidgetLayoutItem[] {
  return WIDGETS.map((w) => ({ id: w.id, size: w.defaultSize, visible: true }));
}

/** Drop unknown widgets, append newly-introduced ones, and fix invalid sizes. */
export function reconcileLayout(layout: WidgetLayoutItem[]): WidgetLayoutItem[] {
  const seen = new Set<WidgetId>();
  const out: WidgetLayoutItem[] = [];
  for (const item of layout) {
    const def = WIDGET_MAP[item.id];
    if (!def || seen.has(item.id)) continue;
    seen.add(item.id);
    out.push({ ...item, size: def.sizes.includes(item.size) ? item.size : def.defaultSize });
  }
  for (const w of WIDGETS) if (!seen.has(w.id)) out.push({ id: w.id, size: w.defaultSize, visible: true });
  return out;
}

/** Widgets the user can currently see/edit given enabled features. */
export function availableWidgets(layout: WidgetLayoutItem[], enabled: FeatureId[]): WidgetLayoutItem[] {
  const on = new Set(enabled);
  return reconcileLayout(layout).filter((i) => {
    const req = WIDGET_MAP[i.id].requires;
    return req === null || on.has(req);
  });
}

export function visibleWidgets(layout: WidgetLayoutItem[], enabled: FeatureId[]): WidgetLayoutItem[] {
  return availableWidgets(layout, enabled).filter((i) => i.visible);
}

/**
 * Move a widget up/down among the widgets the user can currently see in the
 * editor, while keeping hidden-by-feature widgets at their stored positions.
 */
export function moveWidget(layout: WidgetLayoutItem[], enabled: FeatureId[], id: WidgetId, dir: -1 | 1): WidgetLayoutItem[] {
  const full = reconcileLayout(layout);
  const avail = availableWidgets(full, enabled).map((i) => i.id);
  const idx = avail.indexOf(id);
  const swapWith = avail[idx + dir];
  if (idx < 0 || !swapWith) return full;
  const a = full.findIndex((i) => i.id === id);
  const b = full.findIndex((i) => i.id === swapWith);
  const next = [...full];
  [next[a], next[b]] = [next[b], next[a]];
  return next;
}

/**
 * Pack visible widgets into rows: two smalls share a row; a lone small takes a
 * row by itself and stretches to the full width, so Home never has a gap.
 */
export function packRows(items: WidgetLayoutItem[]): WidgetLayoutItem[][] {
  const rows: WidgetLayoutItem[][] = [];
  let pending: WidgetLayoutItem | null = null;
  for (const it of items) {
    if (it.size === 'large') {
      if (pending) {
        rows.push([pending]);
        pending = null;
      }
      rows.push([it]);
    } else if (pending) {
      rows.push([pending, it]);
      pending = null;
    } else pending = it;
  }
  if (pending) rows.push([pending]);
  return rows;
}
