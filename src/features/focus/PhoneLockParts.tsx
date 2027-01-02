import React from 'react';
import { Platform, View } from 'react-native';
import { router } from 'expo-router';
import { AppText, Button, ListGroup, ListRow, Notice, SectionHeader, Toggle } from '@/components';
import { useFocusLock } from '@/state';
import { useTheme } from '@/theme/ThemeProvider';
import { phoneLockSupport } from '@/services/focusGuard';
import { blockPermission, requestBlockPermission } from '@/services/phoneLock';
import { GRACE_MS, minutesAway, timesLeft } from './lock';
import { chosenLabel } from './appBlock';

/** Phone-lock choices, shown before a focus or study session starts. */
export function PhoneLockSettings({ color }: { color?: string }) {
  const { spacing } = useTheme();
  const support = phoneLockSupport();
  const { settings, blockedApps, blockedCategories, blockedPackages } = useFocusLock();
  const { setSettings } = useFocusLock.getState();
  if (!support.stayInApp) {
    return (
      <>
        <SectionHeader title="Phone lock" />
        <Notice icon="lock" message="In the ALLWARD phone app you can lock your phone during focus and study: block the apps you choose, like Instagram or TikTok, and ALLWARD notices if you leave." />
      </>
    );
  }
  const android = Platform.OS === 'android';
  const chosen = android ? blockedPackages.length : blockedApps + blockedCategories;
  const turnOnBlock = async (on: boolean) => {
    if (!on) return setSettings({ blockApps: false });
    if (android) {
      // Android's two permissions are turned on in Settings, from the "Apps to block" screen.
      setSettings({ blockApps: true });
      if (!chosen || blockPermission() !== 'approved') router.push('/focus/block-apps');
      return;
    }
    const status = blockPermission() === 'approved' ? 'approved' : await requestBlockPermission();
    if (status !== 'approved') return;
    setSettings({ blockApps: true });
    if (!chosen) router.push('/focus/block-apps');
  };
  return (
    <View style={{ gap: spacing.sm }}>
      <SectionHeader title="Phone lock" />
      <ListGroup>
        <ListRow icon="eye" iconColor={color} title="Stay in ALLWARD" chevron={false}
          subtitle="If you leave during a session, ALLWARD notes it and sends a nudge to come back."
          right={<Toggle value={settings.stayInApp} onChange={(v) => setSettings({ stayInApp: v })} label="Stay in ALLWARD" />} />
        {support.blockApps ? (
          <>
            <ListRow icon="shield" iconColor={color} title="Block distracting apps" chevron={false}
              subtitle={android
                ? 'The apps you choose, like Instagram or TikTok, stay closed until the session ends. Everything else keeps working, and calls always do.'
                : 'The apps you choose stay closed until the session ends. Uses Screen Time; you can still make calls.'}
              right={<Toggle value={settings.blockApps} onChange={(v) => { void turnOnBlock(v); }} label="Block distracting apps" />} />
            {settings.blockApps ? (
              <ListRow icon="sliders" title="Apps to block" value={android ? chosenLabel(chosen) : chosen ? `${chosen} chosen` : 'None yet'} onPress={() => router.push('/focus/block-apps')} />
            ) : null}
          </>
        ) : support.blockAppsNote ? (
          <ListRow icon="shield" title="Block distracting apps" subtitle={support.blockAppsNote} chevron={false} />
        ) : null}
        {settings.blockApps ? (
          <ListRow icon="clock" title="Stay locked during breaks" chevron={false}
            subtitle="Off: your apps open for the break and are blocked again for the next round."
            right={<Toggle value={settings.lockBreaks} onChange={(v) => setSettings({ lockBreaks: v })} label="Stay locked during breaks" />} />
        ) : null}
      </ListGroup>
    </View>
  );
}

/** What the phone lock is doing during a session: locked or not, and time away so far. */
export function PhoneLockStatus({ now, paused }: { now: number; paused: boolean }) {
  const { spacing } = useTheme();
  const support = phoneLockSupport();
  const { settings, absences, blockFailedAt } = useFocusLock();
  const { forgiveLast } = useFocusLock.getState();
  const stay = settings.stayInApp && support.stayInApp;
  const block = settings.blockApps && support.blockApps;
  if (!stay && !block) return null;
  const left = timesLeft(absences, now);
  const away = minutesAway(absences, now);
  const last = absences[absences.length - 1];
  // Just back from a long enough time away: offer not to count it (a locked screen, a phone call).
  const justBack = last && last.backAt !== null && last.backAt - last.leftAt >= GRACE_MS && now - last.backAt < 5 * 60_000;
  const parts = [block && !blockFailedAt ? 'Distracting apps blocked' : null, stay ? (left ? `Left ${left}×${away ? ` · ${away} min away` : ''}` : 'Stayed in ALLWARD so far') : null].filter(Boolean);
  return (
    <View style={{ gap: spacing.sm }}>
      <AppText variant="caption" tone="secondary" align="center">{paused ? 'Paused · ' : ''}{parts.join(' · ')}</AppText>
      {block && blockFailedAt ? (
        <View style={{ gap: spacing.sm }}>
          <Notice icon="shield" tone="warning" title="Apps aren’t blocked" message={Platform.OS === 'android'
            ? 'ALLWARD needs Usage access and Display over other apps turned on, and at least one app chosen.'
            : 'ALLWARD needs Screen Time permission and at least one app chosen.'} />
          <Button label="Fix in Apps to block" icon="shield" variant="secondary" size="md" onPress={() => router.push('/focus/block-apps')} />
        </View>
      ) : null}
      {stay && justBack ? (
        <Button label={`Away ${Math.max(1, Math.round((last.backAt! - last.leftAt) / 60_000))} min · don’t count it`} variant="ghost" size="sm" onPress={forgiveLast} />
      ) : null}
    </View>
  );
}
