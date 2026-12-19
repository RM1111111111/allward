/**
 * Dashboard widgets. Every number shown is computed from the user's stored
 * records — no placeholder statistics. Each widget has an empty state.
 */
import React from 'react';
import { Pressable, View } from 'react-native';
import { router } from 'expo-router';
import { AppText, Card, Icon, ProgressBar, ProgressRing } from '@/components';
import { useTheme } from '@/theme/ThemeProvider';
import { useGoals, useHabits, usePlanner, usePreferences } from '@/state';
import { useNow } from '@/hooks/useToday';
import { currentStreak, daySummary, isDueOn } from '@/features/habits/logic';
import { goalProgress, deadlineLabel } from '@/features/goals/logic';
import { computeAvailability, occurrencesOn } from '@/features/planner/logic';
import { CATEGORY_META } from '@/features/planner/types';
import { addDays, formatDayShort, formatDuration, formatTime, WEEKDAY_LETTER, weekDays, weekday, dayOfMonth } from '@/utilities/dates';
import type { WidgetId, WidgetSize } from './widgets';
import { FeatureWidget } from './FeatureWidgets';

function WidgetCard({ title, icon, onPress, children, size = 'small' }: { title: string; icon: Parameters<typeof Icon>[0]['name']; onPress?: () => void; children: React.ReactNode; size?: WidgetSize }) {
  const { colors, spacing } = useTheme();
  return (
    <Card onPress={onPress} accessibilityLabel={title} style={{ flex: 1, gap: spacing.md, minHeight: size === 'small' ? 150 : undefined }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
        <Icon name={icon} size={14} color={colors.textSecondary} />
        <AppText variant="label" tone="secondary" style={{ flex: 1 }} numberOfLines={1}>{title}</AppText>
        {onPress ? <Icon name="chevronRight" size={14} color={colors.textTertiary} /> : null}
      </View>
      {children}
    </Card>
  );
}

function TodayWidget({ size }: { size: WidgetSize }) {
  const { today } = useNow();
  const { colors, spacing, typography } = useTheme();
  const habits = useHabits((s) => s.habits);
  const completions = useHabits((s) => s.completions);
  const toggle = useHabits((s) => s.toggleDone);
  const sum = daySummary(habits, completions, today);
  const due = habits.filter((h) => isDueOn(h, completions[h.id], today) && completions[h.id]?.[today] !== 'rest');
  const remaining = due.filter((h) => completions[h.id]?.[today] !== 'done');

  if (habits.filter((h) => !h.archived).length === 0)
    return (
      <WidgetCard size={size} title="Today" icon="circleCheck" onPress={() => router.push('/habits/edit')}>
        <AppText tone="secondary" variant="caption">No habits yet.</AppText>
        <AppText tone="accent" variant="bodyStrong">Create your first habit</AppText>
      </WidgetCard>
    );

  return (
    <WidgetCard size={size} title="Today" icon="circleCheck" onPress={() => router.push('/habits')}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.lg }}>
        <ProgressRing value={sum.ratio} size={size === 'large' ? 92 : 76} stroke={7} label={`${sum.done} of ${sum.due} habits done`}>
          <AppText style={{ ...typography.heading, fontFamily: 'Inter_300Light', fontSize: 22 }}>{sum.due ? Math.round(sum.ratio * 100) : 0}%</AppText>
        </ProgressRing>
        {size === 'large' ? (
          <View style={{ flex: 1, gap: spacing.sm }}>
            <AppText variant="caption" tone="secondary">{sum.done} of {sum.due} habits</AppText>
            {remaining.slice(0, 3).map((h) => (
              <Pressable key={h.id} onPress={() => toggle(h.id, today)} accessibilityRole="checkbox" accessibilityState={{ checked: false }} accessibilityLabel={`Complete ${h.name}`} style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
                <View style={{ width: 18, height: 18, borderRadius: 9, borderWidth: 1.5, borderColor: h.color }} />
                <AppText numberOfLines={1} style={{ flex: 1 }}>{h.name}</AppText>
              </Pressable>
            ))}
            {remaining.length === 0 && sum.due > 0 ? <AppText tone="accent" variant="bodyStrong">All done today</AppText> : null}
          </View>
        ) : null}
      </View>
      {size === 'small' ? <AppText variant="caption" tone="secondary">{sum.due === 0 ? 'Nothing due today' : `${sum.done} of ${sum.due} habits`}</AppText> : null}
      {sum.due > 0 && sum.done === sum.due && size === 'small' ? <View style={{ position: 'absolute', top: 14, right: 14, width: 8, height: 8, borderRadius: 4, backgroundColor: colors.accent }} /> : null}
    </WidgetCard>
  );
}

function FreeTimeWidget({ size }: { size: WidgetSize }) {
  const { today, minutes } = useNow();
  const { colors, spacing, typography } = useTheme();
  const events = usePlanner((s) => s.events);
  const prefs = usePreferences((s) => s.schedule);
  const a = computeAvailability(events, today, prefs, minutes);
  const next = a.free[0];
  const win = a.window;
  return (
    <WidgetCard size={size} title="Free time" icon="hourglass" onPress={() => router.push('/planner')}>
      <AppText style={size === 'large' ? typography.stat : { ...typography.stat, fontSize: 34, lineHeight: 38 }}>{formatDuration(a.totalFreeMin)}</AppText>
      <AppText variant="caption" tone="secondary">
        {next ? (next.start <= minutes ? `Free now until ${formatTime(next.end)}` : `Next: ${formatTime(next.start)}–${formatTime(next.end)}`) : 'No free gaps left today'}
      </AppText>
      {a.conflicts.length ? <AppText variant="caption" tone="danger">{a.conflicts.length} schedule conflict{a.conflicts.length > 1 ? 's' : ''}</AppText> : null}
      {size === 'large' ? (
        <View style={{ height: 10, borderRadius: 5, backgroundColor: colors.track, overflow: 'hidden', marginTop: spacing.xs }} accessibilityLabel="Day timeline: free time highlighted">
          {a.free.map((f, i) => (
            <View key={i} style={{ position: 'absolute', top: 0, bottom: 0, left: `${((f.start - win.start) / (win.end - win.start)) * 100}%`, width: `${((f.end - f.start) / (win.end - win.start)) * 100}%`, backgroundColor: colors.accent, borderRadius: 5 }} />
          ))}
        </View>
      ) : null}
    </WidgetCard>
  );
}

function WeekWidget() {
  const { today } = useNow();
  const { colors, radius, spacing } = useTheme();
  const events = usePlanner((s) => s.events);
  const habits = useHabits((s) => s.habits);
  const completions = useHabits((s) => s.completions);
  const enabled = usePreferences((s) => s.enabledFeatures);
  return (
    <WidgetCard size="large" title="This week" icon="calendarDays" onPress={() => router.push('/planner')}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
        {weekDays(today).map((d) => {
          const isToday = d === today;
          const count = occurrencesOn(events, d).length;
          const hs = enabled.includes('habits') ? daySummary(habits, completions, d) : null;
          return (
            <View key={d} style={{ alignItems: 'center', gap: 6, width: 40, paddingVertical: 8, borderRadius: radius.md, backgroundColor: isToday ? colors.accentSoft : 'transparent' }} accessible accessibilityLabel={`${d}: ${count} events`}>
              <AppText variant="caption" tone="tertiary" style={{ fontSize: 11 }}>{WEEKDAY_LETTER[weekday(d)]}</AppText>
              <AppText variant="bodyStrong" color={isToday ? colors.accentText : colors.text}>{dayOfMonth(d)}</AppText>
              <View style={{ flexDirection: 'row', gap: 2, height: 5 }}>
                {Array.from({ length: Math.min(count, 3) }, (_, i) => <View key={i} style={{ width: 5, height: 5, borderRadius: 3, backgroundColor: colors.textSecondary }} />)}
              </View>
              {hs ? <View style={{ width: 20, height: 3, borderRadius: 2, backgroundColor: colors.track, overflow: 'hidden' }}><View style={{ width: `${hs.ratio * 100}%`, height: 3, backgroundColor: colors.accent }} /></View> : null}
            </View>
          );
        })}
      </View>
      <View style={{ flexDirection: 'row', gap: spacing.lg }}>
        <AppText variant="caption" tone="tertiary">● events</AppText>
        {enabled.includes('habits') ? <AppText variant="caption" tone="tertiary">▬ habits done</AppText> : null}
      </View>
    </WidgetCard>
  );
}

function UpcomingWidget({ size }: { size: WidgetSize }) {
  const { today, minutes } = useNow();
  const { spacing } = useTheme();
  const events = usePlanner((s) => s.events);
  const items: { key: string; title: string; when: string; color: string; date: string }[] = [];
  for (let i = 0; i < 8 && items.length < (size === 'large' ? 3 : 2); i++) {
    const d = addDays(today, i);
    for (const o of occurrencesOn(events, d)) {
      if (i === 0 && o.end <= minutes) continue;
      items.push({ key: `${o.event.id}-${d}`, title: o.event.title, color: CATEGORY_META[o.event.category].color, date: d, when: `${i === 0 ? 'Today' : i === 1 ? 'Tomorrow' : formatDayShort(d)} · ${formatTime(o.start)}` });
      if (items.length >= (size === 'large' ? 3 : 2)) break;
    }
  }
  return (
    <WidgetCard size={size} title="Up next" icon="clock" onPress={() => router.push('/planner')}>
      {items.length === 0 ? (
        <Pressable onPress={() => router.push('/planner/event')} accessibilityRole="button">
          <AppText variant="caption" tone="secondary">Nothing scheduled in the next week.</AppText>
          <AppText tone="accent" variant="bodyStrong" style={{ marginTop: 4 }}>Add an event</AppText>
        </Pressable>
      ) : (
        items.map((it) => (
          <View key={it.key} style={{ flexDirection: 'row', gap: spacing.md, alignItems: 'center' }}>
            <View style={{ width: 3, alignSelf: 'stretch', borderRadius: 2, backgroundColor: it.color }} />
            <View style={{ flex: 1 }}>
              <AppText variant="bodyStrong" numberOfLines={1}>{it.title}</AppText>
              <AppText variant="caption" tone="secondary">{it.when}</AppText>
            </View>
          </View>
        ))
      )}
    </WidgetCard>
  );
}

function TasksWidget({ size }: { size: WidgetSize }) {
  const { today } = useNow();
  const { colors, spacing } = useTheme();
  const tasks = usePlanner((s) => s.tasks);
  const toggle = usePlanner((s) => s.toggleTask);
  const relevant = tasks
    .filter((t) => (t.date === today) || (!t.done && t.date !== null && t.date < today))
    .sort((a, b) => Number(a.done) - Number(b.done) || (b.priority === 'high' ? 1 : 0) - (a.priority === 'high' ? 1 : 0));
  const done = relevant.filter((t) => t.done).length;
  return (
    <WidgetCard size={size} title={`Tasks · ${done}/${relevant.length}`} icon="tasks" onPress={() => router.push('/planner')}>
      {relevant.length === 0 ? (
        <Pressable onPress={() => router.push({ pathname: '/planner/task', params: { date: today } })} accessibilityRole="button">
          <AppText variant="caption" tone="secondary">No tasks for today.</AppText>
          <AppText tone="accent" variant="bodyStrong" style={{ marginTop: 4 }}>Add a task</AppText>
        </Pressable>
      ) : (
        relevant.slice(0, size === 'large' ? 4 : 2).map((t) => (
          <Pressable key={t.id} onPress={() => toggle(t.id)} accessibilityRole="checkbox" accessibilityState={{ checked: t.done }} accessibilityLabel={t.title} style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
            <View style={{ width: 20, height: 20, borderRadius: 6, borderWidth: t.done ? 0 : 1.5, borderColor: colors.textTertiary, backgroundColor: t.done ? colors.accent : 'transparent', alignItems: 'center', justifyContent: 'center' }}>
              {t.done ? <Icon name="check" size={13} color={colors.onAccent} strokeWidth={2.6} /> : null}
            </View>
            <AppText numberOfLines={1} style={{ flex: 1, textDecorationLine: t.done ? 'line-through' : 'none' }} tone={t.done ? 'tertiary' : 'primary'}>{t.title}</AppText>
            {t.date && t.date < today && !t.done ? <AppText variant="caption" tone="danger">Overdue</AppText> : null}
          </Pressable>
        ))
      )}
    </WidgetCard>
  );
}

function HabitsWidget({ size }: { size: WidgetSize }) {
  const { today } = useNow();
  const { typography, spacing } = useTheme();
  const habits = useHabits((s) => s.habits).filter((h) => !h.archived);
  const completions = useHabits((s) => s.completions);
  const streaks = habits.map((h) => ({ h, s: currentStreak(h, completions[h.id], today) })).sort((a, b) => b.s - a.s);
  const top = streaks[0];
  return (
    <WidgetCard size={size} title="Streaks" icon="flame" onPress={() => router.push('/habits')}>
      {habits.length === 0 ? (
        <AppText variant="caption" tone="secondary">Streaks appear once you track a habit.</AppText>
      ) : size === 'small' ? (
        <>
          <AppText style={{ ...typography.stat, fontSize: 34, lineHeight: 38 }}>{top.s}</AppText>
          <AppText variant="caption" tone="secondary" numberOfLines={1}>Best current · {top.h.name}</AppText>
        </>
      ) : (
        streaks.slice(0, 3).map(({ h, s }) => (
          <View key={h.id} style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
            <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: h.color }} />
            <AppText style={{ flex: 1 }} numberOfLines={1}>{h.name}</AppText>
            <AppText variant="bodyStrong">{s}</AppText>
            <Icon name="flame" size={14} />
          </View>
        ))
      )}
    </WidgetCard>
  );
}

function GoalsWidget({ size }: { size: WidgetSize }) {
  const { today } = useNow();
  const { spacing, typography } = useTheme();
  const goals = useGoals((s) => s.goals).filter((g) => !g.archived && !g.completedAt);
  const completions = useHabits((s) => s.completions);
  const withP = goals.map((g) => ({ g, p: goalProgress(g, g.measure.type === 'habit' ? completions[g.measure.habitId] : undefined) }));
  if (goals.length === 0)
    return (
      <WidgetCard size={size} title="Goals" icon="target" onPress={() => router.push('/goals/edit')}>
        <AppText variant="caption" tone="secondary">No active goals.</AppText>
        <AppText tone="accent" variant="bodyStrong">Set a goal</AppText>
      </WidgetCard>
    );
  if (size === 'small') {
    const avg = withP.reduce((s, x) => s + x.p.ratio, 0) / withP.length;
    return (
      <WidgetCard size={size} title="Goals" icon="target" onPress={() => router.push('/goals')}>
        <AppText style={{ ...typography.stat, fontSize: 34, lineHeight: 38 }}>{Math.round(avg * 100)}%</AppText>
        <AppText variant="caption" tone="secondary">Average across {goals.length} active</AppText>
      </WidgetCard>
    );
  }
  return (
    <WidgetCard size={size} title="Goals" icon="target" onPress={() => router.push('/goals')}>
      {withP.slice(0, 3).map(({ g, p }) => (
        <Pressable key={g.id} onPress={() => router.push(`/goals/${g.id}`)} accessibilityRole="button" accessibilityLabel={`${g.title}, ${Math.round(p.ratio * 100)} percent`} style={{ gap: spacing.xs + 2 }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
            <AppText variant="bodyStrong" numberOfLines={1} style={{ flex: 1 }}>{g.title}</AppText>
            <AppText variant="caption" tone="secondary">{deadlineLabel(g, today) ?? `${Math.round(p.ratio * 100)}%`}</AppText>
          </View>
          <ProgressBar value={p.ratio} color={g.color} label={g.title} />
        </Pressable>
      ))}
    </WidgetCard>
  );
}

export function WidgetView({ id, size }: { id: WidgetId; size: WidgetSize }) {
  switch (id) {
    case 'today': return <TodayWidget size={size} />;
    case 'freeTime': return <FreeTimeWidget size={size} />;
    case 'week': return <WeekWidget />;
    case 'upcoming': return <UpcomingWidget size={size} />;
    case 'tasks': return <TasksWidget size={size} />;
    case 'habits': return <HabitsWidget size={size} />;
    case 'goals': return <GoalsWidget size={size} />;
    default: return <FeatureWidget id={id} size={size} />;
  }
}
