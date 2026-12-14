import React from 'react';
import { View } from 'react-native';
import { router } from 'expo-router';
import { AppText, Badge, Card, ComingLater, EmptyState, Icon, IconButton, ListGroup, ListRow, Screen, ScreenHeader, SectionHeader, StatsCard } from '@/components';
import { useBusiness, useFinances } from '@/state';
import { useNow } from '@/hooks/useToday';
import { useTicker } from '@/hooks/useTicker';
import { useTheme } from '@/theme/ThemeProvider';
import { minutesWorked, openMilestones, projectTotals } from '@/features/business/logic';
import { countdownLabel } from '@/features/study/logic';
import { Dot } from '@/features/study/parts';
import { endOfMonth, formatDuration, formatMonthYear, startOfMonth } from '@/utilities/dates';
import { elapsedMs, formatClock } from '@/utilities/timer';
import { formatMoney } from '@/utilities/format';

export default function BusinessOverview() {
  const { colors, spacing } = useTheme();
  const { today } = useNow();
  const { projects, entries, milestones, sessions, active } = useBusiness();
  const currency = useFinances((s) => s.currency);
  const now = useTicker(!!active && active.timer.pausedAt === null);
  const from = startOfMonth(today);
  const to = endOfMonth(today);
  const month = projectTotals(entries, undefined, from, to);
  const hours = minutesWorked(sessions, undefined, from, to);
  const m = (c: number) => formatMoney(c / 100, currency, true);
  const projectOf = (id: string) => projects.find((p) => p.id === id);
  const upcoming = openMilestones(milestones).filter((x) => x.due).slice(0, 4);
  const sorted = [...projects].sort((a, b) => (a.status === b.status ? a.name.localeCompare(b.name) : a.status === 'active' ? -1 : b.status === 'active' ? 1 : a.status === 'paused' ? -1 : 1));

  return (
    <Screen header={<ScreenHeader largeTitle="Business" right={<IconButton icon="plus" label="New project" variant="accent" onPress={() => router.push('/business/project-edit')} />} />}>
      {active ? (
        <Card onPress={() => router.push(`/business/project?id=${active.projectId}`)} accessibilityLabel="Open running work timer" style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md, borderWidth: 1, borderColor: colors.accent }}>
          <Icon name="timer" size={22} color={colors.accentText} />
          <View style={{ flex: 1 }}>
            <AppText variant="bodyStrong">{active.timer.pausedAt ? 'Timer paused' : 'Working now'}</AppText>
            <AppText variant="caption" tone="secondary">{projectOf(active.projectId)?.name}</AppText>
          </View>
          <AppText variant="title">{formatClock(elapsedMs(active.timer, now))}</AppText>
        </Card>
      ) : null}
      {projects.length ? (
        <>
          <AppText variant="label" tone="secondary">{formatMonthYear(today)}</AppText>
          <StatsCard items={[{ value: m(month.revenue), label: 'Revenue' }, { value: m(month.expenses), label: 'Expenses' }, { value: m(month.profit), label: 'Profit' }]} />
          {hours ? <AppText variant="caption" tone="secondary">{formatDuration(hours)} worked this month across all projects.</AppText> : null}
          <SectionHeader title="Projects" />
          <ListGroup>
            {sorted.map((p) => {
              const t = projectTotals(entries, p.id, from, to);
              return (
                <ListRow key={p.id} title={p.name} onPress={() => router.push(`/business/project?id=${p.id}`)}
                  subtitle={`This month: ${m(t.revenue)} in · ${m(t.profit)} profit`}
                  right={<View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>{p.status !== 'active' ? <Badge label={p.status === 'paused' ? 'Paused' : 'Closed'} /> : null}<Dot color={p.color} /></View>} />
              );
            })}
          </ListGroup>
          {upcoming.length ? (
            <>
              <SectionHeader title="Upcoming milestones" />
              <ListGroup>
                {upcoming.map((x) => <ListRow key={x.id} title={x.title} subtitle={projectOf(x.projectId)?.name} value={countdownLabel(x.due!, today)} onPress={() => router.push(`/business/project?id=${x.projectId}`)} />)}
              </ListGroup>
            </>
          ) : null}
        </>
      ) : (
        <EmptyState icon="briefcase" title="Run your side hustle here" message="Add a project for each business or side hustle. Log revenue and costs, see profit, set milestones and time your work." actionLabel="Add a project" onAction={() => router.push('/business/project-edit')} />
      )}
      <AppText variant="caption" tone="tertiary">Business figures are private by default. This is a tracker, not accounting or tax software.</AppText>
      <ComingLater items={['Invoices', 'Bank & payment platform connections', 'Export for your accountant', 'Shared projects with team members']} />
    </Screen>
  );
}
