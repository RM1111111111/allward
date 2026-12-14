import React, { useState } from 'react';
import { View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { AppText, Button, Chip, ChipRow, ConfirmDialog, DateField, IconButton, Screen, ScreenHeader, SectionHeader, SegmentedControl, TextField } from '@/components';
import { goBack } from '@/components/ScreenHeader';
import type { Task } from '@/features/planner/types';
import { useGoals, usePlanner } from '@/state';
import { useTheme } from '@/theme/ThemeProvider';

export default function TaskEdit() {
  const params = useLocalSearchParams<{ id?: string; date?: string; goalId?: string }>();
  const { spacing } = useTheme();
  const existing = usePlanner((s) => s.tasks.find((t) => t.id === params.id));
  const add = usePlanner((s) => s.addTask);
  const update = usePlanner((s) => s.updateTask);
  const remove = usePlanner((s) => s.deleteTask);
  const goals = useGoals((s) => s.goals);
  const activeGoals = goals.filter((g) => !g.archived && !g.completedAt);

  const [title, setTitle] = useState(existing?.title ?? '');
  const [date, setDate] = useState<string | null>(existing ? existing.date : params.date ?? null);
  const [priority, setPriority] = useState<Task['priority']>(existing?.priority ?? 'normal');
  const [goalId, setGoalId] = useState<string | null>(existing?.goalId ?? params.goalId ?? null);
  const [estimate, setEstimate] = useState(existing?.estimateMin ? String(existing.estimateMin) : '');
  const [error, setError] = useState<string | null>(null);
  const [confirm, setConfirm] = useState(false);

  const save = () => {
    if (!title.trim()) return setError('Give the task a title.');
    if (estimate && !/^\d+$/.test(estimate)) return setError('Estimate must be whole minutes.');
    const input = { title, date, priority, goalId, estimateMin: estimate ? Number(estimate) : null };
    if (existing) update(existing.id, { ...input, title: title.trim() });
    else add(input);
    goBack('/planner');
  };

  return (
    <Screen
      header={<ScreenHeader title={existing ? 'Edit task' : 'New task'} right={existing ? <IconButton icon="trash" label="Delete task" onPress={() => setConfirm(true)} /> : undefined} />}
      footer={<View style={{ gap: spacing.sm }}>{error ? <AppText variant="caption" tone="danger" align="center">{error}</AppText> : null}<Button label={existing ? 'Save changes' : 'Add task'} onPress={save} /></View>}
    >
      <TextField label="Task" value={title} onChangeText={(t) => { setTitle(t); setError(null); }} placeholder="e.g. Finish chemistry worksheet" maxLength={120} autoFocus={!existing} />
      <DateField label="Due" value={date} onChange={setDate} allowClear placeholder="No date" />
      <SectionHeader title="Priority" />
      <SegmentedControl value={priority} onChange={setPriority} options={[{ value: 'low', label: 'Low' }, { value: 'normal', label: 'Normal' }, { value: 'high', label: 'High' }]} />
      <TextField label="Time estimate (minutes, optional)" value={estimate} onChangeText={setEstimate} keyboardType="number-pad" maxLength={4} hint="Used by smart scheduling to find a slot that fits." />
      {activeGoals.length ? (
        <>
          <SectionHeader title="Linked goal" />
          <ChipRow>
            <Chip label="None" selected={goalId === null} onPress={() => setGoalId(null)} />
            {activeGoals.map((g) => <Chip key={g.id} label={g.title} color={g.color} selected={goalId === g.id} onPress={() => setGoalId(g.id)} />)}
          </ChipRow>
        </>
      ) : null}
      <ConfirmDialog visible={confirm} title="Delete this task?" confirmLabel="Delete" destructive onCancel={() => setConfirm(false)} onConfirm={() => { setConfirm(false); if (existing) remove(existing.id); router.back(); }} />
    </Screen>
  );
}
