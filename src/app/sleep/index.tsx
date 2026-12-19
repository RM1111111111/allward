import React from 'react';
import { View } from 'react-native';
import { router } from 'expo-router';
import { AppText, BarChart, Button, Card, EmptyState, IconButton, ListGroup, ListRow, Screen, ScreenHeader, SectionHeader, StatsCard, Stepper } from '@/components';
import { usePreferences, useSleep } from '@/state';
import { useNow } from '@/hooks/useToday';
import { useTheme } from '@/theme/ThemeProvider';
import { averageBedtime, averageDuration, averageWake, bedtimeVariation, logFor, nightsSeries, sleepDebt, sleepDuration } from '@/features/sleep/logic';
import { addDays, formatDayShort, formatDuration, formatTime, WEEKDAY_LETTER, weekday } from '@/utilities/dates';
import { byDateDesc } from '@/state/helpers';
import { FEATURE_MAP } from '@/features/registry/features';
import { useSleepLogs } from '@/hooks/useSleepLogs';
import { HEALTH_PLATFORM } from '@/services/health';
import { useHealth } from '@/state';
import { PLATFORM_NAME, syncedLabel } from '@/features/health/logic';
import type { SleepLog } from '@/features/sleep/types';

export default function SleepOverview() {
  const { colors, spacing } = useTheme();
  const { today } = useNow();
  const { targetMin, setTarget } = useSleep();
  const logs = useSleepLogs();
  const healthFrom = useHealth((s) => s.dataFrom);
  const healthConnected = useHealth((s) => s.platform);
  const lastSyncAt = useHealth((s) => s.lastSyncAt);
  const schedule = usePreferences((s) => s.schedule);
  const setSchedule = usePreferences((s) => s.setSchedule);
  const notif = usePreferences((s) => s.notifications);
  const last = logFor(logs, today);
  const from = addDays(today, -6);
  const series = nightsSeries(logs, today, 7);
  const max = Math.max(targetMin, ...series.map((n) => n.minutes ?? 0));
  const variation = bedtimeVariation(logs, addDays(today, -13), today);
  const avgBed = averageBedtime(logs, addDays(today, -13), today);
  const avgWake = averageWake(logs, addDays(today, -13), today);
  const history = [...logs].sort(byDateDesc((l) => l.date)).slice(0, 14);
  const plannerDiffers = avgBed !== null && avgWake !== null && (Math.abs(avgBed - schedule.sleepStart) >= 20 || Math.abs(avgWake - schedule.wake) >= 20);

  return (
    <Screen header={<ScreenHeader largeTitle="Sleep" right={<IconButton icon="plus" label="Log sleep" variant="accent" onPress={() => router.push('/sleep/log')} />} />}>
      {last ? (
        <Card onPress={() => router.push(last.source ? '/sleep/log' : `/sleep/log?id=${last.id}`)} accessibilityLabel={last.source ? 'Log last night yourself' : 'Edit last night'} style={{ gap: spacing.xs }}>
          <AppText variant="label" tone="secondary">Last night</AppText>
          <AppText style={{ fontSize: 40, lineHeight: 46, fontFamily: 'Inter_300Light', color: colors.text }}>{formatDuration(sleepDuration(last.bedMin, last.wakeMin))}</AppText>
          <AppText tone="secondary">{formatTime(last.bedMin)} → {formatTime(last.wakeMin)}{last.quality ? ` · quality ${last.quality}/5` : ''}</AppText>
          {last.source ? <AppText variant="caption" tone="tertiary">{sourceLine(last)} · tap to log it yourself instead</AppText> : null}
        </Card>
      ) : (
        <Button label="Log last night" icon="moon" onPress={() => router.push('/sleep/log')} />
      )}

      {logs.length ? (
        <>
          <StatsCard items={[
            { value: (() => { const a = averageDuration(logs, from, today); return a === null ? '–' : formatDuration(Math.round(a)); })(), label: '7-day average' },
            { value: variation === null ? '–' : `±${variation}m`, label: 'Bedtime spread' },
            { value: formatDuration(sleepDebt(logs, from, today, targetMin)), label: 'Short of target' },
          ]} />
          <Card style={{ gap: spacing.md }}>
            <AppText variant="label" tone="secondary">Last 7 nights · target {formatDuration(targetMin)}</AppText>
            <BarChart color={FEATURE_MAP.sleep.color} data={series.map((n) => ({ label: WEEKDAY_LETTER[weekday(n.date)], value: (n.minutes ?? 0) / max, highlight: n.date === today }))} />
          </Card>
          {variation !== null ? (
            <AppText variant="caption" tone="secondary">
              {variation <= 30 ? 'Your bedtime is consistent — keep it up.' : variation <= 60 ? 'Your bedtime varies by about an hour. A steadier bedtime usually helps.' : 'Your bedtime varies a lot. Try picking a regular time to wind down.'}
            </AppText>
          ) : null}
          {plannerDiffers ? (
            <Card style={{ gap: spacing.sm }}>
              <AppText variant="bodyStrong">Update your planner sleep window?</AppText>
              <AppText variant="caption" tone="secondary">Your planner assumes {formatTime(schedule.sleepStart)}–{formatTime(schedule.wake)}. Over the last 2 weeks you’ve averaged {formatTime(avgBed!)}–{formatTime(avgWake!)}.</AppText>
              <Button label="Use my average times" size="sm" variant="secondary" onPress={() => setSchedule({ sleepStart: avgBed!, wake: avgWake! })} />
            </Card>
          ) : null}
          <SectionHeader title="History" />
          <ListGroup>
            {history.map((l) => (
              l.source
                ? <ListRow key={l.id} title={formatDuration(sleepDuration(l.bedMin, l.wakeMin))} subtitle={`${formatDayShort(l.date)} · ${formatTime(l.bedMin)} → ${formatTime(l.wakeMin)} · ${sourceLine(l)}`} />
                : <ListRow key={l.id} title={formatDuration(sleepDuration(l.bedMin, l.wakeMin))} subtitle={`${formatDayShort(l.date)} · ${formatTime(l.bedMin)} → ${formatTime(l.wakeMin)}`} value={l.quality ? `${l.quality}/5` : undefined} onPress={() => router.push(`/sleep/log?id=${l.id}`)} />
            ))}
          </ListGroup>
        </>
      ) : (
        <EmptyState icon="moon" title="No sleep logged yet" message="Log when you went to bed and woke up. ALLWARD works out duration, consistency and how far you are from your target." />
      )}
      <View style={{ gap: spacing.sm }}>
        <SectionHeader title="Sleep target" />
        <Stepper label="Per night" value={targetMin} onChange={setTarget} min={240} max={720} step={15} format={formatDuration} />
      </View>
      <AppText variant="caption" tone="tertiary">Sleep data is private to this device. ALLWARD gives general information, not medical advice.</AppText>
      <ListGroup>
        {HEALTH_PLATFORM || healthFrom ? (
          <ListRow icon="heart" title={PLATFORM_NAME[healthConnected ?? healthFrom ?? HEALTH_PLATFORM!]} subtitle={healthConnected ? `Fills in nights you don’t log · ${syncedLabel(lastSyncAt, new Date())}` : 'Not connected · fill in nights automatically'} onPress={() => router.push('/settings/health')} />
        ) : null}
        <ListRow icon="bell" title="Bedtime reminder" subtitle={notif.enabled && notif.categories.sleep && notif.bedtimeLeadMin !== null ? `${notif.bedtimeLeadMin} min before ${formatTime(schedule.sleepStart)}` : 'Off'} onPress={() => router.push('/settings/notifications')} />
      </ListGroup>
    </Screen>
  );
}

function sourceLine(l: SleepLog): string {
  const name = l.source ? PLATFORM_NAME[l.source] : '';
  return l.asleepMin ? `${formatDuration(l.asleepMin)} asleep · from ${name}` : `from ${name}`;
}
