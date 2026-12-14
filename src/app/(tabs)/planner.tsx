import React, { useState } from 'react';
import { Pressable, View } from 'react-native';
import { router } from 'expo-router';
import { AppText, Button, Card, EmptyState, Icon, IconButton, MonthGrid, MonthNav, Screen, ScreenHeader, SectionHeader, SegmentedControl, Sheet, Stat, WeekStrip } from '@/components';
import { DayAgenda } from '@/features/planner/DayAgenda';
import { computeAvailability, occurrencesOn } from '@/features/planner/logic';
import { usePlanner, usePreferences } from '@/state';
import { useNow } from '@/hooks/useToday';
import { useTheme } from '@/theme/ThemeProvider';
import { addDays, formatDayLong, formatDuration, formatTime, fromDateKey, rangeKeys, toDateKey, weekDays } from '@/utilities/dates';

function TaskList({ date }: { date: string }) {
  const { colors, spacing } = useTheme();
  const { today } = useNow();
  const tasks = usePlanner((s) => s.tasks);
  const toggle = usePlanner((s) => s.toggleTask);
  const list = tasks.filter((t) => t.date === date || (date === today && !t.done && t.date !== null && t.date < today));
  return (
    <View style={{ gap: spacing.sm }}>
      <SectionHeader title="Tasks" actionLabel="Add" onAction={() => router.push({ pathname: '/planner/task', params: { date } })} />
      {list.length === 0 ? <AppText variant="caption" tone="tertiary">No tasks for this day.</AppText> : list.map((t) => (
        <View key={t.id} style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: 40 }}>
          <Pressable onPress={() => toggle(t.id)} accessibilityRole="checkbox" accessibilityState={{ checked: t.done }} accessibilityLabel={`Complete ${t.title}`} hitSlop={8}
            style={{ width: 22, height: 22, borderRadius: 6, borderWidth: t.done ? 0 : 1.5, borderColor: t.priority === 'high' ? colors.warning : colors.textTertiary, backgroundColor: t.done ? colors.accent : 'transparent', alignItems: 'center', justifyContent: 'center' }}>
            {t.done ? <Icon name="check" size={13} color={colors.onAccent} strokeWidth={2.6} /> : null}
          </Pressable>
          <Pressable style={{ flex: 1 }} onPress={() => router.push({ pathname: '/planner/task', params: { id: t.id } })} accessibilityRole="button" accessibilityLabel={`Edit ${t.title}`}>
            <AppText tone={t.done ? 'tertiary' : 'primary'} style={{ textDecorationLine: t.done ? 'line-through' : 'none' }}>{t.title}</AppText>
            {t.date && t.date < date && !t.done ? <AppText variant="caption" tone="danger">Overdue</AppText> : null}
          </Pressable>
          {t.estimateMin ? <AppText variant="caption" tone="tertiary">{formatDuration(t.estimateMin)}</AppText> : null}
        </View>
      ))}
    </View>
  );
}

export default function Planner() {
  const { spacing } = useTheme();
  const { today, minutes } = useNow();
  const enabled = usePreferences((s) => s.enabledFeatures.includes('calendar'));
  const toggleFeature = usePreferences((s) => s.toggleFeature);
  const prefs = usePreferences((s) => s.schedule);
  const events = usePlanner((s) => s.events);
  const [view, setView] = useState<'day' | 'month'>('day');
  const [date, setDate] = useState(today);
  const [month, setMonth] = useState(today);
  const [addOpen, setAddOpen] = useState(false);

  if (!enabled)
    return (
      <Screen tabBarSpace header={<ScreenHeader back={false} largeTitle="Planner" />}>
        <EmptyState icon="calendar" title="Calendar is turned off" message="Turn it on to plan your days, keep a timetable and see your real free time." actionLabel="Turn on Calendar" onAction={() => toggleFeature('calendar')} />
      </Screen>
    );

  const a = computeAvailability(events, date, prefs, date === today ? minutes : undefined);
  const busyMin = a.occurrences.reduce((s, o) => s + (o.end - o.start), 0);
  const marksFor = (days: string[]) => Object.fromEntries(days.map((d) => [d, occurrencesOn(events, d).length]));
  const monthStart = toDateKey(new Date(fromDateKey(month).getFullYear(), fromDateKey(month).getMonth(), 1));
  const monthMarks = marksFor(rangeKeys(addDays(monthStart, -7), addDays(monthStart, 42)));

  return (
    <Screen tabBarSpace header={<ScreenHeader back={false} largeTitle="Planner" right={<><IconButton icon="settings" label="Availability settings" onPress={() => router.push('/settings/schedule')} /><IconButton icon="plus" label="Add" variant="accent" onPress={() => setAddOpen(true)} /></>} />}>
      <SegmentedControl value={view} onChange={setView} options={[{ value: 'day', label: 'Day' }, { value: 'month', label: 'Month' }]} />
      {view === 'day' ? (
        <>
          <WeekStrip selected={date} onSelect={setDate} marks={marksFor(weekDays(date))} />
          <View style={{ flexDirection: 'row', alignItems: 'center' }}>
            <AppText variant="heading" style={{ flex: 1 }}>{date === today ? 'Today' : formatDayLong(date)}</AppText>
            {date !== today ? <AppText variant="caption" tone="accent" onPress={() => setDate(today)} accessibilityRole="button">Today</AppText> : null}
          </View>
          <Card style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
            <Stat value={formatDuration(a.totalFreeMin)} label={date === today ? 'Free time left' : 'Free time'} />
            <Stat value={formatDuration(busyMin)} label="Committed" />
            <Stat value={a.occurrences.length} label="Events" />
          </Card>
          {a.conflicts.length ? (
            <Card style={{ flexDirection: 'row', gap: spacing.md, alignItems: 'center' }}>
              <Icon name="warning" size={18} />
              <AppText variant="caption" tone="secondary" style={{ flex: 1 }}>
                {a.conflicts.map((c) => `${c.a.event.title} overlaps ${c.b.event.title} (${formatTime(Math.max(c.a.start, c.b.start))}–${formatTime(Math.min(c.a.end, c.b.end))})`).join('\n')}
              </AppText>
            </Card>
          ) : null}
          <DayAgenda date={date} availability={a} />
          <AppText variant="caption" tone="tertiary">Free time counts your waking hours ({formatTime(prefs.wake)}–{formatTime(prefs.sleepStart)}), travel buffers{prefs.meals.length ? ', meals' : ''}, and only gaps of {prefs.minSlotMin}+ minutes.</AppText>
          <TaskList date={date} />
        </>
      ) : (
        <>
          <MonthNav month={month} onChange={setMonth} />
          <MonthGrid month={month} selected={date} onSelect={setDate} marks={monthMarks} />
          <SectionHeader title={formatDayLong(date)} actionLabel="Open day" onAction={() => setView('day')} />
          {occurrencesOn(events, date).length === 0 ? <AppText variant="caption" tone="tertiary">Nothing scheduled.</AppText> : occurrencesOn(events, date).map((o) => (
            <Card key={o.event.id} onPress={() => router.push({ pathname: '/planner/event', params: { id: o.event.id, date } })} accessibilityLabel={o.event.title} padding={spacing.md}>
              <AppText variant="bodyStrong">{o.event.title}</AppText>
              <AppText variant="caption" tone="secondary">{formatTime(o.start)}–{formatTime(o.end)}</AppText>
            </Card>
          ))}
          <TaskList date={date} />
        </>
      )}
      <Sheet visible={addOpen} onClose={() => setAddOpen(false)} title="Add to planner">
        <Button label="Event or commitment" icon="calendar" variant="secondary" onPress={() => { setAddOpen(false); router.push({ pathname: '/planner/event', params: { date } }); }} />
        <Button label="Recurring timetable block" icon="repeat" variant="secondary" onPress={() => { setAddOpen(false); router.push({ pathname: '/planner/event', params: { date, weekly: '1' } }); }} />
        <Button label="Task" icon="tasks" variant="secondary" onPress={() => { setAddOpen(false); router.push({ pathname: '/planner/task', params: { date } }); }} />
      </Sheet>
    </Screen>
  );
}
