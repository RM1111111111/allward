import React, { useState } from 'react';
import { Pressable, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { AppText, Badge, Button, Card, ConfirmDialog, EmptyState, Icon, IconButton, Screen, ScreenHeader, Sheet, StatsCard, TextField, goBack } from '@/components';
import { GuideView } from '@/features/gym/GuideView';
import { useGym } from '@/state';
import { useNow } from '@/hooks/useToday';
import { useTicker } from '@/hooks/useTicker';
import { useTheme } from '@/theme/ThemeProvider';
import { doneSets, findExercise, fromDisplayWeight, lastPerformance, newRecordsIn, toDisplayWeight, workoutMinutes, workoutVolume } from '@/features/gym/logic';
import { CompactNumber, ExercisePickerSheet, ExerciseThumb, muscleLabel } from '@/features/gym/parts';
import type { Exercise, GymSet, Workout } from '@/features/gym/types';
import { formatDayLong, formatDuration } from '@/utilities/dates';
import { formatClock } from '@/utilities/timer';
import { formatNumber } from '@/utilities/format';

export default function WorkoutScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const workout = useGym((s) => s.workouts.find((w) => w.id === id));
  if (!workout) {
    return <Screen header={<ScreenHeader title="Workout" />}><EmptyState icon="dumbbell" title="Workout not found" message="It may have been deleted." actionLabel="Back to Gym" onAction={() => router.replace('/gym')} /></Screen>;
  }
  return workout.endedAt ? <WorkoutSummary w={workout} /> : <ActiveWorkout w={workout} />;
}

function setLabel(s: GymSet, ex: Exercise | undefined, unit: 'kg' | 'lb'): string {
  if (ex?.kind === 'time') return s.seconds ? formatClock(s.seconds * 1000) : '–';
  const reps = s.reps ?? '–';
  if (!s.weight) return `${reps} reps`;
  return `${formatNumber(toDisplayWeight(s.weight, unit), 1)} ${unit} × ${reps}`;
}

function ActiveWorkout({ w }: { w: Workout }) {
  const { colors, spacing, radius } = useTheme();
  const { customExercises, workouts, unit, restEndsAt } = useGym();
  const g = useGym.getState();
  const now = useTicker(true, 1000);
  const [picker, setPicker] = useState(false);
  const [guideId, setGuideId] = useState<string | null>(null);
  const guideEx = guideId ? findExercise(customExercises, guideId) : undefined;
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const [confirmEmpty, setConfirmEmpty] = useState(false);
  const [hint, setHint] = useState<string | null>(null);
  const restLeft = restEndsAt ? new Date(restEndsAt).getTime() - now : null;
  const elapsed = now - new Date(w.startedAt).getTime();

  const finish = () => {
    if (!doneSets(w)) { setConfirmEmpty(true); return; }
    g.finishWorkout(w.id);
    router.replace(`/gym/workout?id=${w.id}`);
  };

  const toggle = (exIndex: number, setIndex: number, ex: Exercise | undefined, prev: GymSet | undefined) => {
    const s = w.exercises[exIndex].sets[setIndex];
    if (s.done) { g.updateSet(w.id, exIndex, setIndex, { done: false }); return; }
    const patch: Partial<GymSet> = { done: true };
    if (ex?.kind === 'time') {
      const seconds = s.seconds ?? prev?.seconds ?? null;
      if (!seconds) { setHint('Enter the seconds for this set first.'); return; }
      patch.seconds = seconds;
    } else {
      const reps = s.reps ?? prev?.reps ?? null;
      if (!reps) { setHint('Enter the reps for this set first.'); return; }
      patch.reps = reps;
      if (s.weight === null && prev?.weight) patch.weight = prev.weight;
    }
    setHint(null);
    g.updateSet(w.id, exIndex, setIndex, patch);
    g.startRest();
  };

  return (
    <Screen
      header={<ScreenHeader title={w.name} right={<IconButton icon="trash" label="Discard workout" onPress={() => setConfirmDiscard(true)} />} />}
      footer={<Button label="Finish workout" icon="check" onPress={finish} />}
    >
      <StatsCard items={[{ value: formatClock(elapsed), label: 'Time' }, { value: String(doneSets(w)), label: 'Sets done' }, { value: formatNumber(toDisplayWeight(workoutVolume(w), unit), 0), label: `Volume (${unit})` }]} />

      {restLeft !== null ? (
        <Card style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md, borderWidth: 1, borderColor: restLeft > 0 ? colors.border : colors.accent }}>
          <Icon name="timer" size={20} color={colors.accentText} />
          <View style={{ flex: 1 }} accessibilityLiveRegion="polite">
            <AppText variant="bodyStrong">{restLeft > 0 ? `Rest ${formatClock(restLeft)}` : 'Rest over — next set'}</AppText>
          </View>
          {restLeft > 0 ? <Button label="+15s" size="sm" variant="secondary" full={false} onPress={() => g.startRest(Math.ceil(restLeft / 1000) + 15)} /> : null}
          <Button label={restLeft > 0 ? 'Skip' : 'OK'} size="sm" variant="ghost" full={false} onPress={() => g.clearRest()} />
        </Card>
      ) : null}

      <TextField label="Workout name" value={w.name} onChangeText={(t) => g.updateWorkout(w.id, { name: t })} maxLength={40} />

      {w.exercises.length === 0 ? (
        <EmptyState icon="dumbbell" title="Add your first exercise" message="Pick from the library or create your own." />
      ) : null}

      {w.exercises.map((we, exIndex) => {
        const ex = findExercise(customExercises, we.exerciseId);
        const prev = lastPerformance(workouts, we.exerciseId, w.id);
        const timed = ex?.kind === 'time';
        const bw = ex?.kind === 'bodyweight';
        return (
          <Card key={`${we.exerciseId}-${exIndex}`} style={{ gap: spacing.sm }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.xs }}>
              {ex ? <View style={{ marginRight: spacing.xs }}><ExerciseThumb exercise={ex} size={40} /></View> : null}
              <View style={{ flex: 1 }}>
                <AppText variant="bodyStrong">{ex?.name ?? 'Deleted exercise'}</AppText>
                <AppText variant="caption" tone="secondary">{ex ? muscleLabel(ex.muscle) : ''}</AppText>
              </View>
              {ex ? <IconButton icon="info" label={`How to do ${ex.name}`} size={34} onPress={() => setGuideId(ex.id)} /> : null}
              <IconButton icon="arrowUp" label={`Move ${ex?.name ?? 'exercise'} up`} size={34} disabled={exIndex === 0} onPress={() => g.moveWorkoutExercise(w.id, exIndex, -1)} />
              <IconButton icon="arrowDown" label={`Move ${ex?.name ?? 'exercise'} down`} size={34} disabled={exIndex === w.exercises.length - 1} onPress={() => g.moveWorkoutExercise(w.id, exIndex, 1)} />
              <IconButton icon="close" label={`Remove ${ex?.name ?? 'exercise'}`} size={34} onPress={() => g.removeWorkoutExercise(w.id, exIndex)} />
            </View>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
              <AppText variant="label" tone="tertiary" style={{ width: 26 }}>Set</AppText>
              <AppText variant="label" tone="tertiary" style={{ flex: 1 }}>Previous</AppText>
              {timed ? <AppText variant="label" tone="tertiary" style={{ width: 64, textAlign: 'center' }}>Sec</AppText> : (
                <>
                  <AppText variant="label" tone="tertiary" style={{ width: 64, textAlign: 'center' }}>{bw ? `+${unit}` : unit}</AppText>
                  <AppText variant="label" tone="tertiary" style={{ width: 52, textAlign: 'center' }}>Reps</AppText>
                </>
              )}
              <View style={{ width: 36 }} />
            </View>
            {we.sets.map((s, setIndex) => {
              const p = prev?.[setIndex];
              const n = setIndex + 1;
              return (
                <View key={setIndex} style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm, opacity: s.done ? 0.75 : 1 }}>
                  <Pressable onLongPress={() => g.removeSet(w.id, exIndex, setIndex)} accessibilityRole="button" accessibilityLabel={`Set ${n}. Long-press to remove`} accessibilityHint="Removes this set" style={{ width: 26 }}>
                    <AppText variant="bodyStrong" tone="secondary">{n}</AppText>
                  </Pressable>
                  <AppText variant="caption" tone="tertiary" style={{ flex: 1 }} numberOfLines={1}>{p ? setLabel(p, ex, unit) : '–'}</AppText>
                  {timed ? (
                    <CompactNumber label={`Set ${n} seconds`} value={s.seconds ?? null} decimals={0} placeholder={p?.seconds ? String(p.seconds) : '–'} onChange={(v) => g.updateSet(w.id, exIndex, setIndex, { seconds: v })} />
                  ) : (
                    <>
                      <CompactNumber label={`Set ${n} weight in ${unit}`} value={s.weight === null ? null : toDisplayWeight(s.weight, unit)} decimals={unit === 'kg' ? 2 : 1}
                        placeholder={p?.weight ? formatNumber(toDisplayWeight(p.weight, unit), 1) : '–'} onChange={(v) => g.updateSet(w.id, exIndex, setIndex, { weight: v === null ? null : fromDisplayWeight(v, unit) })} />
                      <CompactNumber label={`Set ${n} reps`} value={s.reps} decimals={0} width={52} placeholder={p?.reps ? String(p.reps) : '–'} onChange={(v) => g.updateSet(w.id, exIndex, setIndex, { reps: v })} />
                    </>
                  )}
                  <Pressable onPress={() => toggle(exIndex, setIndex, ex, p)} accessibilityRole="checkbox" accessibilityState={{ checked: s.done }} accessibilityLabel={`Complete set ${n} of ${ex?.name ?? 'exercise'}`}
                    style={{ width: 36, height: 36, borderRadius: radius.sm, alignItems: 'center', justifyContent: 'center', backgroundColor: s.done ? colors.accent : colors.surfaceRaised, borderWidth: 1, borderColor: s.done ? colors.accent : colors.border }}>
                    <Icon name="check" size={18} color={s.done ? colors.onAccent : colors.textTertiary} />
                  </Pressable>
                </View>
              );
            })}
            <Button label="Add set" icon="plus" variant="ghost" size="sm" onPress={() => g.addSet(w.id, exIndex)} />
          </Card>
        );
      })}
      {hint ? <AppText variant="caption" tone="danger" accessibilityLiveRegion="polite">{hint}</AppText> : null}
      <Button label="Add exercise" icon="plus" variant="secondary" onPress={() => setPicker(true)} />
      <TextField label="Notes (optional)" value={w.notes ?? ''} onChangeText={(t) => g.updateWorkout(w.id, { notes: t })} multiline placeholder="How did it feel?" />
      <AppText variant="caption" tone="tertiary">Tip: empty boxes use last time’s numbers when you tick a set. Long-press a set number to remove it. Unticked sets aren’t saved.</AppText>

      <Sheet visible={!!guideEx} onClose={() => setGuideId(null)} title={guideEx?.name}>
        {guideEx ? <GuideView exercise={guideEx} compact /> : null}
      </Sheet>
      <ExercisePickerSheet visible={picker} onClose={() => setPicker(false)} custom={customExercises}
        onPick={(e) => g.addWorkoutExercise(w.id, e.id, lastPerformance(workouts, e.id, w.id))}
        onCreate={() => { setPicker(false); router.push('/gym/exercise-edit'); }} />
      <ConfirmDialog visible={confirmDiscard} title="Discard this workout?" message="Nothing from this workout will be saved." confirmLabel="Discard" destructive
        onCancel={() => setConfirmDiscard(false)} onConfirm={() => { setConfirmDiscard(false); g.deleteWorkout(w.id); g.clearRest(); goBack('/gym'); }} />
      <ConfirmDialog visible={confirmEmpty} title="No sets ticked off" message="Tick the sets you completed. Finish anyway and discard this workout?" confirmLabel="Discard workout" destructive
        onCancel={() => setConfirmEmpty(false)} onConfirm={() => { setConfirmEmpty(false); g.finishWorkout(w.id); goBack('/gym'); }} />
    </Screen>
  );
}

function WorkoutSummary({ w }: { w: Workout }) {
  const { spacing } = useTheme();
  const { today } = useNow();
  const { customExercises, workouts, unit } = useGym();
  const g = useGym.getState();
  const [confirm, setConfirm] = useState(false);
  const prs = newRecordsIn(workouts, w);
  const active = workouts.find((x) => x.endedAt === null);

  const repeat = () => {
    if (active) { router.push(`/gym/workout?id=${active.id}`); return; }
    const id = g.startWorkout({ name: w.name, date: today, routineId: w.routineId ?? null, exercises: w.exercises.map((e) => ({ exerciseId: e.exerciseId, sets: e.sets.map((s) => ({ ...s, done: false })) })) });
    router.replace(`/gym/workout?id=${id}`);
  };

  return (
    <Screen header={<ScreenHeader title={w.name} subtitle={formatDayLong(w.date)} right={<IconButton icon="trash" label="Delete workout" onPress={() => setConfirm(true)} />} />}>
      <StatsCard items={[{ value: formatDuration(workoutMinutes(w)), label: 'Duration' }, { value: String(doneSets(w)), label: 'Sets' }, { value: formatNumber(toDisplayWeight(workoutVolume(w), unit), 0), label: `Volume (${unit})` }]} />
      {prs.length ? (
        <Card style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
          <Icon name="medal" size={22} />
          <View style={{ flex: 1 }}>
            <AppText variant="bodyStrong">{prs.length === 1 ? 'New personal record' : `${prs.length} new personal records`}</AppText>
            <AppText variant="caption" tone="secondary">{prs.map((id) => findExercise(customExercises, id)?.name).filter(Boolean).join(', ')}</AppText>
          </View>
        </Card>
      ) : null}
      {w.exercises.map((we, i) => {
        const ex = findExercise(customExercises, we.exerciseId);
        return (
          <Card key={i} style={{ gap: spacing.xs }} onPress={ex ? () => router.push(`/gym/exercise?id=${ex.id}`) : undefined} accessibilityLabel={ex ? `${ex.name} details` : undefined}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
              {ex ? <ExerciseThumb exercise={ex} size={36} /> : null}
              <AppText variant="bodyStrong" style={{ flex: 1 }}>{ex?.name ?? 'Deleted exercise'}</AppText>
              {prs.includes(we.exerciseId) ? <Badge label="PR" /> : null}
            </View>
            {we.sets.map((s, j) => <AppText key={j} tone="secondary">{j + 1}.  {setLabel(s, ex, unit)}</AppText>)}
          </Card>
        );
      })}
      {w.notes ? <Card><AppText variant="label" tone="secondary">Notes</AppText><AppText>{w.notes}</AppText></Card> : null}
      <Button label="Repeat this workout" icon="repeat" variant="secondary" onPress={repeat} />
      <ConfirmDialog visible={confirm} title="Delete this workout?" message="Its sets will be removed from your history and records." confirmLabel="Delete" destructive
        onCancel={() => setConfirm(false)} onConfirm={() => { setConfirm(false); g.deleteWorkout(w.id); goBack('/gym'); }} />
    </Screen>
  );
}
