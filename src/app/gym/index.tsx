import React from 'react';
import { View } from 'react-native';
import { router } from 'expo-router';
import { AppText, BarChart, Button, Card, ComingLater, EmptyState, Icon, IconButton, ListGroup, ListRow, Screen, ScreenHeader, SectionHeader, SegmentedControl, StatsCard, Stepper } from '@/components';
import { usePhotos, useGym, usePreferences } from '@/state';
import { useNow } from '@/hooks/useToday';
import { useTicker } from '@/hooks/useTicker';
import { useTheme } from '@/theme/ThemeProvider';
import { doneSets, exercisesFromRoutine, findExercise, gymStreakWeeks, lastPerformance, toDisplayWeight, weekWorkoutDays, workoutMinutes, workoutVolume, workoutsBetween } from '@/features/gym/logic';
import { addDays, formatDayShort, formatDuration, formatTime, startOfWeek, WEEKDAY_LETTER, WEEKDAY_SHORT, weekday } from '@/utilities/dates';
import { formatNumber } from '@/utilities/format';
import { byDateDesc } from '@/state/helpers';
import { FEATURE_MAP } from '@/features/registry/features';
import type { WeightUnit } from '@/features/gym/types';

export default function GymOverview() {
  const notif = usePreferences((s) => s.notifications);
  const { colors, spacing } = useTheme();
  const photoCount = usePhotos((s) => s.photos.length);
  const { today } = useNow();
  const { workouts, routines, customExercises, unit, restSeconds } = useGym();
  const { startWorkout, setUnit, setRestSeconds } = useGym.getState();
  const active = workouts.find((w) => w.endedAt === null);
  const now = useTicker(!!active, 30_000);
  const finished = workouts.filter((w) => w.endedAt).sort(byDateDesc((w) => w.startedAt));
  const ws = startOfWeek(today);
  const thisWeek = workoutsBetween(workouts, ws, addDays(ws, 6));
  const week = weekWorkoutDays(workouts, today);
  const color = FEATURE_MAP.gym.color;

  const begin = (routineId?: string) => {
    if (active) { router.push(`/gym/workout?id=${active.id}`); return; }
    const r = routines.find((x) => x.id === routineId);
    const id = startWorkout({ name: r?.name ?? 'Workout', date: today, routineId: r?.id ?? null, exercises: r ? exercisesFromRoutine(r, (exId) => lastPerformance(workouts, exId), (exId) => findExercise(customExercises, exId)?.kind === 'time') : [] });
    router.push(`/gym/workout?id=${id}`);
  };

  return (
    <Screen header={<ScreenHeader largeTitle="Gym" right={<IconButton icon="dumbbell" label="Exercise library" onPress={() => router.push('/gym/exercises')} />} />}>
      {active ? (
        <Card onPress={() => router.push(`/gym/workout?id=${active.id}`)} accessibilityLabel="Continue workout" style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md, borderWidth: 1, borderColor: colors.accent }}>
          <Icon name="dumbbell" size={22} color={colors.accentText} />
          <View style={{ flex: 1 }}>
            <AppText variant="bodyStrong">{active.name} in progress</AppText>
            <AppText variant="caption" tone="secondary">{formatDuration(workoutMinutes(active, now))} · {doneSets(active)} sets done</AppText>
          </View>
          <AppText variant="caption" tone="accent">Continue</AppText>
        </Card>
      ) : (
        <Button label="Start empty workout" icon="play" onPress={() => begin()} />
      )}

      {finished.length ? (
        <>
          <StatsCard items={[
            { value: String(thisWeek.length), label: 'This week' },
            { value: formatNumber(toDisplayWeight(thisWeek.reduce((n, w) => n + workoutVolume(w), 0), unit), 0), label: `Volume (${unit})` },
            { value: String(gymStreakWeeks(workouts, today)), label: 'Week streak' },
          ]} />
          <Card style={{ gap: spacing.md }}>
            <AppText variant="label" tone="secondary">Workouts this week</AppText>
            <BarChart color={color} data={week.map((d) => ({ label: WEEKDAY_LETTER[weekday(d.date)], value: d.count ? 1 : 0, highlight: d.date === today }))} />
          </Card>
        </>
      ) : null}

      <SectionHeader title="Routines" actionLabel="New" onAction={() => router.push('/gym/routine-edit')} />
      {routines.length ? (
        <ListGroup>
          {routines.map((r) => (
            <ListRow key={r.id} title={r.name} subtitle={r.exercises.map((e) => findExercise(customExercises, e.exerciseId)?.name).filter(Boolean).slice(0, 3).join(', ') + (r.exercises.length > 3 ? ` +${r.exercises.length - 3}` : '') || 'No exercises'}
              onPress={() => router.push(`/gym/routine-edit?id=${r.id}`)} chevron={false}
              right={<IconButton icon="play" label={`Start ${r.name}`} variant="filled" size={36} onPress={() => begin(r.id)} />} />
          ))}
        </ListGroup>
      ) : (
        <AppText variant="caption" tone="secondary">Save a routine (e.g. Push, Pull, Legs) to start it in one tap with last time’s weights filled in.</AppText>
      )}

      <SectionHeader title="History" />
      {finished.length ? (
        <ListGroup>
          {finished.slice(0, 12).map((w) => (
            <ListRow key={w.id} title={w.name} subtitle={`${formatDayShort(w.date)} · ${formatDuration(workoutMinutes(w))} · ${doneSets(w)} sets · ${formatNumber(toDisplayWeight(workoutVolume(w), unit), 0)} ${unit}`} onPress={() => router.push(`/gym/workout?id=${w.id}`)} />
          ))}
        </ListGroup>
      ) : (
        <EmptyState icon="dumbbell" title="No workouts yet" message="Start a workout, add exercises and tick off each set. Personal records are worked out for you." />
      )}

      <ListGroup>
        <ListRow icon="book" title="Exercise guides" subtitle="How to do each exercise, muscles worked" onPress={() => router.push('/gym/exercises')} />
        <ListRow icon="bell" title="Workout reminders" subtitle={notif.enabled && notif.categories.training && notif.workout ? `${notif.workout.days.map((d) => WEEKDAY_SHORT[d]).join(', ') || 'No days'} · ${formatTime(notif.workout.timeMin)}` : 'Off'} onPress={() => router.push('/settings/notifications')} />
        <ListRow icon="camera" title="Progress photos" subtitle="Private · stays on this device" value={photoCount ? String(photoCount) : undefined} onPress={() => router.push('/gym/photos')} />
      </ListGroup>

      <SectionHeader title="Settings" />
      <SegmentedControl<WeightUnit> options={[{ value: 'kg', label: 'Kilograms' }, { value: 'lb', label: 'Pounds' }]} value={unit} onChange={setUnit} />
      <Stepper label="Rest timer" value={restSeconds} onChange={setRestSeconds} min={15} max={600} step={15} format={(s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`} />
      <ComingLater items={['Exercise demo videos (licensed video library)', 'Plate calculator', 'Saving workouts to Apple Health / Health Connect', 'AI program suggestions']} />
    </Screen>
  );
}
