import React, { useState } from 'react';
import { router } from 'expo-router';
import { AppText, Button, ConfirmDialog, ListGroup, ListRow, Notice, Screen, ScreenHeader, SectionHeader, Toggle } from '@/components';
import { friendlyError } from '@/features/account/errors';
import { deleteAccount, FriendlyError } from '@/services/auth';
import { eraseAllData, useSession } from '@/state';

/** Permanent account deletion, required by the App Store and Google Play. */
export default function DeleteAccount() {
  const email = useSession((s) => s.email);
  const [eraseDevice, setEraseDevice] = useState(true);
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const run = async () => {
    setConfirm(false);
    setBusy(true);
    setError(null);
    try {
      await deleteAccount();
      if (eraseDevice) {
        await eraseAllData();
        router.replace('/welcome');
      } else {
        router.replace('/settings/account');
      }
    } catch (err) {
      setError(err instanceof FriendlyError ? err.message : friendlyError(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen header={<ScreenHeader largeTitle="Delete account" subtitle={email ?? undefined} />}>
      <Notice icon="warning" tone="warning" title="This can’t be undone" message="Your ALLWARD account and everything backed up to it are deleted from our servers straight away. You won’t be able to restore them." />
      <SectionHeader title="This phone" />
      <ListGroup>
        <ListRow icon="trash" title="Also erase data on this phone" subtitle="Including progress photos" chevron={false}
          right={<Toggle value={eraseDevice} onChange={setEraseDevice} label="Also erase data on this phone" />} />
      </ListGroup>
      <AppText variant="caption" tone="tertiary">
        {eraseDevice
          ? 'ALLWARD will start fresh on this phone.'
          : 'Your data stays on this phone without an account. You can erase it later in Data & privacy.'}
      </AppText>
      {error ? <Notice icon="warning" tone="warning" message={error} /> : null}
      <Button label="Delete my account" variant="danger" icon="trash" loading={busy} onPress={() => setConfirm(true)} />
      <ConfirmDialog visible={confirm} title="Delete your account?" message="Your account and backup will be permanently deleted." confirmLabel="Delete account" destructive
        onCancel={() => setConfirm(false)} onConfirm={run} />
    </Screen>
  );
}
