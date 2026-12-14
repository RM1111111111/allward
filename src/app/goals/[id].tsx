import React, { useState } from 'react';
import { Pressable, View } from 'react-native';
import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { AppText, Button, Card, ConfirmDialog, Icon, IconButton, ListGroup, ListRow, ProgressRing, Screen, ScreenHeader, SectionHeader, TextField } from '@/components';
import { deadlineLabel, goalProgress } from '@/features/goals/logic';
import { currentStreak } from '@/features/habits/logic';
import { useGoals, useHabits, usePlanner } from '@/state';
import { useNow } from '@/hooks/useToday';
import { useTheme } from '@/theme/ThemeProvider';
import { formatDayShort } from '@/utilities/dates';
import { readableOn } from '@/theme/color';

export default function GoalDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { colors, spacing, typography } = useTheme();
  const { today } = useNow();
  const goal = useGoals((s) => s.goals.find((g) => g.id === id));
  const g = useGoals();
  const habits = useHabits((s) => s.habits);
  const completions = useHabits((s) => s.completions);
  const allTasks = usePlanner((s) => s.tasks);
  const toggleTask = usePlanner((s) => s.toggleTask);
  const [newMilestone, setNewMilestone] = useState('');
  const [amount, setAmount] = useState('');
  const [amountErr, setAmountErr] = useState<string | null>(null);
  const [confirm, setConfirm] = useState(false);
  if (!goal) return <Redirect href="/goals" />;

  const habit = goal.measure.type === 'habit' ? habits.find((h) => h.id === (goal.measure as { habitId: string }).habitId) : undefined;
  const p = goalProgress(goal, habit ? completions[habit.id] : undefined);
  const dl = deadlineLabel(goal, today);
  const tasks = allTasks.filter((t) => t.goalId === goal.id);

  const logAmount = () => {
    const n = Number(amount);
    if (!amount.trim() || !Number.isFinite(n) || n === 0) return setAmountErr('Enter a number (use − to correct a mistake).');
    g.addEntry(goal.id, { date: today, amount: n });
    setAmount('');
    setAmountErr(null);
  };

  return (
    <Screen header={<ScreenHeader title="Goal" right={<IconButton icon="edit" label="Edit goal" onPress={() => router.push({ pathname: '/goals/edit', params: { id: goal.id } })} />} />}>
      <View style={{ alignItems: 'center', gap: spacing.md, paddingVertical: spacing.md }}>
        <ProgressRing value={p.ratio} size={150} stroke={10} color={goal.color} label={`${goal.title} progress`}>
          <AppText style={typography.stat}>{Math.round(p.ratio * 100)}<AppText tone="secondary" variant="heading">%</AppText></AppText>
        </ProgressRing>
        <AppText variant="title" align="center">{goal.title}</AppText>
        <AppText tone="secondary" align="center">{p.label}{dl ? ` · ${dl}` : ''}</AppText>
        {goal.why ? <AppText variant="caption" tone="tertiary" align="center" style={{ maxWidth: 300 }}>“{goal.why}”</AppText> : null}
        {goal.completedAt ? <AppText tone="accent" variant="bodyStrong">Completed</AppText> : null}
        {goal.archived ? <AppText tone="secondary" variant="caption">Archived{goal.measure.type === 'habit' && !habit ? ' — its linked habit was deleted' : ''}</AppText> : null}
      </View>

      {goal.measure.type === 'milestones' ? (
        <>
          <SectionHeader title="Milestones" />
          {goal.milestones.length ? (
            <ListGroup>
              {goal.milestones.map((m) => (
                <ListRow key={m.id} title={m.title} chevron={false}
                  right={
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                      <IconButton icon="close" label={`Delete ${m.title}`} size={32} color={colors.textTertiary} onPress={() => g.deleteMilestone(goal.id, m.id)} />
                      <Pressable onPress={() => g.toggleMilestone(goal.id, m.id)} accessibilityRole="checkbox" accessibilityState={{ checked: m.done }} accessibilityLabel={m.title} hitSlop={8}
                        style={{ width: 26, height: 26, borderRadius: 13, alignItems: 'center', justifyContent: 'center', backgroundColor: m.done ? goal.color : 'transparent', borderWidth: m.done ? 0 : 1.5, borderColor: goal.color }}>
                        {m.done ? <Icon name="check" size={15} color={readableOn(goal.color)} strokeWidth={2.6} /> : null}
                      </Pressable>
                    </View>
                  } />
              ))}
            </ListGroup>
          ) : null}
          <View style={{ flexDirection: 'row', gap: spacing.sm, alignItems: 'flex-end' }}>
            <View style={{ flex: 1 }}><TextField value={newMilestone} onChangeText={setNewMilestone} placeholder="Add a milestone" onSubmitEditing={() => { g.addMilestone(goal.id, newMilestone); setNewMilestone(''); }} /></View>
            <IconButton icon="plus" label="Add milestone" variant="accent" size={52} onPress={() => { g.addMilestone(goal.id, newMilestone); setNewMilestone(''); }} />
          </View>
        </>
      ) : null}

      {goal.measure.type === 'numeric' ? (
        <>
          <SectionHeader title="Log progress" />
          <View style={{ flexDirection: 'row', gap: spacing.sm, alignItems: 'flex-start' }}>
            <View style={{ flex: 1 }}><TextField value={amount} onChangeText={(t) => { setAmount(t); setAmountErr(null); }} keyboardType="numbers-and-punctuation" placeholder={`Amount in ${goal.measure.unit || 'units'}`} error={amountErr} onSubmitEditing={logAmount} /></View>
            <IconButton icon="plus" label="Log amount" variant="accent" size={52} onPress={logAmount} />
          </View>
          {goal.entries.length ? (
            <ListGroup>
              {[...goal.entries].reverse().map((e) => (
                <ListRow key={e.id} title={`${e.amount > 0 ? '+' : ''}${e.amount} ${goal.measure.type === 'numeric' ? goal.measure.unit : ''}`} subtitle={formatDayShort(e.date)} chevron={false}
                  right={<IconButton icon="trash" label="Delete entry" size={34} color={colors.textTertiary} onPress={() => g.deleteEntry(goal.id, e.id)} />} />
              ))}
            </ListGroup>
          ) : <AppText variant="caption" tone="tertiary">No entries yet.</AppText>}
        </>
      ) : null}

      {goal.measure.type === 'habit' && habit ? (
        <>
          <SectionHeader title="Linked habit" />
          <Card onPress={() => router.push(`/habits/${habit.id}`)} accessibilityLabel={habit.name} style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
            <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: habit.color }} />
            <View style={{ flex: 1 }}>
              <AppText variant="bodyStrong">{habit.name}</AppText>
              <AppText variant="caption" tone="secondary">Counts completions since {formatDayShort(goal.startDate)} · {currentStreak(habit, completions[habit.id], today)} day streak</AppText>
            </View>
            <Icon name="chevronRight" size={18} color={colors.textTertiary} />
          </Card>
        </>
      ) : null}

      <SectionHeader title="Tasks" actionLabel="Add task" onAction={() => router.push({ pathname: '/planner/task', params: { goalId: goal.id } })} />
      {tasks.length ? (
        <ListGroup>
          {tasks.map((t) => (
            <ListRow key={t.id} title={t.title} subtitle={t.date ? formatDayShort(t.date) : 'No date'} chevron={false} onPress={() => router.push({ pathname: '/planner/task', params: { id: t.id } })}
              right={<Pressable onPress={() => toggleTask(t.id)} accessibilityRole="checkbox" accessibilityState={{ checked: t.done }} accessibilityLabel={`Complete ${t.title}`} hitSlop={8}
                style={{ width: 22, height: 22, borderRadius: 6, borderWidth: t.done ? 0 : 1.5, borderColor: colors.textTertiary, backgroundColor: t.done ? colors.accent : 'transparent', alignItems: 'center', justifyContent: 'center' }}>
                {t.done ? <Icon name="check" size={13} color={colors.onAccent} strokeWidth={2.6} /> : null}
              </Pressable>} />
          ))}
        </ListGroup>
      ) : <AppText variant="caption" tone="tertiary">Break this goal into tasks. They’ll appear in your planner on their due date.</AppText>}

      <View style={{ gap: spacing.sm, marginTop: spacing.md }}>
        <Button label={goal.completedAt ? 'Reopen goal' : 'Mark goal complete'} variant={goal.completedAt ? 'secondary' : 'primary'} onPress={() => g.setCompleted(goal.id, !goal.completedAt)} />
        <Button label={goal.archived ? 'Restore goal' : 'Archive goal'} variant="secondary" onPress={() => g.updateGoal(goal.id, { archived: !goal.archived })} />
        <Button label="Delete goal" variant="danger" onPress={() => setConfirm(true)} />
      </View>
      <ConfirmDialog visible={confirm} title="Delete this goal?" message="Milestones and progress entries will be permanently deleted. Linked tasks are kept." confirmLabel="Delete" destructive
        onCancel={() => setConfirm(false)} onConfirm={() => { setConfirm(false); g.deleteGoal(goal.id); router.replace('/goals'); }} />
    </Screen>
  );
}
