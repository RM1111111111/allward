import React from 'react';
import { Pressable, View } from 'react-native';
import { router } from 'expo-router';
import { AppText, Button, Card, ComingLater, EmptyState, Icon, IconButton, ListGroup, ListRow, ProgressBar, Screen, ScreenHeader, SectionHeader } from '@/components';
import { useFinances, useTrackers } from '@/state';
import { useNow } from '@/hooks/useToday';
import { useTheme } from '@/theme/ThemeProvider';
import { readableOn } from '@/theme/color';
import { dayValue, goalMet, periodValue, trackerStreak } from '@/features/trackers/logic';
import { formatTrackerValue, goalText } from '@/features/trackers/format';
import type { Tracker } from '@/features/trackers/types';

function TrackerCard({ t, today }: { t: Tracker; today: string }) {
  const { colors, spacing } = useTheme();
  const entries = useTrackers((s) => s.entries);
  const toggleDay = useTrackers((s) => s.toggleDay);
  const currency = useFinances((s) => s.currency);
  const todayVal = dayValue(t, entries, today);
  const period = periodValue(t, entries, today);
  const streak = trackerStreak(t, entries, today);
  const met = goalMet(t, period);
  const isCheck = t.type === 'checkbox';
  return (
    <Card onPress={() => router.push(`/trackers/tracker?id=${t.id}`)} accessibilityLabel={`Open ${t.name}`} style={{ gap: spacing.sm }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
        <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: t.color }} />
        <View style={{ flex: 1 }}>
          <AppText variant="bodyStrong">{t.name}</AppText>
          <AppText variant="caption" tone="secondary">
            Today: {isCheck ? (todayVal ? 'Done' : 'Not yet') : formatTrackerValue(t, todayVal, currency)}{streak ? ` · ${streak}-day streak` : ''}
          </AppText>
        </View>
        {isCheck ? (
          <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: !!todayVal }} accessibilityLabel={`${t.name} done today`} onPress={() => toggleDay(t.id, today)} hitSlop={6}
            style={{ width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: todayVal ? t.color : 'transparent', borderWidth: 2, borderColor: todayVal ? t.color : colors.border }}>
            {todayVal ? <Icon name="check" size={20} color={readableOn(t.color)} /> : null}
          </Pressable>
        ) : (
          <IconButton icon="plus" label={`Log ${t.name}`} variant="filled" color={t.color} onPress={() => router.push(`/trackers/entry?tracker=${t.id}`)} />
        )}
      </View>
      {t.goal ? (
        <View style={{ gap: 4 }}>
          <ProgressBar value={Math.min(1, (period ?? 0) / t.goal.target)} color={t.goal.direction === 'atMost' && met === false ? colors.danger : t.color} label={`${t.name} goal progress`} />
          <AppText variant="caption" tone={met === false && t.goal.direction === 'atMost' ? 'danger' : 'tertiary'}>
            {goalText(t, currency)} · {t.goal.period === 'week' ? 'this week' : 'today'}: {formatTrackerValue(isCheck ? { type: 'number', unit: 'days' } : t, period ?? 0, currency)}{met ? ' ✓' : ''}
          </AppText>
        </View>
      ) : null}
    </Card>
  );
}

export default function TrackersOverview() {
  const { spacing } = useTheme();
  const { today } = useNow();
  const trackers = useTrackers((s) => s.trackers);
  const active = trackers.filter((t) => !t.archived);
  const archived = trackers.filter((t) => t.archived);
  return (
    <Screen header={<ScreenHeader largeTitle="Trackers" right={<IconButton icon="plus" label="New tracker" variant="accent" onPress={() => router.push('/trackers/edit')} />} />}>
      {active.length ? (
        <View style={{ gap: spacing.md }}>{active.map((t) => <TrackerCard key={t.id} t={t} today={today} />)}</View>
      ) : (
        <EmptyState icon="sliders" title="Track anything" message="Make a tracker for anything that matters to you — pages read, screen time, tips earned, mood. Choose numbers, time, money, yes/no, ratings or notes." actionLabel="Create a tracker" onAction={() => router.push('/trackers/edit')} />
      )}
      <Button label="Start from a template" icon="layers" variant="secondary" onPress={() => router.push('/templates?kind=trackers')} />
      {archived.length ? (
        <>
          <SectionHeader title="Archived" />
          <ListGroup>{archived.map((t) => <ListRow key={t.id} title={t.name} subtitle="Archived — history kept" onPress={() => router.push(`/trackers/tracker?id=${t.id}`)} />)}</ListGroup>
        </>
      ) : null}
      <AppText variant="caption" tone="tertiary">Trackers are private to this device.</AppText>
      <ComingLater items={['Link a tracker to a habit or goal', 'Tracker reminders (installed app)']} />
    </Screen>
  );
}
