import React, { useState } from 'react';
import { Pressable, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { AppText, BarChart, Button, Card, ConfirmDialog, DateField, EmptyState, Icon, IconButton, ListGroup, ListRow, ProgressRow, Screen, ScreenHeader, SectionHeader, StatsCard, TextField } from '@/components';
import { useBusiness, useFinances } from '@/state';
import { useNow } from '@/hooks/useToday';
import { useTicker } from '@/hooks/useTicker';
import { useTheme } from '@/theme/ThemeProvider';
import { milestoneProgress, minutesWorked, openMilestones, profitPerHour, profitSeries, projectTotals } from '@/features/business/logic';
import { countdownLabel } from '@/features/study/logic';
import { endOfMonth, formatDayShort, formatDuration, formatMonthShort, startOfMonth } from '@/utilities/dates';
import { elapsedMs, formatClock } from '@/utilities/timer';
import { formatMoney, formatPercent } from '@/utilities/format';
import { byDateDesc } from '@/state/helpers';

export default function ProjectDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { colors, spacing, radius } = useTheme();
  const { today } = useNow();
  const project = useBusiness((s) => s.projects.find((p) => p.id === id));
  const { entries, milestones, sessions, active } = useBusiness();
  const b = useBusiness.getState();
  const currency = useFinances((s) => s.currency);
  const running = active?.projectId === id;
  const now = useTicker(running && active!.timer.pausedAt === null);
  const [title, setTitle] = useState('');
  const [due, setDue] = useState<string | null>(null);
  const [confirmSwitch, setConfirmSwitch] = useState(false);
  if (!project) return <Screen header={<ScreenHeader title="Project" />}><EmptyState icon="briefcase" title="Project not found" actionLabel="Back to Business" onAction={() => router.replace('/business')} /></Screen>;

  const m = (c: number, compact = true) => formatMoney(c / 100, currency, compact);
  const all = projectTotals(entries, project.id);
  const thisMonth = projectTotals(entries, project.id, startOfMonth(today), endOfMonth(today));
  const mins = minutesWorked(sessions, project.id);
  const pph = profitPerHour(all.profit, mins);
  const series = profitSeries(entries, today, project.id, 6);
  const maxS = Math.max(1, ...series.map((x) => Math.abs(x.profit)));
  const ms = milestones.filter((x) => x.projectId === project.id);
  const prog = milestoneProgress(ms);
  const done = ms.filter((x) => x.doneAt);
  const projEntries = entries.filter((e) => e.projectId === project.id).sort(byDateDesc((e) => e.date + e.createdAt)).slice(0, 10);
  const projSessions = sessions.filter((s) => s.projectId === project.id).sort(byDateDesc((s) => s.date + s.createdAt)).slice(0, 5);

  return (
    <Screen header={<ScreenHeader title={project.name} subtitle={project.status === 'active' ? undefined : project.status === 'paused' ? 'Paused' : 'Closed'} right={<IconButton icon="edit" label="Edit project" onPress={() => router.push(`/business/project-edit?id=${project.id}`)} />} />}>
      {project.description ? <AppText tone="secondary">{project.description}</AppText> : null}
      <StatsCard items={[{ value: m(all.revenue), label: 'Revenue' }, { value: m(all.expenses), label: 'Expenses' }, { value: m(all.profit), label: 'Profit' }]} />
      <AppText variant="caption" tone="secondary">
        All time{all.margin !== null ? ` · ${formatPercent(all.margin)} margin` : ''}{mins ? ` · ${formatDuration(mins)} worked` : ''}{pph !== null ? ` · ${m(pph)} profit per hour` : ''}
      </AppText>
      {project.monthlyRevenueGoalCents ? (
        <Card><ProgressRow label="Revenue this month" ratio={thisMonth.revenue / project.monthlyRevenueGoalCents} color={project.color} overColor={project.color} detail={`${m(thisMonth.revenue)} of ${m(project.monthlyRevenueGoalCents)}`} /></Card>
      ) : null}

      <View style={{ flexDirection: 'row', gap: spacing.sm }}>
        <View style={{ flex: 1 }}><Button label="Revenue" icon="plus" size="md" variant="secondary" onPress={() => router.push(`/business/entry?project=${project.id}&kind=revenue`)} /></View>
        <View style={{ flex: 1 }}><Button label="Expense" icon="minus" size="md" variant="secondary" onPress={() => router.push(`/business/entry?project=${project.id}&kind=expense`)} /></View>
      </View>

      <Card style={{ gap: spacing.md }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
          <Icon name="timer" size={20} color={running ? colors.accentText : colors.textSecondary} />
          <AppText variant="bodyStrong" style={{ flex: 1 }}>{running ? (active!.timer.pausedAt ? 'Paused' : 'Working') : 'Work timer'}</AppText>
          {running ? <AppText variant="title">{formatClock(elapsedMs(active!.timer, now))}</AppText> : null}
        </View>
        {running ? (
          <View style={{ flexDirection: 'row', gap: spacing.sm }}>
            <View style={{ flex: 1 }}><Button label={active!.timer.pausedAt ? 'Resume' : 'Pause'} icon={active!.timer.pausedAt ? 'play' : 'pause'} size="md" variant="secondary" onPress={() => (active!.timer.pausedAt ? b.resumeWork() : b.pauseWork())} /></View>
            <View style={{ flex: 1 }}><Button label="Stop & save" icon="stop" size="md" onPress={() => b.stopWork()} /></View>
          </View>
        ) : (
          <View style={{ flexDirection: 'row', gap: spacing.sm }}>
            <View style={{ flex: 1 }}><Button label="Start timer" icon="play" size="md" onPress={() => (active ? setConfirmSwitch(true) : b.startWork(project.id))} /></View>
            <View style={{ flex: 1 }}><Button label="Log time" icon="plus" size="md" variant="secondary" onPress={() => router.push(`/business/session?project=${project.id}`)} /></View>
          </View>
        )}
        {running ? <AppText variant="caption" tone="tertiary">Sessions under a minute aren’t saved.</AppText> : null}
      </Card>

      {entries.some((e) => e.projectId === project.id) ? (
        <Card style={{ gap: spacing.md }}>
          <AppText variant="label" tone="secondary">Profit — last 6 months</AppText>
          <BarChart color={project.color} data={series.map((x) => ({ label: formatMonthShort(x.month), value: Math.max(0, x.profit) / maxS, highlight: x.month === startOfMonth(today) }))} />
          {series.some((x) => x.profit < 0) ? <AppText variant="caption" tone="secondary">Months with a loss show as empty bars: {series.filter((x) => x.profit < 0).map((x) => `${formatMonthShort(x.month)} ${m(x.profit)}`).join(', ')}</AppText> : null}
        </Card>
      ) : null}

      <SectionHeader title={`Milestones${ms.length ? ` · ${prog.done}/${prog.total}` : ''}`} />
      {openMilestones(ms).map((x) => (
        <Pressable key={x.id} onPress={() => b.toggleMilestone(x.id)} onLongPress={() => b.deleteMilestone(x.id)} accessibilityRole="checkbox" accessibilityState={{ checked: false }} accessibilityLabel={x.title} accessibilityHint="Long-press to delete"
          style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md, padding: spacing.md, borderRadius: radius.md, backgroundColor: colors.surface }}>
          <View style={{ width: 20, height: 20, borderRadius: 10, borderWidth: 1.5, borderColor: project.color }} />
          <AppText style={{ flex: 1 }}>{x.title}</AppText>
          {x.due ? <AppText variant="caption" tone={x.due < today ? 'danger' : 'secondary'}>{countdownLabel(x.due, today)}</AppText> : null}
        </Pressable>
      ))}
      {done.map((x) => (
        <Pressable key={x.id} onPress={() => b.toggleMilestone(x.id)} accessibilityRole="checkbox" accessibilityState={{ checked: true }} accessibilityLabel={x.title}
          style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingHorizontal: spacing.md, paddingVertical: spacing.xs }}>
          <Icon name="circleCheck" size={20} color={project.color} />
          <AppText tone="secondary" style={{ flex: 1, textDecorationLine: 'line-through' }}>{x.title}</AppText>
        </Pressable>
      ))}
      <TextField label="New milestone" value={title} onChangeText={setTitle} placeholder="e.g. First 10 sales" maxLength={80} />
      <DateField label="Due (optional)" value={due} onChange={setDue} allowClear placeholder="No due date" />
      <Button label="Add milestone" size="sm" variant="ghost" disabled={!title.trim()} onPress={() => { b.addMilestone({ projectId: project.id, title, due }); setTitle(''); setDue(null); }} />

      {projEntries.length ? (
        <>
          <SectionHeader title="Recent entries" />
          <ListGroup>
            {projEntries.map((e) => <ListRow key={e.id} title={e.note || (e.kind === 'revenue' ? 'Revenue' : 'Expense')} subtitle={formatDayShort(e.date)} value={`${e.kind === 'revenue' ? '+' : '−'}${m(e.amountCents, false)}`} onPress={() => router.push(`/business/entry?id=${e.id}`)} />)}
          </ListGroup>
        </>
      ) : null}
      {projSessions.length ? (
        <>
          <SectionHeader title="Work sessions" />
          <ListGroup>
            {projSessions.map((s) => <ListRow key={s.id} title={formatDuration(s.minutes)} subtitle={`${formatDayShort(s.date)}${s.note ? ' · ' + s.note : ''}`} onPress={() => router.push(`/business/session?id=${s.id}`)} />)}
          </ListGroup>
        </>
      ) : null}
      <ConfirmDialog visible={confirmSwitch} title="Another timer is running" message="Stop and save the other project’s timer, then start this one?" confirmLabel="Switch timer"
        onCancel={() => setConfirmSwitch(false)} onConfirm={() => { b.stopWork(); b.startWork(project.id); setConfirmSwitch(false); }} />
    </Screen>
  );
}
