import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Platform, View } from 'react-native';
import { AppText, Button, Icon, Screen, ScreenHeader } from '@/components';
import { useTheme } from '@/theme/ThemeProvider';
import { useAppLock } from '@/state';
import { confirmIdentity, lockInfo } from '@/services/deviceAuth';
import { lockMethod, unlockErrorMessage } from './lock';

/**
 * Shows the journal only after Face ID / Touch ID / a fingerprint / the
 * passcode, when the journal lock is on. Asks straight away on opening.
 */
export function JournalLock({ children }: { children: React.ReactNode }) {
  const locked = useAppLock((s) => s.journalLocked && !s.unlocked);
  if (!locked) return <>{children}</>;
  return <LockedJournal />;
}

function LockedJournal() {
  const { colors, spacing } = useTheme();
  const [method, setMethod] = useState('Face ID');
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  /** The phone no longer has any screen lock, so the journal lock can't work: offer to turn it off. */
  const [noLock, setNoLock] = useState(false);
  const asked = useRef(false);

  const unlock = useCallback(async () => {
    setBusy(true);
    setMessage(null);
    const info = await lockInfo();
    const m = lockMethod(Platform.OS, info);
    setMethod(m.name);
    if (info && !m.canLock) {
      setBusy(false);
      setNoLock(true);
      setMessage('This phone has no screen lock set up any more, so it can’t check it’s you. Set one up in the phone’s settings, or turn the journal lock off.');
      return;
    }
    const r = await confirmIdentity('Unlock your journal');
    setBusy(false);
    if (r.success) useAppLock.getState().setUnlocked(true);
    else setMessage(unlockErrorMessage(r.error, m.name));
  }, []);

  useEffect(() => {
    if (asked.current) return;
    asked.current = true;
    void unlock();
  }, [unlock]);

  return (
    <Screen header={<ScreenHeader title="Journal" />}>
      <View style={{ alignItems: 'center', gap: spacing.md, paddingVertical: spacing.xxl }}>
        <Icon name="lock" size={36} color={colors.accent} />
        <AppText variant="heading" style={{ textAlign: 'center' }}>Your journal is locked</AppText>
        <AppText tone="secondary" style={{ textAlign: 'center' }}>{`Use ${method} to open it.`}</AppText>
      </View>
      {message ? <AppText variant="caption" tone="danger" accessibilityRole="alert" style={{ textAlign: 'center' }}>{message}</AppText> : null}
      <Button label="Unlock journal" icon="lock" onPress={unlock} loading={busy} />
      {noLock ? <Button label="Turn off the journal lock" variant="ghost" onPress={() => useAppLock.getState().setJournalLocked(false)} /> : null}
    </Screen>
  );
}
