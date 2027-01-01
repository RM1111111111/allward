/**
 * The journal lock: Face ID, Touch ID, a fingerprint or the phone's passcode
 * before journal entries are shown. Pure, so it can be unit tested; the phone
 * calls are in services/deviceAuth.
 */

/** What the phone can unlock with (from expo-local-authentication). */
export interface DeviceAuthInfo {
  hasHardware: boolean;
  enrolled: boolean;
  /** SecurityLevel: 0 none, 1 passcode/PIN/pattern only, 2 weak biometric, 3 strong biometric. */
  level: number;
  /** AuthenticationType: 1 fingerprint, 2 face, 3 iris. */
  types: number[];
}

export interface LockMethod {
  canLock: boolean;
  /** How unlocking is described: "Face ID", "your fingerprint", "your passcode"… */
  name: string;
  /** Why it can't lock, when it can't. */
  reason?: string;
}

export function lockMethod(platform: string, info: DeviceAuthInfo | null): LockMethod {
  if (platform === 'web' || !info) {
    return { canLock: false, name: 'Face ID', reason: 'The journal lock works in the ALLWARD phone app, not in the browser preview.' };
  }
  const ios = platform === 'ios';
  const biometric = info.hasHardware && info.enrolled;
  if (biometric && info.types.includes(2)) return { canLock: true, name: ios ? 'Face ID' : 'face unlock' };
  if (biometric && info.types.includes(1)) return { canLock: true, name: ios ? 'Touch ID' : 'your fingerprint' };
  if (biometric && info.types.includes(3)) return { canLock: true, name: 'iris unlock' };
  if (info.level >= 1) return { canLock: true, name: ios ? 'your passcode' : 'your PIN, pattern or password' };
  return {
    canLock: false,
    name: ios ? 'Face ID' : 'your fingerprint',
    reason: ios
      ? 'Set a passcode on this iPhone first (Settings → Face ID & Passcode), then turn the lock on.'
      : 'Set a screen lock on this phone first (Settings → Security), then turn the lock on.',
  };
}

/**
 * The message for a failed unlock, or null when nothing needs saying (the
 * person cancelled, or the app was closed mid-prompt).
 */
export function unlockErrorMessage(error: string | undefined, methodName: string): string | null {
  switch (error) {
    case 'user_cancel':
    case 'system_cancel':
    case 'app_cancel':
      return null;
    case 'lockout':
      return `${capitalise(methodName)} is locked after too many tries. Unlock your phone with its passcode, then try again.`;
    case 'not_enrolled':
    case 'passcode_not_set':
    case 'not_available':
      return 'This phone has no screen lock set up any more. Set one up in the phone’s settings to open your journal.';
    case 'authentication_failed':
      return `${capitalise(methodName)} didn’t recognise you. Try again.`;
    default:
      return 'Couldn’t unlock the journal. Try again.';
  }
}

/** The journal locks again as soon as ALLWARD goes into the background. */
export function shouldRelock(nextAppState: string): boolean {
  // iPhones report "inactive" while the Face ID prompt itself is showing, so only "background" counts.
  return nextAppState === 'background';
}

function capitalise(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1);
}
