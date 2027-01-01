import React from 'react';
import { View } from 'react-native';
import { router } from 'expo-router';
import { AppText, Button, ListGroup, ListRow, Notice, SectionHeader, Toggle } from '@/components';
import { useFocusLock } from '@/state';
import { useTheme } from '@/theme/ThemeProvider';
import { lockAgain, phoneLockSupport } from '@/services/focusGuard';
import { blockPermission, requestBlockPermission } from '@/services/phoneLock';
import { GRACE_MS, minutesAway, timesLeft } from './lock';

/** Phone-lock choices, shown before a focus or study session starts. */
export function PhoneLockSettings({ color }: { color?: string }) {
  const { spacing } = useTheme();
  const support = phoneLockSupport();
  const { settings, blockedApps, blockedCategories } = useFocusLock();
  const { setSettings } = useFocusLock.getState();
  if (!support.stayInApp) {
    return (
      <>
        <SectionHeader title="Phone lock" />
        <Notice icon="lock" message="In the ALLWARD phone app you can lock your phone during focus and study: ALLWARD notices if you leave, Android can pin ALLWARD to the screen, and iPhones can block the apps you choose." />
      </>
    );
  }
  const chosen = blockedApps + blockedCategories;
  const turnOnBlock = async (on: boolean) => {
    if (!on) return setSettings({ blockApps: false });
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
        {support.pinPhone ? (
          <ListRow icon="lock" iconColor={color} title="Lock phone to ALLWARD" chevron={false}
            subtitle="Pins ALLWARD to the screen until the session ends. Android asks you to confirm, and always lets you unpin in an emergency."
            right={<Toggle value={settings.pinPhone} onChange={(v) => setSettings({ pinPhone: v })} label="Lock phone to ALLWARD" />} />
        ) : support.pinPhoneNote ? (
          <ListRow icon="lock" title="Lock phone to ALLWARD" subtitle={support.pinPhoneNote} chevron={false} />
        ) : null}
        {support.blockApps ? (
          <>
            <ListRow icon="shield" iconColor={color} title="Block distracting apps" chevron={false}
              subtitle="The apps you choose stay closed until the session ends. Uses Screen Time; you can still make calls."
              right={<Toggle value={settings.blockApps} onChange={(v) => { void turnOnBlock(v); }} label="Block distracting apps" />} />
            {settings.blockApps ? (
              <ListRow icon="sliders" title="Apps to block" value={chosen ? `${chosen} chosen` : 'None yet'} onPress={() => router.push('/focus/block-apps')} />
            ) : null}
          </>
        ) : support.blockAppsNote ? (
          <ListRow icon="shield" title="Block distracting apps" subtitle={support.blockAppsNote} chevron={false} />
        ) : null}
        {settings.pinPhone || settings.blockApps ? (
          <ListRow icon="clock" title="Stay locked during breaks" chevron={false}
            subtitle="Off: the phone unlocks for your break and locks again for the next round."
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
  const { settings, absences, pinRefusedAt } = useFocusLock();
  const { forgiveLast } = useFocusLock.getState();
  const stay = settings.stayInApp && support.stayInApp;
  const pin = settings.pinPhone && support.pinPhone;
  const block = settings.blockApps && support.blockApps;
  if (!stay && !pin && !block) return null;
  const left = timesLeft(absences, now);
  const away = minutesAway(absences, now);
  const last = absences[absences.length - 1];
  // Just back from a long enough time away: offer not to count it (a locked screen, a phone call).
  const justBack = last && last.backAt !== null && last.backAt - last.leftAt >= GRACE_MS && now - last.backAt < 5 * 60_000;
  const parts = [pin && !pinRefusedAt ? 'Phone locked to ALLWARD' : null, block ? 'Distracting apps blocked' : null, stay ? (left ? `Left ${left}×${away ? ` · ${away} min away` : ''}` : 'Stayed in ALLWARD so far') : null].filter(Boolean);
  return (
    <View style={{ gap: spacing.sm }}>
      <AppText variant="caption" tone="secondary" align="center">{paused ? 'Paused · ' : ''}{parts.join(' · ')}</AppText>
      {pin && pinRefusedAt ? (
        <View style={{ gap: spacing.sm }}>
          <Notice icon="lock" tone="warning" title="ALLWARD isn’t pinned" message="Android didn’t pin ALLWARD, or it was unpinned. If you didn’t see a prompt, turn on App pinning in Settings → Security (it may be under “More security settings”)." />
          <Button label="Lock again" icon="lock" variant="secondary" size="md" onPress={() => { void lockAgain(); }} />
        </View>
      ) : null}
      {stay && justBack ? (
        <Button label={`Away ${Math.max(1, Math.round((last.backAt! - last.leftAt) / 60_000))} min · don’t count it`} variant="ghost" size="sm" onPress={forgiveLast} />
      ) : null}
    </View>
  );
}
