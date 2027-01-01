/**
 * Face ID / Touch ID / fingerprint / passcode checks (expo-local-authentication).
 * On the web preview there's no lock: lockInfo returns null.
 */
import { Platform } from 'react-native';
import * as LocalAuthentication from 'expo-local-authentication';
import type { DeviceAuthInfo } from '@/features/journal/lock';

export async function lockInfo(): Promise<DeviceAuthInfo | null> {
  if (Platform.OS === 'web') return null;
  try {
    const [hasHardware, enrolled, level, types] = await Promise.all([
      LocalAuthentication.hasHardwareAsync(),
      LocalAuthentication.isEnrolledAsync(),
      LocalAuthentication.getEnrolledLevelAsync(),
      LocalAuthentication.supportedAuthenticationTypesAsync(),
    ]);
    return { hasHardware, enrolled, level: Number(level), types: types.map(Number) };
  } catch {
    return null;
  }
}

/** Shows the phone's own prompt. Falls back to the phone's passcode when Face ID or a fingerprint fails. */
export async function confirmIdentity(promptMessage: string): Promise<{ success: true } | { success: false; error?: string }> {
  if (Platform.OS === 'web') return { success: false, error: 'not_available' };
  try {
    const r = await LocalAuthentication.authenticateAsync({ promptMessage, cancelLabel: 'Cancel', disableDeviceFallback: false });
    return r.success ? { success: true } : { success: false, error: r.error };
  } catch {
    return { success: false, error: 'unknown' };
  }
}
