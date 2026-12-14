import React from 'react';
import { View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { AppText, BarChart, Button, Card, EmptyState, IconButton, ListGroup, ListRow, Screen, ScreenHeader, SectionHeader, StatsCard } from '@/components';
import { useFinances, useTrackers } from '@/state';
import { useNow } from '@/hooks/useToday';
import { useTheme } from '@/theme/ThemeProvider';
import { dayValue, goalMet, periodValue, series, trackerStats, trackerStreak } from '@/features/trackers/logic';
import { formatTrackerValue, goalText } from '@/features/trackers/format';
import { formatDayShort, WEEKDAY_LETTER, weekday } from '@/utilities/dates';

export default function TrackerDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { spacing } = useTheme();
  const { today } = useNow();
  const t = useTrackers((s) => s.trackers.find((x) => x.id === id));
  const all = useTrackers((s) => s.entries);
  const toggleDay = useTrackers((s) => s.toggleDay);
  const currency = useFinances((s) => s.currency);
  if (!t) {
    return <Screen header={<ScreenHeader title="Tracker" />}><EmptyState icon="sliders" title="Tracker not found" message="It may have been deleted." actionLabel="Back to trackers" onAction={() => router.replace('/trackers')} /></Screen>;
  }
  const entries = all.filter((e) => e.trackerId === t.id);
  const stats = trackerStats(t, all);
  const s14 = series(t, all, today, 14);
  const max = Math.max(1, ...s14.map((d) => d.value ?? 0), t.goal?.period === 'day' ? t.goal.target : 0);
  const period = periodValue(t, all, today);
  const met = goalMet(t, period);
  const fmt = (v: number | null) => formatTrackerValue(t, v, currency);
  const history = [...entries].sort((a, b) => (a.date === b.date ? (a.createdAt < b.createdAt ? 1 : -1) : a.date < b.date ? 1 : -1)).slice(0, 30);
  const isCheck = t.type === 'checkbox';
  const isText = t.type === 'text';
  const doneToday = dayValue(t, all, today) !== null;

  return (
    <Screen header={<ScreenHeader title={t.name} right={<IconButton icon="edit" label="Edit tracker" onPress={() => router.push(`/trackers/edit?id=${t.id}`)} />} />}>
      {isCheck ? (
        <Button label={doneToday ? 'Done today ✓ — tap to undo' : 'Mark today as done'} variant={doneToday ? 'secondary' : 'primary'} onPress={() => toggleDay(t.id, today)} />
      ) : (
        <Button label={isText ? 'Add a note' : 'Log a value'} icon="plus" onPress={() => router.push(`/trackers/entry?tracker=${t.id}`)} />
      )}
      {t.goal ? (
        <Card style={{ gap: 4 }}>
          <AppText variant="label" tone="secondary">Goal · {goalText(t, currency)}</AppText>
          <AppText variant="title">{formatTrackerValue(isCheck ? { type: 'number', unit: 'days' } : t, period ?? 0, currency)} <AppText tone="secondary">{t.goal.period === 'week' ? 'this week' : 'today'}</AppText></AppText>
          <AppText variant="caption" tone={met ? 'accent' : 'secondary'}>{met ? 'Goal met' : t.goal.direction === 'atMost' ? (met === false ? 'Over your limit' : 'Within your limit') : 'Not reached yet'}</AppText>
        </Card>
      ) : null}
      {entries.length ? (
        <>
          <StatsCard items={[
            { value: String(trackerStreak(t, all, today)), label: t.goal?.period === 'day' ? 'Goal streak' : 'Day streak' },
            { value: String(stats.daysLogged), label: 'Days logged' },
            { value: isCheck || isText ? fmt(stats.total) : fmt(stats.average), label: isCheck || isText ? 'Total' : 'Daily average' },
          ]} />
          {!isText ? (
            <Card style={{ gap: spacing.md }}>
              <AppText variant="label" tone="secondary">Last 14 days{!isCheck && stats.best !== null ? ` · best ${fmt(stats.best)}` : ''}</AppText>
              <BarChart color={t.color} data={s14.map((d) => ({ label: WEEKDAY_LETTER[weekday(d.date)], value: (d.value ?? 0) / max, highlight: d.date === today }))} />
            </Card>
          ) : null}
          <SectionHeader title="History" />
          <ListGroup>
            {history.map((e) => (
              <ListRow key={e.id} title={isText ? (e.text ?? '') : isCheck ? 'Done' : fmt(e.value)} subtitle={[formatDayShort(e.date), !isText ? e.text : null].filter(Boolean).join(' · ')} onPress={() => router.push(`/trackers/entry?id=${e.id}`)} />
            ))}
          </ListGroup>
        </>
      ) : (
        <EmptyState icon="sliders" title="Nothing logged yet" message="Your first entry starts the history, chart and streak." />
      )}
    </Screen>
  );
}
