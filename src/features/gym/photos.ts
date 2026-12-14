/**
 * Progress photos. Private by default: stored only on this device, never
 * shared, never AI-readable. `file` is a file name in the app's private
 * documents folder (installed app) or a compressed data URI (browser preview).
 */
import { diffDays, type DateKey } from '@/utilities/dates';

export type Pose = 'front' | 'side' | 'back' | 'other';
export const POSES: { value: Pose; label: string }[] = [
  { value: 'front', label: 'Front' }, { value: 'side', label: 'Side' }, { value: 'back', label: 'Back' }, { value: 'other', label: 'Other' },
];

export interface ProgressPhoto {
  id: string;
  createdAt: string;
  date: DateKey;
  pose: Pose;
  file: string;
  width: number;
  height: number;
  bytes: number;
  /** Body weight on the day, in kg (optional). */
  weightKg: number | null;
  note?: string;
}

/** Newest first; same-day photos by time added. */
export function sortPhotos(list: ProgressPhoto[]): ProgressPhoto[] {
  return [...list].sort((a, b) => (a.date === b.date ? (a.createdAt < b.createdAt ? 1 : -1) : a.date < b.date ? 1 : -1));
}

/** Default comparison: the oldest and newest photo of the newest photo's pose. */
export function defaultPair(list: ProgressPhoto[]): [ProgressPhoto, ProgressPhoto] | null {
  if (list.length < 2) return null;
  const sorted = sortPhotos(list);
  const newest = sorted[0];
  const samePose = sorted.filter((p) => p.pose === newest.pose);
  const pool = samePose.length >= 2 ? samePose : sorted;
  return [pool[pool.length - 1], pool[0]];
}

export function comparison(before: ProgressPhoto, after: ProgressPhoto) {
  const days = Math.abs(diffDays(before.date, after.date));
  const weightChange = before.weightKg !== null && after.weightKg !== null ? Math.round((after.weightKg - before.weightKg) * 10) / 10 : null;
  return { days, weightChange };
}

/** The browser preview keeps photos in limited browser storage; the installed app stores files. */
export const WEB_PHOTO_BUDGET = 3_500_000;

export function storageUsed(list: ProgressPhoto[]): number {
  return list.reduce((n, p) => n + p.bytes, 0);
}
