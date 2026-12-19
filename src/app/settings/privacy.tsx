import React, { useState } from 'react';
import { Platform, Share } from 'react-native';
import { router } from 'expo-router';
import { AppText, Button, ConfirmDialog, ListGroup, ListRow, Notice, Screen, ScreenHeader, SectionHeader } from '@/components';
import { eraseAllData, exportAllData, useSession } from '@/state';
import { signOut } from '@/services/auth';

export default function Privacy() {
  const [confirm, setConfirm] = useState(false);
  const [status, setStatus] = useState<string | null>(null);
  const signedIn = useSession((s) => s.status === 'signedIn');

  const doExport = async () => {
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
