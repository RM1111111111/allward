import React, { useState } from 'react';
import { View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { AppText, Button, Chip, ChipRow, ColorSwatches, ConfirmDialog, DateField, IconButton, Notice, Screen, ScreenHeader, SectionHeader, SegmentedControl, TextField } from '@/components';
import { goBack } from '@/components/ScreenHeader';
import { validateGoalInput } from '@/features/goals/logic';
import type { GoalMeasure } from '@/features/goals/types';
import { useGoals, useHabits } from '@/state';
import { useNow } from '@/hooks/useToday';
import { useTheme } from '@/theme/ThemeProvider';
import { TRACKER_COLORS } from '@/theme/tokens';

type MType = GoalMeasure['type'];

export default function GoalEdit() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const { spacing } = useTheme();
  const { today } = useNow();
  const existing = useGoals((s) => s.goals.find((g) => g.id === id));
  const add = useGoals((s) => s.addGoal);
  const update = useGoals((s) => s.updateGoal);
  const remove = useGoals((s) => s.deleteGoal);
  const habits = useHabits((s) => s.habits);
  const activeHabits = habits.filter((h) => !h.archived);

  const m = existing?.measure;
  const [title, setTitle] = useState(existing?.title ?? '');
  const [why, setWhy] = useState(existing?.why ?? '');
  const [color, setColor] = useState(existing?.color ?? TRACKER_COLORS[3]);
  const [horizon, setHorizon] = useState<'short' | 'long'>(existing?.horizon ?? 'short');
  const [mtype, setMtype] = useState<MType>(m?.type ?? 'milestones');
  const [unit, setUnit] = useState(m?.type === 'numeric' ? m.unit : '');
  const [start, setStart] = useState(m?.type === 'numeric' ? String(m.start) : '0');
  const [target, setTarget] = useState(m?.type === 'numeric' ? String(m.target) : '');
  const [habitId, setHabitId] = useState(m?.type === 'habit' ? m.habitId : activeHabits[0]?.id ?? '');
  const [targetCount, setTargetCount] = useState(m?.type === 'habit' ? String(m.targetCount) : '30');
  const [milestones, setMilestones] = useState<string[]>(['', '']);
  const [startDate, setStartDate] = useState(existing?.startDate ?? today);
  const [deadline, setDeadline] = useState<string | null>(existing?.deadline ?? null);
  const [error, setError] = useState<string | null>(null);
  const [confirm, setConfirm] = useState(false);

  const measure: GoalMeasure =
    mtype === 'numeric' ? { type: 'numeric', unit: unit.trim(), start: Number(start), target: Number(target === '' ? NaN : target) }
    : mtype === 'habit' ? { type: 'habit', habitId, targetCount: Number(targetCount) }
    : { type: 'milestones' };

  const save = () => {
    const err = validateGoalInput({ title, measure, deadline, startDate });
    if (err) return setError(err);
    const base = { title, why: why.trim() || undefined, color, horizon, measure, startDate, deadline };
    if (existing) update(existing.id, base);
    else {
      const g = add({ ...base, milestones: mtype === 'milestones' ? milestones : [] });
      router.replace(`/goals/${g.id}`);
      return;
    }
    goBack('/goals');
  };

  return (
    <Screen
      header={<ScreenHeader title={existing ? 'Edit goal' : 'New goal'} right={existing ? <IconButton icon="trash" label="Delete goal" onPress={() => setConfirm(true)} /> : undefined} />}
      footer={<View style={{ gap: spacing.sm }}>{error ? <AppText variant="caption" tone="danger" align="center">{error}</AppText> : null}<Button label={existing ? 'Save changes' : 'Create goal'} onPress={save} /></View>}
    >
      <TextField label="Goal" value={title} onChangeText={(t) => { setTitle(t); setError(null); }} placeholder="e.g. Get an A in Maths" maxLength={80} autoFocus={!existing} />
      <TextField label="Why it matters (optional)" value={why} onChangeText={setWhy} placeholder="Your reason keeps you going" />
      <SegmentedControl value={horizon} onChange={setHorizon} options={[{ value: 'short', label: 'Short term' }, { value: 'long', label: 'Long term' }]} />

      <SectionHeader title="Measure progress by" />
      {existing ? <AppText variant="caption" tone="tertiary">The measure type can’t change after creation, so history stays accurate.</AppText> : (
        <SegmentedControl value={mtype} onChange={setMtype} options={[{ value: 'milestones', label: 'Milestones' }, { value: 'numeric', label: 'A number' }, { value: 'habit', label: 'A habit' }]} />
      )}
      {mtype === 'milestones' && !existing ? (
        <View style={{ gap: spacing.sm }}>
          {milestones.map((ms, i) => (
            <TextField key={i} value={ms} placeholder={`Milestone ${i + 1}`} onChangeText={(t) => setMilestones((arr) => arr.map((x, j) => (j === i ? t : x)))} />
          ))}
          <Button label="Add milestone" icon="plus" variant="ghost" size="md" onPress={() => setMilestones((a) => [...a, ''])} />
        </View>
      ) : null}
      {mtype === 'numeric' ? (
        <View style={{ gap: spacing.md }}>
          <View style={{ flexDirection: 'row', gap: spacing.md }}>
            <View style={{ flex: 1 }}><TextField label="Start" value={start} onChangeText={setStart} keyboardType="decimal-pad" /></View>
            <View style={{ flex: 1 }}><TextField label="Target" value={target} onChangeText={setTarget} keyboardType="decimal-pad" placeholder="100" /></View>
          </View>
          <TextField label="Unit" value={unit} onChangeText={setUnit} placeholder="e.g. km, $, books, kg" maxLength={12} />
        </View>
      ) : null}
      {mtype === 'habit' ? (
        activeHabits.length === 0 ? (
          <Notice message="You don’t have any habits yet. Create a habit first, then link it here." />
        ) : (
          <View style={{ gap: spacing.md }}>
            <ChipRow>{activeHabits.map((h) => <Chip key={h.id} label={h.name} selected={habitId === h.id} color={h.color} onPress={() => setHabitId(h.id)} />)}</ChipRow>
            <TextField label="Target completions" value={targetCount} onChangeText={setTargetCount} keyboardType="number-pad" hint="Progress updates automatically each time you complete the habit." />
          </View>
        )
      ) : null}

      <SectionHeader title="Timeline" />
      <DateField label="Start" value={startDate} onChange={(d) => d && setStartDate(d)} />
      <DateField label="Deadline (optional)" value={deadline} onChange={setDeadline} allowClear placeholder="No deadline" />
      <SectionHeader title="Colour" />
      <ColorSwatches colors={TRACKER_COLORS} value={color} onChange={setColor} size={30} />
      <ConfirmDialog visible={confirm} title="Delete this goal?" message="Its milestones and progress log will be permanently deleted. Linked tasks are kept but unlinked." confirmLabel="Delete goal" destructive
        onCancel={() => setConfirm(false)} onConfirm={() => { setConfirm(false); if (existing) remove(existing.id); router.replace('/goals'); }} />
    </Screen>
  );
}
