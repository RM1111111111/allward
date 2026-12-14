import React, { useState } from 'react';
import { router, useLocalSearchParams } from 'expo-router';
import { AppText, BarChart, Card, EmptyState, IconButton, ListGroup, ListRow, Screen, ScreenHeader, SegmentedControl, StatsCard } from '@/components';
import { GuideView } from '@/features/gym/GuideView';
import { useGym } from '@/state';
import { useTheme } from '@/theme/ThemeProvider';
import { exerciseRecord, findExercise, toDisplayWeight } from '@/features/gym/logic';
import { muscleLabel } from '@/features/gym/parts';
import { formatDayShort } from '@/utilities/dates';
import { formatNumber } from '@/utilities/format';
import { FEATURE_MAP } from '@/features/registry/features';

export default function ExerciseDetail() {
  const { id, tab: tabParam } = useLocalSearchParams<{ id: string; tab?: string }>();
  const { spacing } = useTheme();
  const { customExercises, workouts, unit } = useGym();
  const ex = findExercise(customExercises, id);
  const [tab, setTab] = useState<'how' | 'progress'>(() => (tabParam === 'how' || tabParam === 'progress' ? tabParam : exerciseRecord(workouts, id).totalSets ? 'progress' : 'how'));
  if (!ex) return <Screen header={<ScreenHeader title="Exercise" />}><EmptyState icon="dumbbell" title="Exercise not found" /></Screen>;
  const r = exerciseRecord(workouts, ex.id);
  const recent = r.history.slice(-10);
  const max = Math.max(1, ...recent.map((h) => h.e1rm));
  const w = (kg: number | null) => (kg === null ? '–' : formatNumber(toDisplayWeight(kg, unit), 1));
  return (
    <Screen header={<ScreenHeader title={ex.name} subtitle={muscleLabel(ex.muscle)} right={ex.custom ? <IconButton icon="edit" label="Edit exercise" onPress={() => router.push(`/gym/exercise-edit?id=${ex.id}`)} /> : undefined} />}>
      <SegmentedControl value={tab} onChange={setTab} options={[{ value: 'how', label: 'How to' }, { value: 'progress', label: 'Progress' }]} />
      {tab === 'how' ? <GuideView exercise={ex} /> : r.totalSets ? (
        <>
          <StatsCard items={ex.kind === 'weight' ? [
            { value: w(r.bestWeight), label: `Heaviest (${unit})` },
            { value: w(r.bestE1RM), label: `Est. 1RM (${unit})` },
            { value: String(r.totalSets), label: 'Total sets' },
          ] : [{ value: String(r.bestReps ?? '–'), label: 'Most reps' }, { value: String(r.totalSets), label: 'Total sets' }]} />
          {recent.length > 1 ? (
            <Card style={{ gap: spacing.md }}>
              <AppText variant="label" tone="secondary">Estimated 1RM — last {recent.length} sessions</AppText>
              <BarChart color={FEATURE_MAP.gym.color} data={recent.map((h, i) => ({ label: formatDayShort(h.date).split(' ')[0], value: h.e1rm / max, highlight: i === recent.length - 1 }))} />
            </Card>
          ) : null}
          {r.history.length ? (
            <ListGroup>
              {[...r.history].reverse().slice(0, 15).map((h, i) => (
                <ListRow key={i} title={`${w(h.topWeight)} ${unit} × ${h.topReps}`} subtitle={formatDayShort(h.date)} value={`≈ ${w(h.e1rm)} ${unit}`} />
              ))}
            </ListGroup>
          ) : null}
          <AppText variant="caption" tone="tertiary">Estimated 1RM uses the Epley formula (weight × (1 + reps ÷ 30)). It’s an estimate, not a tested max.</AppText>
        </>
      ) : (
        <EmptyState icon="trophy" title="No sets logged yet" message="Records and progress for this exercise appear after you complete it in a workout." />
      )}
    </Screen>
  );
}
