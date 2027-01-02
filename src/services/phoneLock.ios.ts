/**
 * Phone lock on iPhone: Screen Time blocks the apps the person chose
 * (react-native-device-activity). Apple must approve ALLWARD for Family
 * Controls first, so this only works in builds made with ALLWARD_SCREEN_TIME=1
 * (see app.config.js); other builds report it as unavailable.
 *
 * ALLWARD lifts the block itself when the session ends. In case the app is
 * closed first, it also asks iOS to lift it at a safety time (Screen Time's
 * own scheduler runs even when ALLWARD doesn't).
 */
import Constants from 'expo-constants';
import * as ScreenTime from 'react-native-device-activity';
import { BRAND } from '@/theme/tokens';
import { hexToRgb } from '@/theme/color';
import { clockParts, safetyUnblockAt, type LockPlatform, type SessionKind } from '@/features/focus/lock';
import type { PickableApp } from '@/features/focus/appBlock';

export const LOCK_PLATFORM: LockPlatform = 'ios';
export const BLOCK_SELECTION_ID = 'allward-focus';
const SAFETY_ACTIVITY = 'allward-focus-safety';

export function hasBlockModule(): boolean {
  return false;
}
export function screenTimeBuild(): boolean {
  return Constants.expoConfig?.extra?.screenTime === true;
}
export function hasScreenTimeModule(): boolean {
  try {
    return ScreenTime.isAvailable();
  } catch {
    return false;
  }
}
const ready = () => screenTimeBuild() && hasScreenTimeModule();

/** iPhones don't tell apps when the screen is locked, so leaving can't be told apart from locking. */
export function isScreenOn(): boolean | null {
  return null;
}

export function blockPermission(): 'approved' | 'denied' | 'notDetermined' | 'unavailable' {
  if (!ready()) return 'unavailable';
  const s = ScreenTime.getAuthorizationStatus();
  return s === ScreenTime.AuthorizationStatus.approved ? 'approved' : s === ScreenTime.AuthorizationStatus.denied ? 'denied' : 'notDetermined';
}

export async function requestBlockPermission(): Promise<'approved' | 'denied' | 'unavailable'> {
  if (!ready()) return 'unavailable';
  try {
    await ScreenTime.requestAuthorization('individual');
  } catch {
    return 'denied';
  }
  return blockPermission() === 'approved' ? 'approved' : 'denied';
}

const ui = (hex: string) => {
  const { r, g, b } = hexToRgb(hex);
  return { red: r, green: g, blue: b, alpha: 1 };
};

let shieldSet = false;
function ensureShield() {
  if (shieldSet) return;
  ScreenTime.updateShield(
    {
      title: 'Focus time',
      subtitle: 'ALLWARD is keeping this app closed until your session ends.',
      primaryButtonLabel: 'Back to focus',
      iconSystemName: 'timer',
      backgroundBlurStyle: ScreenTime.UIBlurEffectStyle.dark,
      backgroundColor: ui(BRAND.background),
      titleColor: ui(BRAND.text),
      subtitleColor: ui(BRAND.textSecondary),
      primaryButtonBackgroundColor: ui(BRAND.accent),
      primaryButtonLabelColor: ui(BRAND.background),
    },
    { primary: { behavior: 'close' } },
  );
  shieldSet = true;
}

/** `_apps` is Android's list; on iPhone, Screen Time keeps the person's choice itself. */
export async function lockPhone(_kind: SessionKind, endsAt: number | null, _apps: string[]): Promise<boolean> {
  if (blockPermission() !== 'approved') return false;
  try {
    ensureShield();
    ScreenTime.blockSelection({ activitySelectionId: BLOCK_SELECTION_ID }, 'allward-session');
    const now = Date.now();
    ScreenTime.configureActions({
      activityName: SAFETY_ACTIVITY,
      callbackName: 'intervalDidEnd',
      actions: [{ type: 'unblockSelection', familyActivitySelectionId: BLOCK_SELECTION_ID }],
    });
    ScreenTime.stopMonitoring([SAFETY_ACTIVITY]);
    await ScreenTime.startMonitoring(SAFETY_ACTIVITY, { intervalStart: clockParts(now), intervalEnd: clockParts(safetyUnblockAt(now, endsAt)), repeats: false }, []);
    return true;
  } catch {
    // If the safety net couldn't be set, don't leave apps blocked with no way out.
    try {
      ScreenTime.unblockSelection({ activitySelectionId: BLOCK_SELECTION_ID }, 'allward-session');
    } catch {
      // Nothing was blocked.
    }
    return false;
  }
}

export async function unlockPhone(): Promise<void> {
  if (!ready()) return;
  try {
    ScreenTime.unblockSelection({ activitySelectionId: BLOCK_SELECTION_ID }, 'allward-session');
    ScreenTime.stopMonitoring([SAFETY_ACTIVITY]);
  } catch {
    // Nothing was blocked.
  }
}

// Android-only (the Android blocker's permissions and app list); iPhone uses Apple's own picker.
export function blockAccess(): { usage: boolean; overlay: boolean } {
  return { usage: false, overlay: false };
}
export function openUsageAccess(): boolean {
  return false;
}
export function openOverlaySettings(): boolean {
  return false;
}
export async function listBlockableApps(): Promise<PickableApp[]> {
  return [];
}
