import React, { useState } from 'react';
import { Pressable, View } from 'react-native';
import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { AppText, BarChart, Button, Card, ConfirmDialog, Heatmap, Icon, IconButton, ProgressBar, Screen, ScreenHeader, SectionHeader, Stat } from '@/components';
import { bestStreak, completionRate, currentStreak, describeFrequency, heatmap, isScheduledOn } from '@/features/habits/logic';
import { goalProgress } from '@/features/goals/logic';
import { useGoals, useHabits } from '@/state';
import { useNow } from '@/hooks/useToday';
import { useTheme } from '@/theme/ThemeProvider';
import { addDays, formatTime, WEEKDAY_SHORT, weekday, dayOfMonth } from '@/utilities/dates';
import { readableOn } from '@/theme/color';

export default function HabitDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { colors, spacing, radius } = useTheme();
  const { today } = useNow();
  const habit = useHabits((s) => s.habits.find((h) => h.id === id));
  const days = useHabits((s) => s.completions[String(id)]);
  const setStatus = useHabits((s) => s.setStatus);
  const setArchived = useHabits((s) => s.setArchived);
  const remove = useHabits((s) => s.deleteHabit);
  const goals = useGoals((s) => s.goals).filter((g) => g.measure.type === 'habit' && g.measure.habitId === id);
  const [confirm, setConfirm] = useState(false);
  if (!habit) return <Redirect href="/habits" />;

  const streak = currentStreak(habit, days, today);
  const best = bestStreak(habit, days, today);
  const rate30 = completionRate(habit, days, addDays(today, -29), today);
  const last14 = Array.from({ length: 14 }, (_, i) => addDays(today, i - 13));
  const weekly = Array.from({ length: 8 }, (_, i) => {
    const end = addDays(today, -7 * (7 - i));
    return { label: i === 7 ? 'Now' : `-${7 - i}w`, value: completionRate(habit, days, addDays(end, -6), end), highlight: i === 7 };
  });

  /** Tap cycles: none → done → rest → none. Lets users fix history. */
  const cycle = (d: string) => {
    const s = days?.[d];
    setStatus(habit.id, d, s === undefined ? 'done' : s === 'done' ? 'rest' : null);
  };

  return (
    <Screen header={<ScreenHeader title={habit.name} right={<IconButton icon="edit" label="Edit habit" onPress={() => router.push({ pathname: '/habits/edit', params: { id: habit.id } })} />} />}>
      <View style={{ gap: 4 }}>
        <AppText variant="caption" tone="secondary">
          {describeFrequency(habit.frequency)} · {habit.routine === 'anytime' ? 'Any time' : habit.routine[0].toUpperCase() + habit.routine.slice(1)}
          {habit.reminderMin != null ? ` · Reminder ${formatTime(habit.reminderMin)}` : ''}
        </AppText>
        {habit.archived ? <AppText variant="caption" tone="accent">Archived — not shown on your daily list.</AppText> : null}
      </View>
      <Card style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
        <Stat value={streak} label={habit.frequency.type === 'timesPerWeek' ? 'Week streak' : 'Current streak'} />
        <Stat value={best} label="Best" />
        <Stat value={`${Math.round(rate30 * 100)}%`} label="Last 30 days" />
      </Card>

      <SectionHeader title="Last 14 days" />
      <AppText variant="caption" tone="tertiary">Tap a day to mark it done, a rest day, or clear it.</AppText>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
        {last14.map((d) => {
          const s = days?.[d];
          const sched = isScheduledOn({ ...habit, archived: false }, d);
          const beforeStart = d < habit.startDate;
          return (
            <Pressable key={d} onPress={() => cycle(d)} disabled={beforeStart} accessibilityRole="button" accessibilityState={{ disabled: beforeStart }} accessibilityLabel={`${d}: ${beforeStart ? 'before start date' : s ?? 'not done'}`}
              style={{ width: 42, paddingVertical: 8, alignItems: 'center', gap: 4, borderRadius: radius.md, backgroundColor: s === 'done' ? habit.color : colors.surface, opacity: beforeStart ? 0.25 : sched || s ? 1 : 0.45 }}>
              <AppText variant="caption" style={{ fontSize: 10 }} color={s === 'done' ? readableOn(habit.color) : colors.textTertiary}>{WEEKDAY_SHORT[weekday(d)]}</AppText>
              <AppText variant="bodyStrong" color={s === 'done' ? readableOn(habit.color) : d === today ? colors.accentText : colors.text}>{dayOfMonth(d)}</AppText>
              {s === 'rest' ? <Icon name="minus" size={12} color={colors.textSecondary} /> : <View style={{ height: 12 }} />}
            </Pressable>
          );
        })}
      </View>

      <SectionHeader title="Consistency" />
      <Card>
        <Heatmap cells={heatmap(habit, days, today, 18)} color={habit.color} />
      </Card>

      <SectionHeader title="Weekly completion" />
      <Card><BarChart data={weekly} color={habit.color} /></Card>

      {goals.length ? (
        <>
          <SectionHeader title="Linked goals" />
          {goals.map((g) => {
            const p = goalProgress(g, days);
            return (
              <Card key={g.id} onPress={() => router.push(`/goals/${g.id}`)} accessibilityLabel={g.title} style={{ gap: spacing.sm }}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                  <AppText variant="bodyStrong">{g.title}</AppText>
                  <AppText variant="caption" tone="secondary">{p.label}</AppText>
                </View>
                <ProgressBar value={p.ratio} color={g.color} />
              </Card>
            );
          })}
        </>
      ) : null}

      {habit.notes ? (<><SectionHeader title="Notes" /><AppText tone="secondary">{habit.notes}</AppText></>) : null}

      <View style={{ gap: spacing.sm, marginTop: spacing.md }}>
        <Button label={habit.archived ? 'Restore habit' : 'Archive habit'} variant="secondary" onPress={() => setArchived(habit.id, !habit.archived)} />
        <Button label="Delete habit" variant="danger" onPress={() => setConfirm(true)} />
      </View>
      <ConfirmDialog visible={confirm} title="Delete this habit?" message="All completion history will be permanently deleted. Linked goals will be archived." confirmLabel="Delete" destructive
        onCancel={() => setConfirm(false)} onConfirm={() => { setConfirm(false); remove(habit.id); router.replace('/habits'); }} />
    </Screen>
  );
}
