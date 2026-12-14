import React, { useState } from 'react';
import { Platform, Share } from 'react-native';
import { router } from 'expo-router';
import { AppText, Button, ConfirmDialog, ListGroup, ListRow, Notice, Screen, ScreenHeader, SectionHeader } from '@/components';
import { eraseAllData, exportAllData } from '@/state';

export default function Privacy() {
  const [confirm, setConfirm] = useState(false);
  const [status, setStatus] = useState<string | null>(null);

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
      <Notice icon="lock" message="Right now everything is stored only on this device. Nothing is uploaded, shared with groups, or sent to AI. Cloud sync will be opt-in and protected by account-level security." />
      <SectionHeader title="Your data" />
      <ListGroup>
        <ListRow icon="download" title="Export my data" subtitle="All your entries in JSON format. Progress photo images are not included; save those from the Photos app." onPress={doExport} />
        <ListRow icon="sparkles" title="AI permissions" onPress={() => router.push('/settings/ai')} />
      </ListGroup>
      {status ? <AppText variant="caption" tone="secondary">{status}</AppText> : null}
      <SectionHeader title="Erase" />
      <Button label="Erase all data on this device" variant="danger" icon="trash" onPress={() => setConfirm(true)} />
      <AppText variant="caption" tone="tertiary">This permanently deletes your profile, all feature data (including progress photos) and settings from this device. Export first if you want a copy.</AppText>
      <ConfirmDialog visible={confirm} title="Erase everything?" message="This cannot be undone." confirmLabel="Erase all data" destructive onCancel={() => setConfirm(false)}
        onConfirm={async () => { setConfirm(false); await eraseAllData(); router.replace('/welcome'); }} />
    </Screen>
  );
}
