import React, { useState } from 'react';
import { View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { AppText, Button, Card, FormScreen, IconButton, Stepper, TextField } from '@/components';
import { useGym } from '@/state';
import { useTheme } from '@/theme/ThemeProvider';
import { findExercise } from '@/features/gym/logic';
import { ExercisePickerSheet, ExerciseThumb } from '@/features/gym/parts';
import type { RoutineExercise } from '@/features/gym/types';

export default function RoutineEdit() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const { spacing } = useTheme();
  const existing = useGym((s) => s.routines.find((r) => r.id === id));
  const custom = useGym((s) => s.customExercises);
  const { addRoutine, updateRoutine, deleteRoutine } = useGym.getState();
  const [name, setName] = useState(existing?.name ?? '');
  const [items, setItems] = useState<RoutineExercise[]>(existing?.exercises ?? []);
  const [picker, setPicker] = useState(false);
  const patch = (i: number, p: Partial<RoutineExercise>) => setItems((xs) => xs.map((x, j) => (j === i ? { ...x, ...p } : x)));

  return (
    <FormScreen title={existing ? 'Edit routine' : 'New routine'} saveLabel={existing ? 'Save changes' : 'Save routine'} fallback="/gym"
      onSave={() => {
        if (!name.trim()) return 'Give the routine a name.';
        if (!items.length) return 'Add at least one exercise.';
        if (existing) updateRoutine(existing.id, { name: name.trim(), exercises: items });
        else addRoutine({ name, exercises: items });
      }}
      onDelete={existing ? () => deleteRoutine(existing.id) : undefined} deleteTitle="Delete this routine?" deleteMessage="Workouts you did with it are kept.">
      <TextField label="Name" value={name} onChangeText={setName} placeholder="e.g. Push day" maxLength={40} autoFocus={!existing} />
      {items.map((it, i) => {
        const ex = findExercise(custom, it.exerciseId);
        return (
          <Card key={`${it.exerciseId}-${i}`} style={{ gap: spacing.sm }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
              {ex ? <ExerciseThumb exercise={ex} size={40} /> : null}
              <AppText variant="bodyStrong" style={{ flex: 1 }}>{ex?.name ?? 'Deleted exercise'}</AppText>
              <IconButton icon="arrowUp" label={`Move ${ex?.name} up`} size={34} disabled={i === 0} onPress={() => setItems((xs) => { const c = [...xs]; [c[i - 1], c[i]] = [c[i], c[i - 1]]; return c; })} />
              <IconButton icon="close" label={`Remove ${ex?.name}`} size={34} onPress={() => setItems((xs) => xs.filter((_, j) => j !== i))} />
            </View>
            <Stepper label="Sets" value={it.sets} onChange={(n) => patch(i, { sets: n })} min={1} max={12} />
            <Stepper label={ex?.kind === 'time' ? 'Seconds' : 'Reps'} value={it.reps} onChange={(n) => patch(i, { reps: n })} min={1} max={ex?.kind === 'time' ? 3600 : 100} step={ex?.kind === 'time' ? 15 : 1} />
          </Card>
        );
      })}
      <Button label="Add exercise" icon="plus" variant="secondary" onPress={() => setPicker(true)} />
      <ExercisePickerSheet visible={picker} onClose={() => setPicker(false)} custom={custom}
        onPick={(e) => setItems((xs) => [...xs, { exerciseId: e.id, sets: 3, reps: e.kind === 'time' ? 60 : 10 }])}
        onCreate={() => { setPicker(false); router.push('/gym/exercise-edit'); }} />
    </FormScreen>
  );
}
