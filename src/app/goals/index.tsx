import React from 'react';
import { View } from 'react-native';
import { router } from 'expo-router';
import { AppText, Card, EmptyState, IconButton, ProgressBar, Screen, ScreenHeader, SectionHeader } from '@/components';
import { deadlineLabel, goalProgress } from '@/features/goals/logic';
import type { Goal } from '@/features/goals/types';
import { useGoals, useHabits } from '@/state';
import { useNow } from '@/hooks/useToday';
import { useTheme } from '@/theme/ThemeProvider';

function GoalCard({ goal }: { goal: Goal }) {
  const { spacing, typography } = useTheme();
  const { today } = useNow();
  const days = useHabits((s) => (goal.measure.type === 'habit' ? s.completions[goal.measure.habitId] : undefined));
  const p = goalProgress(goal, days);
  const dl = deadlineLabel(goal, today);
  return (
    <Card onPress={() => router.push(`/goals/${goal.id}`)} accessibilityLabel={`${goal.title}, ${Math.round(p.ratio * 100)} percent`} style={{ gap: spacing.md }}>
      <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: spacing.md }}>
        <View style={{ flex: 1, gap: 2 }}>
          <AppText variant="bodyStrong">{goal.title}</AppText>
          <AppText variant="caption" tone="secondary">{p.label}{dl ? ` · ${dl}` : ''}</AppText>
        </View>
        <AppText style={{ ...typography.heading, fontFamily: 'Inter_300Light' }}>{Math.round(p.ratio * 100)}%</AppText>
      </View>
      <ProgressBar value={p.ratio} color={goal.color} label={goal.title} />
    </Card>
  );
}

export default function GoalsOverview() {
  const goals = useGoals((s) => s.goals);
  const active = goals.filter((g) => !g.archived && !g.completedAt);
  const short = active.filter((g) => g.horizon === 'short');
  const long = active.filter((g) => g.horizon === 'long');
  const done = goals.filter((g) => g.completedAt && !g.archived);
  const archived = goals.filter((g) => g.archived);
  return (
    <Screen header={<ScreenHeader largeTitle="Goals" right={<IconButton icon="plus" label="New goal" variant="accent" onPress={() => router.push('/goals/edit')} />} />}>
      {goals.length === 0 ? (
        <EmptyState icon="target" title="Set a goal" message="Track milestones, a number, or link a habit and let your progress update itself." actionLabel="New goal" onAction={() => router.push('/goals/edit')} />
      ) : null}
      {short.length ? (<><SectionHeader title="Short term" />{short.map((g) => <GoalCard key={g.id} goal={g} />)}</>) : null}
      {long.length ? (<><SectionHeader title="Long term" />{long.map((g) => <GoalCard key={g.id} goal={g} />)}</>) : null}
      {done.length ? (<><SectionHeader title="Completed" />{done.map((g) => <GoalCard key={g.id} goal={g} />)}</>) : null}
      {archived.length ? (<><SectionHeader title="Archived" />{archived.map((g) => <GoalCard key={g.id} goal={g} />)}</>) : null}
    </Screen>
  );
}
