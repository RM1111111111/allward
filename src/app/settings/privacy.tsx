import React, { useCallback, useState } from 'react';
import { Platform, Share } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { AppText, Button, ConfirmDialog, ListGroup, ListRow, Notice, Screen, ScreenHeader, SectionHeader, Toggle } from '@/components';
import { eraseAllData, exportAllData, useAppLock, useSession } from '@/state';
import { confirmIdentity, lockInfo } from '@/services/deviceAuth';
import { lockMethod, unlockErrorMessage, type LockMethod } from '@/features/journal/lock';
import { signOut } from '@/services/auth';

export default function Privacy() {
  const [confirm, setConfirm] = useState(false);
  const [status, setStatus] = useState<string | null>(null);
  const signedIn = useSession((s) => s.status === 'signedIn');
  const journalLocked = useAppLock((s) => s.journalLocked);
  const [method, setMethod] = useState<LockMethod | null>(null);
  const [lockMessage, setLockMessage] = useState<string | null>(null);

  // What this phone can unlock with (checked again on return, in case the screen lock changed).
  useFocusEffect(useCallback(() => {
    let live = true;
    void lockInfo().then((info) => { if (live) setMethod(lockMethod(Platform.OS, info)); });
    return () => { live = false; };
  }, []));

  /** Turning the lock on or off, and exporting a locked journal, need Face ID / the passcode first. */
  const confirmIt = async (prompt: string): Promise<boolean> => {
    const r = await confirmIdentity(prompt);
    if (!r.success) setLockMessage(unlockErrorMessage(r.error, method?.name ?? 'Face ID'));
    return r.success;
  };

  const setJournalLock = async (on: boolean) => {
    setLockMessage(null);
    if (on && !method?.canLock) { setLockMessage(method?.reason ?? 'This phone can’t lock the journal.'); return; }
    if (!(await confirmIt(on ? 'Lock your journal' : 'Turn off the journal lock'))) return;
    useAppLock.getState().setJournalLocked(on);
  };

  const doExport = async () => {
    if (journalLocked && !(await confirmIt('Export your data, including your journal'))) return;
    const json = JSON.stringify(exportAllData(), null, 2);
    try {
      if (Platform.OS === 'web') {
        const blob = new Blob([json], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `allward-export-${new Date().toISOString().slice(0, 10)}.json`;
        a.click();
        URL.revokeObjectURL(url);
        setStatus('Export downloaded.');
      } else {
        await Share.share({ title: 'ALLWARD data export', message: json });
        setStatus(null);
      }
    } catch {
      setStatus('Export failed. Please try again.');
    }
  };

  return (
    <Screen header={<ScreenHeader largeTitle="Data & privacy" />}>
      <SectionHeader title="Where your data lives" />
      <Notice icon="lock" message={signedIn
        ? 'Your data is stored on this phone and backed up to your private ALLWARD account, which only you can read. Progress photos, the AI chat and data read from Apple Health / Health Connect stay only on this phone. Nothing is shared with groups. ALLWARD AI only sees what you allow in AI data permissions, and only if you turn it on.'
        : 'Everything is stored only on this phone. Nothing is uploaded or shared with groups. ALLWARD AI only sees what you allow in AI data permissions, and only if you turn it on. If you sign in, your data is backed up to your private account.'} />
      <SectionHeader title="Journal lock" />
      <ListGroup>
        <ListRow icon="lock" title="Lock journal" subtitle={method?.canLock ? `Open your journal with ${method.name}. It locks again whenever you leave ALLWARD.` : method?.reason ?? 'Checking this phone…'}
          right={method?.canLock || journalLocked ? <Toggle value={journalLocked} onChange={(v) => void setJournalLock(v)} label="Lock journal" /> : undefined} />
      </ListGroup>
      {lockMessage ? <AppText variant="caption" tone="danger" accessibilityRole="alert">{lockMessage}</AppText> : null}
      <AppText variant="caption" tone="tertiary">Your journal streak still shows on Home. Entries, moods and search need unlocking. Export asks too.</AppText>
      <SectionHeader title="Your data" />
      <ListGroup>
        <ListRow icon="download" title="Export my data" subtitle="All your entries in JSON format. Progress photo images are not included; save those from the Photos app." onPress={doExport} />
        <ListRow icon="sparkles" title="AI permissions" onPress={() => router.push('/settings/ai')} />
      </ListGroup>
      {status ? <AppText variant="caption" tone="secondary">{status}</AppText> : null}
      <SectionHeader title="Erase" />
      <Button label="Erase all data on this device" variant="danger" icon="trash" onPress={() => setConfirm(true)} />
      <AppText variant="caption" tone="tertiary">{`This permanently deletes your profile, all feature data (including progress photos) and settings from this device. Export first if you want a copy.${signedIn ? ' You’ll be signed out. Your cloud backup isn’t deleted: to delete it, delete your account in Account settings.' : ''}`}</AppText>
      <ConfirmDialog visible={confirm} title="Erase everything?" message="This cannot be undone." confirmLabel="Erase all data" destructive onCancel={() => setConfirm(false)}
        onConfirm={async () => { setConfirm(false); if (signedIn) await signOut(); await eraseAllData(); router.replace('/welcome'); }} />
    </Screen>
  );
}
