import React, { useEffect, useState } from 'react';
import { router } from 'expo-router';
import { AppText, Button, Card, ConfirmDialog, Notice, Screen, ScreenHeader } from '@/components';
import { describeAge } from '@/features/backup/logic';
import { friendlyError } from '@/features/account/errors';
import { FriendlyError, signOut } from '@/services/auth';
import { fetchBackupSummary, keepThisDevice, restoreFromBackup } from '@/services/backup';
import { useTheme } from '@/theme/ThemeProvider';

type Choice = 'backup' | 'device';

/**
 * Shown after signing in on a phone that already has ALLWARD data when the
 * account also has a backup. Nothing is changed until the person chooses.
 */
export default function AccountSync() {
  const { spacing } = useTheme();
  const [latest, setLatest] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<Choice | null>(null);
  const [working, setWorking] = useState<Choice | null>(null);
  const busy = working !== null;
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetchBackupSummary().then((s) => setLatest(s.latest)).catch(() => {});
  }, []);

  const apply = async (choice: Choice) => {
    setConfirm(null);
    setWorking(choice);
    setError(null);
    try {
      if (choice === 'backup') {
        await restoreFromBackup();
        router.replace('/');
      } else {
        await keepThisDevice();
        router.replace('/settings/account');
      }
    } catch (err) {
      setError(err instanceof FriendlyError ? err.message : friendlyError(err));
    } finally {
      setWorking(null);
    }
  };

  return (
    <Screen header={<ScreenHeader largeTitle="Which data should we keep?" subtitle="This phone and your account both have ALLWARD data." />}>
      <Card style={{ gap: spacing.sm }}>
        <AppText variant="heading">Use my backup</AppText>
        <AppText tone="secondary">
          {`Replace what’s on this phone with your backup${latest ? ` (last saved ${describeAge(latest)})` : ''}. Progress photos on this phone are kept.`}
        </AppText>
        <Button label="Use my backup" icon="cloudDownload" onPress={() => setConfirm('backup')} loading={working === 'backup'} disabled={busy} />
      </Card>
      <Card style={{ gap: spacing.sm }}>
        <AppText variant="heading">Keep this phone’s data</AppText>
        <AppText tone="secondary">Keep everything on this phone and make it your new backup. The older backup is replaced.</AppText>
        <Button label="Keep this phone’s data" variant="secondary" icon="cloudUpload" onPress={() => setConfirm('device')} loading={working === 'device'} disabled={busy} />
      </Card>
      {error ? <Notice icon="warning" tone="warning" message={error} /> : null}
      <Button label="Decide later and sign out" variant="ghost" disabled={busy} onPress={async () => { await signOut(); router.replace('/'); }} />
      <ConfirmDialog
        visible={confirm !== null}
        title={confirm === 'backup' ? 'Replace this phone’s data?' : 'Replace your backup?'}
        message={confirm === 'backup'
          ? 'Everything on this phone except progress photos will be replaced with your backup. This can’t be undone.'
          : 'Your older backup will be replaced with this phone’s data. This can’t be undone.'}
        confirmLabel={confirm === 'backup' ? 'Use my backup' : 'Replace backup'}
        destructive
        onCancel={() => setConfirm(null)}
        onConfirm={() => confirm && apply(confirm)}
      />
    </Screen>
  );
}
