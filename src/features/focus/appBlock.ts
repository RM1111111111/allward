/**
 * Choosing apps to block during focus and study (Android). Pure rules, no phone APIs.
 *
 * The person picks exactly which apps are blocked; every other app stays usable. Calls, Settings,
 * home screens and ALLWARD can never be blocked (the phone also leaves them out of the list).
 */

export interface PickableApp {
  /** Android package name. */
  id: string;
  name: string;
  icon: string | null;
}

/** Often distracting, shown first if installed. Order is the order they're suggested in. */
export const SUGGESTED_APPS: { id: string; name: string }[] = [
  { id: 'com.instagram.android', name: 'Instagram' },
  { id: 'com.zhiliaoapp.musically', name: 'TikTok' },
  { id: 'com.ss.android.ugc.trill', name: 'TikTok' },
  { id: 'com.snapchat.android', name: 'Snapchat' },
  { id: 'com.google.android.youtube', name: 'YouTube' },
  { id: 'com.twitter.android', name: 'X' },
  { id: 'com.facebook.katana', name: 'Facebook' },
  { id: 'com.instagram.barcelona', name: 'Threads' },
  { id: 'com.reddit.frontpage', name: 'Reddit' },
  { id: 'com.pinterest', name: 'Pinterest' },
  { id: 'com.discord', name: 'Discord' },
  { id: 'tv.twitch.android.app', name: 'Twitch' },
  { id: 'com.netflix.mediaclient', name: 'Netflix' },
  { id: 'com.roblox.client', name: 'Roblox' },
  { id: 'com.supercell.clashroyale', name: 'Clash Royale' },
  { id: 'com.king.candycrushsaga', name: 'Candy Crush' },
  { id: 'com.bereal.ft', name: 'BeReal' },
  { id: 'com.tumblr', name: 'Tumblr' },
];

/** Never blocked, whatever is chosen: calls, emergency, Settings, the phone's own screens. */
export const ALWAYS_ALLOWED = new Set([
  'com.android.settings', 'com.android.phone', 'com.android.emergency', 'com.android.systemui',
  'com.google.android.dialer', 'com.samsung.android.dialer', 'com.android.dialer',
]);

export function canBlock(id: string, ownId: string | null): boolean {
  return !ALWAYS_ALLOWED.has(id) && id !== ownId;
}

const byName = (a: PickableApp, b: PickableApp) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base' });

/** Matches a search on the app's name (any word start or anywhere), ignoring case and accents. */
export function matchesSearch(app: PickableApp, query: string): boolean {
  const norm = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
  const q = norm(query);
  return !q || norm(app.name).includes(q);
}

/**
 * The picker's two lists: installed apps that are often distracting (in suggestion order), then
 * every other app by name. One entry per app; apps that can't be blocked are left out.
 */
export function pickerSections(apps: PickableApp[], query: string, ownId: string | null): { suggested: PickableApp[]; others: PickableApp[] } {
  const seen = new Set<string>();
  const usable = apps.filter((a) => canBlock(a.id, ownId) && !seen.has(a.id) && seen.add(a.id) && matchesSearch(a, query));
  const order = new Map(SUGGESTED_APPS.map((s, i) => [s.id, i]));
  const suggested = usable.filter((a) => order.has(a.id)).sort((a, b) => order.get(a.id)! - order.get(b.id)!);
  const others = usable.filter((a) => !order.has(a.id)).sort(byName);
  return { suggested, others };
}

/** Chosen apps that are still installed and blockable (an uninstalled app drops out of the choice). */
export function pruneChosen(chosen: string[], installed: PickableApp[], ownId: string | null): string[] {
  const ids = new Set(installed.map((a) => a.id));
  return [...new Set(chosen)].filter((id) => ids.has(id) && canBlock(id, ownId));
}

export function toggleChosen(chosen: string[], id: string, on: boolean): string[] {
  const rest = chosen.filter((x) => x !== id);
  return on ? [...rest, id] : rest;
}

/** Adds every installed suggested app that isn't chosen yet. */
export function chooseSuggested(chosen: string[], apps: PickableApp[], ownId: string | null): string[] {
  const { suggested } = pickerSections(apps, '', ownId);
  return [...new Set([...chosen, ...suggested.map((a) => a.id)])];
}

export function chosenLabel(n: number): string {
  return n === 0 ? 'None yet' : n === 1 ? '1 app' : `${n} apps`;
}

/**
 * When Android's block lifts by itself. A focus round ends on time; a study timer has no end, so
 * the block lasts up to `studySafetyMs` (ALLWARD lifts it sooner when the session ends).
 */
export function blockUntil(now: number, endsAt: number | null, studySafetyMs: number): number {
  return endsAt ?? now + studySafetyMs;
}

export type BlockStep = 'usage' | 'overlay' | 'apps' | 'ready';

/** What the person still has to do before apps can be blocked, in order. */
export function nextBlockStep(usageAccess: boolean, overlay: boolean, chosen: number): BlockStep {
  if (!usageAccess) return 'usage';
  if (!overlay) return 'overlay';
  if (!chosen) return 'apps';
  return 'ready';
}
