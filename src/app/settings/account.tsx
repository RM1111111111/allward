import React, { useState } from 'react';
import { router } from 'expo-router';
import { AppText, Button, Card, ConfirmDialog, ListGroup, ListRow, Notice, Screen, ScreenHeader, SectionHeader, TextField, Toggle } from '@/components';
import { PRICING } from '@/config/pricing';
import { CLOUD_UNAVAILABLE_REASON } from '@/config/cloud';
import { describeAge } from '@/features/backup/logic';
import { friendlyError } from '@/features/account/errors';
import { effectivePlan } from '@/services/entitlements';
import { CLOUD_AUTH_CONFIGURED, FriendlyError, signOut } from '@/services/auth';
import { backUpNow, restoreFromBackup } from '@/services/backup';
import { useCloud, usePreferences, useSession } from '@/state';
import { useTheme } from '@/theme/ThemeProvider';

const messageOf = (err: unknown) => (err instanceof FriendlyError ? err.message : friendlyError(err));

export default function Account() {
  const { spacing } = useTheme();
  const profile = usePreferences((s) => s.profile);
  const rename = usePreferences((s) => s.updateProfileName);
  const ent = usePreferences((s) => s.entitlement);
  const session = useSession();
  const cloud = useCloud();
  const [name, setName] = useState(profile?.name ?? '');
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState<'backup' | 'restore' | 'signout' | null>(null);
  const [status, setStatus] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<'restore' | 'signout' | null>(null);
  const plan = effectivePlan(ent);
  const signedIn = session.status === 'signedIn';
  const linked = signedIn && cloud.linkedUserId === session.userId;

  const run = async (kind: 'backup' | 'restore' | 'signout') => {
    setConfirm(null);
    setBusy(kind);
    setStatus(null);
    try {
      if (kind === 'backup') {
        const r = await backUpNow({ force: true });
        setStatus(r.tooLarge.length ? 'Backed up, but some data was too large to include.' : 'Backed up.');
      } else if (kind === 'restore') {
        const r = await restoreFromBackup();
        setStatus(`Restored ${r.restored} ${r.restored === 1 ? 'section' : 'sections'} from your backup.`);
      } else {
        await signOut();
      }
    } catch (err) {
      setStatus(messageOf(err));
    } finally {
      setBusy(null);
    }
  };

  return (
    <Screen header={<ScreenHeader largeTitle="Account" />}>
      <SectionHeader title="Profile" />
      <TextField label="Name" value={name} onChangeText={(t) => { setName(t); setMsg(null); }} maxLength={40} />
      <Button label="Save name" size="md" variant="secondary" onPress={() => { if (name.trim()) { rename(name); setMsg('Saved.'); } else setMsg('Name can’t be empty.'); }} />
      {msg ? <AppText variant="caption" tone="secondary">{msg}</AppText> : null}

      <SectionHeader title="Sign-in & backup" />
      {!CLOUD_AUTH_CONFIGURED ? (
        <Notice icon="info" message={CLOUD_UNAVAILABLE_REASON ?? ''} />
      ) : !signedIn ? (
        <ListGroup>
          <ListRow icon="cloud" title="Sign in or create an account" subtitle="Back up your data and restore it on a new phone" onPress={() => router.push('/sign-in')} />
        </ListGroup>
      ) : (
        <>
          <ListGroup>
            <ListRow icon="user" title={session.email ?? 'Signed in'} subtitle="Your ALLWARD account" chevron={false} />
            {linked ? (
              <>
                <ListRow icon="cloudUpload" title="Automatic backup" subtitle="Backs up a few seconds after you make changes" chevron={false}
                  right={<Toggle value={cloud.backupEnabled} onChange={cloud.setBackupEnabled} label="Automatic backup" />} />
                <ListRow icon="history" title="Last backup" value={describeAge(cloud.lastBackupAt)} chevron={false} />
              </>
            ) : (
              <ListRow icon="warning" title="Backup isn’t set up on this phone" subtitle="Choose which data to keep" onPress={() => router.push('/account-sync')} />
            )}
          </ListGroup>
          {cloud.lastError && linked ? <Notice icon="warning" tone="warning" message={`The last automatic backup didn’t finish: ${cloud.lastError}`} /> : null}
          {linked ? (
            <>
              <Button label="Back up now" size="md" variant="secondary" icon="cloudUpload" loading={busy === 'backup'} disabled={!!busy} onPress={() => run('backup')} />
              <Button label="Restore from backup" size="md" variant="secondary" icon="cloudDownload" loading={busy === 'restore'} disabled={!!busy} onPress={() => setConfirm('restore')} />
            </>
          ) : null}
          {status ? <AppText variant="caption" tone="secondary" accessibilityRole="alert">{status}</AppText> : null}
          <AppText variant="caption" tone="tertiary">
            Your backup is private to your account: only you can read it. It includes everything except progress photos, which stay only on this phone.
          </AppText>
          <Button label="Sign out" size="md" variant="ghost" icon="logout" loading={busy === 'signout'} disabled={!!busy} onPress={() => setConfirm('signout')} />
        </>
      )}

      <SectionHeader title="Subscription" />
      <Card style={{ gap: spacing.sm }}>
        <AppText variant="heading">{plan === 'free' ? 'Free plan' : plan === 'trial' ? 'Premium trial' : 'ALLWARD Premium'}</AppText>
        <AppText variant="caption" tone="secondary">Planned: {PRICING.trialDays}-day free trial, then ${PRICING.monthly} {PRICING.currency}/month or ${PRICING.annual} {PRICING.currency}/year. No ads.</AppText>
      </Card>
      <Notice message="Purchases aren’t available yet. During development every feature is unlocked. Subscriptions, restore purchases and billing management will be added before launch." />

      <SectionHeader title={signedIn ? 'Delete account' : 'Delete data'} />
      <ListGroup>
        {signedIn ? (
          <ListRow icon="trash" title="Delete my account" subtitle="Permanently delete your account and backup" destructive onPress={() => router.push('/settings/delete-account')} />
        ) : (
          <ListRow icon="trash" title="Delete my data" subtitle="Erase everything stored on this phone" destructive onPress={() => router.push('/settings/privacy')} />
        )}
      </ListGroup>

      <ConfirmDialog
        visible={confirm !== null}
        title={confirm === 'restore' ? 'Restore from backup?' : 'Sign out?'}
        message={confirm === 'restore'
          ? 'Everything on this phone except progress photos will be replaced with your backup. This can’t be undone.'
          : 'Your data stays on this phone. Backup stops until you sign in again.'}
        confirmLabel={confirm === 'restore' ? 'Restore' : 'Sign out'}
        destructive={confirm === 'restore'}
        onCancel={() => setConfirm(null)}
        onConfirm={() => confirm && run(confirm)}
      />
    </Screen>
  );
}
