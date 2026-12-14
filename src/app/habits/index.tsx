import React, { useState } from 'react';
import { View } from 'react-native';
import { router } from 'expo-router';
import { AppText, Card, EmptyState, IconButton, ProgressRing, Screen, ScreenHeader, SectionHeader, SegmentedControl, WeekStrip } from '@/components';
import { HabitRow } from '@/features/habits/HabitRow';
import { completionRate, currentStreak, daySummary, describeFrequency, isDueOn } from '@/features/habits/logic';
import type { Routine } from '@/features/habits/types';
import { useHabits } from '@/state';
import { useNow } from '@/hooks/useToday';
import { useTheme } from '@/theme/ThemeProvider';
import { addDays, formatDayLong, weekDays } from '@/utilities/dates';

const ROUTINES: { key: Routine; label: string }[] = [
  { key: 'morning', label: 'Morning' },
  { key: 'afternoon', label: 'Afternoon' },
  { key: 'evening', label: 'Evening' },
  { key: 'anytime', label: 'Any time' },
];

export default function HabitsOverview() {
  const { spacing, typography } = useTheme();
  const { today } = useNow();
  const [view, setView] = useState<'day' | 'all'>('day');
  const [date, setDate] = useState(today);
  const habits = useHabits((s) => s.habits);
  const completions = useHabits((s) => s.completions);
  const toggle = useHabits((s) => s.toggleDone);
  const active = habits.filter((h) => !h.archived);
  const archived = habits.filter((h) => h.archived);
  const sum = daySummary(habits, completions, date);
  const due = active.filter((h) => isDueOn(h, completions[h.id], date) || completions[h.id]?.[date]);
  const isFuture = date > today;
  const marks = Object.fromEntries(weekDays(date).map((d) => [d, daySummary(habits, completions, d).done]));

  return (
    <Screen header={<ScreenHeader largeTitle="Habits" right={<IconButton icon="plus" label="New habit" variant="accent" onPress={() => router.push('/habits/edit')} />} />}>
      {active.length === 0 && archived.length === 0 ? (
        <EmptyState icon="repeat" title="Build your first habit" message="Small, repeated actions compound. Start with one you can do every day." actionLabel="New habit" onAction={() => router.push('/habits/edit')} />
      ) : (
        <>
          <SegmentedControl value={view} onChange={setView} options={[{ value: 'day', label: 'Day' }, { value: 'all', label: 'All habits' }]} />
          {view === 'day' ? (
            <>
              <WeekStrip selected={date} onSelect={setDate} marks={marks} />
              <Card style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.lg }}>
                <ProgressRing value={sum.ratio} size={72} stroke={7} label={`${sum.done} of ${sum.due} done`}>
                  <AppText variant="bodyStrong">{sum.done}/{sum.due}</AppText>
                </ProgressRing>
                <View style={{ flex: 1 }}>
                  <AppText variant="bodyStrong">{date === today ? 'Today' : formatDayLong(date)}</AppText>
                  <AppText variant="caption" tone="secondary">
                    {isFuture ? 'You can’t complete future days.' : sum.due === 0 ? 'Nothing scheduled.' : sum.done === sum.due ? 'Everything done. Nice work.' : `${sum.due - sum.done} to go`}
                  </AppText>
                </View>
                {date !== today ? <AppText variant="caption" tone="accent" onPress={() => setDate(today)} accessibilityRole="button">Today</AppText> : null}
              </Card>
              {ROUTINES.map((r) => {
                const list = due.filter((h) => h.routine === r.key);
                if (!list.length) return null;
                return (
                  <View key={r.key} style={{ gap: spacing.sm }}>
                    <SectionHeader title={r.label} />
                    {list.map((h) => (
                      <HabitRow key={h.id} habit={h} status={completions[h.id]?.[date]} streak={currentStreak(h, completions[h.id], today)} subtitle={describeFrequency(h.frequency)} onToggle={() => !isFuture && toggle(h.id, date)} />
                    ))}
                  </View>
                );
              })}
              {due.length === 0 ? <AppText tone="secondary" align="center">No habits scheduled for this day.</AppText> : null}
            </>
          ) : (
            <>
              {active.map((h) => {
                const rate = completionRate(h, completions[h.id], addDays(today, -29), today);
                return (
                  <Card key={h.id} onPress={() => router.push(`/habits/${h.id}`)} accessibilityLabel={h.name} style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
                    <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: h.color }} />
                    <View style={{ flex: 1 }}>
                      <AppText variant="bodyStrong">{h.name}</AppText>
                      <AppText variant="caption" tone="secondary">{describeFrequency(h.frequency)} · {Math.round(rate * 100)}% last 30 days</AppText>
                    </View>
                    <View style={{ alignItems: 'flex-end' }}>
                      <AppText style={{ ...typography.heading, fontFamily: 'Inter_300Light' }}>{currentStreak(h, completions[h.id], today)}</AppText>
                      <AppText variant="caption" tone="tertiary">streak</AppText>
                    </View>
                  </Card>
                );
              })}
              {archived.length ? (
                <>
                  <SectionHeader title="Archived" />
                  {archived.map((h) => (
                    <Card key={h.id} onPress={() => router.push(`/habits/${h.id}`)} accessibilityLabel={`${h.name}, archived`}>
                      <AppText tone="secondary">{h.name}</AppText>
                    </Card>
                  ))}
                </>
              ) : null}
            </>
          )}
        </>
      )}
    </Screen>
  );
}
