import { requireOptionalNativeModule } from 'expo';

export interface NativeApp {
  /** The app's package, e.g. "com.instagram.android". */
  id: string;
  name: string;
  /** A small PNG, base64-encoded, or null if Android couldn't draw it. */
  icon: string | null;
}

interface FocusLockNative {
  /** False while the screen is off. */
  isScreenOn(): boolean;
  /** The apps on the home screen that can be blocked (never calls, Settings, home screens or ALLWARD). */
  listApps(): Promise<NativeApp[]>;
  hasUsageAccess(): boolean;
  canDrawOverlays(): boolean;
  /** Open the Settings page for each permission. False if the phone has no such page. */
  openUsageAccess(): boolean;
  openOverlaySettings(): boolean;
  /** Block these apps until `endsAt` (ms). False if a permission is missing or nothing was chosen. */
  startBlocking(apps: string[], endsAt: number, kind: 'focus' | 'study'): boolean;
  stopBlocking(): boolean;
  isBlocking(): boolean;
}

/** Null on iPhone, on the web and in Expo Go (which doesn't include ALLWARD's own native code). */
export const FocusLock = requireOptionalNativeModule<FocusLockNative>('FocusLock');
