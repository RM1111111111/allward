import { requireOptionalNativeModule } from 'expo';

interface FocusLockNative {
  /** 0 = not pinned, 1 = locked by a device policy, 2 = pinned by the person. */
  state(): number;
  /** False while the screen is off. */
  isScreenOn(): boolean;
  start(): Promise<boolean>;
  stop(): Promise<boolean>;
}

/** Null on iPhone, on the web and in Expo Go (which doesn't include ALLWARD's own native code). */
export const FocusLock = requireOptionalNativeModule<FocusLockNative>('FocusLock');
