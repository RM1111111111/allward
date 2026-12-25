import React, { useEffect, useState } from 'react';
import { Linking } from 'react-native';
import { AppText, Button, ConfirmDialog, ListGroup, ListRow, Notice, Screen, ScreenHeader, SectionHeader } from '@/components';
import { useHealth } from '@/state';
import { CAN_OPEN_HEALTH_SETTINGS, connectHealth, disconnectHealth, HEALTH_PLATFORM, healthAvailability, openHealthSettings, syncHealth, type ConnectResult, type SyncResult } from '@/services/health';
import { HRV_LABEL, PLATFORM_NAME, SYNC_DAYS, syncedLabel } from '@/features/health/logic';
import type { HealthAvailability, HealthPlatform } from '@/features/health/types';
import { formatDayShort, toDateKey } from '@/utilities/dates';

const HEALTH_CONNECT_STORE = 'https://play.google.com/store/apps/details?id=com.google.android.apps.healthdata';

function readsList(platform: HealthPlatform | null) {
  return [
    { icon: 'moon' as const, title: 'Sleep', subtitle: 'Fills in nights you didn’t log yourself' },
    { icon: 'heart' as const, title: 'Resting heart rate and HRV', subtitle: platform ? `Compared with your own normal · ${HRV_LABEL[platform === 'apple_health' ? 'sdnn' : 'rmssd']}` : 'Compared with your own normal' },
    { icon: 'activity' as const, title: 'Steps', subtitle: 'Daily totals' },
    { icon: 'dumbbell' as const, title: 'Workouts', subtitle: 'Type, time and length' },
    { icon: 'apple' as const, title: 'Food and water', subtitle: 'Daily calories, protein, carbs, fat and water logged in other apps. Fills in days you didn’t log here' },
  ];
}

function syncMessage(r: SyncResult): { text: string; tone: 'info' | 'warning' } {
  if (r.ok) {
    if (r.empty) return { text: 'Synced, but nothing was found for the last 30 days. Check that ALLWARD is allowed to read your health data.', tone: 'warning' };
    return { text: `Synced: ${r.nights} night${r.nights === 1 ? '' : 's'}, ${r.days} day${r.days === 1 ? '' : 's'} of activity, ${r.workouts} workout${r.workouts === 1 ? '' : 's'} and ${r.nutritionDays} day${r.nutritionDays === 1 ? '' : 's'} of food and water.`, tone: 'info' };
  }
  if (r.reason === 'unavailable') return { text: 'Health data isn’t available on this phone right now.', tone: 'warning' };
  if (r.reason === 'not_connected') return { text: 'Not connected.', tone: 'warning' };
  return { text: 'Couldn’t read health data. Please try again.', tone: 'warning' };
}

function connectMessage(r: ConnectResult): { text: string; tone: 'info' | 'warning' } {
  if (r.ok) return syncMessage(r.sync);
  switch (r.reason) {
    case 'denied': return { text: 'ALLWARD wasn’t given access, so nothing was read. You can try again any time.', tone: 'warning' };
    case 'not_installed': return { text: 'Health Connect isn’t installed on this phone.', tone: 'warning' };
    case 'update_required': return { text: 'Health Connect needs an update from the Play Store first.', tone: 'warning' };
    case 'unsupported': return { text: 'This phone doesn’t support health data.', tone: 'warning' };
    default: return { text: 'Couldn’t connect. Please try again.', tone: 'warning' };
  }
}

export default function HealthSettings() {
  const { platform, dataFrom, lastSyncAt, connectedAt, nights, days, workouts } = useHealth();
  const [available, setAvailable] = useState<HealthAvailability | null>(HEALTH_PLATFORM ? null : 'unsupported');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ text: string; tone: 'info' | 'warning' } | null>(null);
  const [confirm, setConfirm] = useState<'disconnect' | 'delete' | null>(null);
  const name = PLATFORM_NAME[platform ?? dataFrom ?? HEALTH_PLATFORM ?? 'apple_health'];
  const title = HEALTH_PLATFORM || dataFrom ? name : 'Apple Health & Health Connect';

  useEffect(() => {
    if (!HEALTH_PLATFORM) return;
    let live = true;
    healthAvailability().then((a) => { if (live) setAvailable(a); });
    return () => { live = false; };
  }, []);

  const run = async (task: () => Promise<{ text: string; tone: 'info' | 'warning' }>) => {
    setBusy(true);
    setMessage(null);
    try {
      setMessage(await task());
    } finally {
      setBusy(false);
    }
  };

  const reads = (
    <>
      <SectionHeader title="What ALLWARD reads" />
      <ListGroup>
        {readsList(HEALTH_PLATFORM).map((r) => <ListRow key={r.title} icon={r.icon} title={r.title} subtitle={r.subtitle} chevron={false} />)}
      </ListGroup>
      <AppText variant="caption" tone="tertiary">
        Read only — ALLWARD never writes to {HEALTH_PLATFORM ? name : 'your health app'}. Only the last {SYNC_DAYS} days are read. Health data stays on this phone: it isn’t included in cloud backup and isn’t sent to ALLWARD AI. ALLWARD gives general information, not medical advice.
      </AppText>
    </>
  );

  // Web preview, or a phone without health support.
  if (!HEALTH_PLATFORM) {
    return (
      <Screen header={<ScreenHeader largeTitle={title} />}>
        <Notice icon="info" message="Apple Health (iPhone) and Health Connect (Android) work in the ALLWARD phone app. There’s nothing to set up in this preview." />
        {reads}
      </Screen>
    );
  }

  return (
    <Screen header={<ScreenHeader largeTitle={title} />}>
      {message ? <Notice icon={message.tone === 'warning' ? 'warning' : 'check'} tone={message.tone} message={message.text} /> : null}

      {platform ? (
        <>
          <ListGroup>
            <ListRow icon="check" title="Connected" subtitle={`${syncedLabel(lastSyncAt, new Date())}${connectedAt ? ` · since ${formatDayShort(toDateKey(new Date(connectedAt)))}` : ''}`} chevron={false} />
            <ListRow icon="moon" title="Nights" value={String(nights.length)} chevron={false} />
            <ListRow icon="activity" title="Days of activity" value={String(days.length)} chevron={false} />
            <ListRow icon="dumbbell" title="Workouts" value={String(workouts.length)} chevron={false} />
          </ListGroup>
          <Button label={busy ? 'Syncing…' : 'Sync now'} icon="repeat" loading={busy} disabled={busy} onPress={() => run(async () => syncMessage(await syncHealth()))} />
          <AppText variant="caption" tone="tertiary">ALLWARD also syncs when you open the app, at most once an hour.</AppText>

          <SectionHeader title="Permissions" />
          {CAN_OPEN_HEALTH_SETTINGS ? (
            <ListGroup>
              <ListRow icon="settings" title="Open Health Connect" subtitle="Choose what ALLWARD can read" onPress={openHealthSettings} />
            </ListGroup>
          ) : (
            <AppText variant="caption" tone="secondary">To choose what ALLWARD can read, open Settings → Health → Data Access & Devices → ALLWARD.</AppText>
          )}
          <ListGroup>
            <ListRow icon="close" title="Disconnect" subtitle="Stop syncing. What’s already read stays until you delete it." onPress={() => setConfirm('disconnect')} chevron={false} />
            <ListRow icon="trash" title={`Delete data from ${name}`} subtitle="Removes it from ALLWARD on this phone and stops syncing" onPress={() => setConfirm('delete')} chevron={false} destructive />
          </ListGroup>
        </>
      ) : (
        <>
          {available === 'not_installed' || available === 'update_required' ? (
            <>
              <Notice icon="warning" tone="warning" message={available === 'not_installed' ? 'Health Connect isn’t installed on this phone. Install it from the Play Store, then come back.' : 'Health Connect needs an update from the Play Store first.'} />
              <Button label={available === 'not_installed' ? 'Get Health Connect' : 'Update Health Connect'} icon="download" variant="secondary" onPress={() => Linking.openURL(HEALTH_CONNECT_STORE).catch(() => {})} />
            </>
          ) : available === 'unsupported' ? (
            <Notice icon="info" message={`${name} isn’t available on this device.`} />
          ) : (
            <Button label={busy ? 'Connecting…' : `Connect ${name}`} icon="heart" loading={busy} disabled={busy || available === null} onPress={() => run(async () => connectMessage(await connectHealth()))} />
          )}
          {dataFrom && (nights.length || days.length || workouts.length) ? (
            <ListGroup>
              <ListRow icon="history" title={`Data kept from ${PLATFORM_NAME[dataFrom]}`} subtitle={`${nights.length} nights · ${days.length} days · ${workouts.length} workouts · not syncing`} chevron={false} />
              <ListRow icon="trash" title="Delete it" onPress={() => setConfirm('delete')} chevron={false} destructive />
            </ListGroup>
          ) : null}
        </>
      )}

      {reads}
      {HEALTH_PLATFORM === 'apple_health' ? (
        <AppText variant="caption" tone="tertiary">Apple doesn’t tell apps which data types you allowed, so if something is missing, check the Health settings above.</AppText>
      ) : null}

      <ConfirmDialog
        visible={confirm !== null}
        title={confirm === 'delete' ? `Delete data from ${name}?` : `Disconnect ${name}?`}
        message={confirm === 'delete'
          ? `Everything ALLWARD read from ${name} is removed from this phone and syncing stops. Your own logs aren’t touched, and nothing is deleted from ${name} itself.`
          : HEALTH_PLATFORM === 'apple_health'
            ? 'ALLWARD stops reading new data. To remove its access completely, open Settings → Health → Data Access & Devices → ALLWARD.'
            : 'ALLWARD stops reading new data and gives up its Health Connect access.'}
        confirmLabel={confirm === 'delete' ? 'Delete' : 'Disconnect'}
        destructive
        onConfirm={() => {
          const keep = confirm !== 'delete';
          setConfirm(null);
          setMessage(null);
          if (useHealth.getState().platform) void disconnectHealth(keep);
          else useHealth.getState().disconnect(false);
        }}
        onCancel={() => setConfirm(null)}
      />
    </Screen>
  );
}
