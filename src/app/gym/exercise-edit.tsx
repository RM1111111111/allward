import React, { useState } from 'react';
import { useLocalSearchParams } from 'expo-router';
import { Chip, ChipRow, FormScreen, SectionHeader, SegmentedControl, TextField } from '@/components';
import { useGym } from '@/state';
import { MUSCLE_GROUPS, type ExerciseKind, type MuscleGroup } from '@/features/gym/types';
import { allExercises } from '@/features/gym/logic';

export default function ExerciseEdit() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const existing = useGym((s) => s.customExercises.find((x) => x.id === id));
  const custom = useGym((s) => s.customExercises);
  const { addExercise, updateExercise, deleteExercise } = useGym.getState();
  const [name, setName] = useState(existing?.name ?? '');
  const [muscle, setMuscle] = useState<MuscleGroup>(existing?.muscle ?? 'chest');
  const [kind, setKind] = useState<ExerciseKind>(existing?.kind ?? 'weight');
  const [notes, setNotes] = useState(existing?.notes ?? '');
  return (
    <FormScreen title={existing ? 'Edit exercise' : 'New exercise'} saveLabel={existing ? 'Save changes' : 'Add exercise'} fallback="/gym/exercises"
      onSave={() => {
        const n = name.trim();
        if (!n) return 'Give the exercise a name.';
        if (allExercises(custom).some((e) => e.id !== existing?.id && e.name.toLowerCase() === n.toLowerCase())) return 'An exercise with that name already exists.';
        if (existing) updateExercise(existing.id, { name: n, muscle, kind, notes: notes.trim() || undefined });
        else addExercise({ name: n, muscle, kind, notes: notes.trim() || undefined });
      }}
      onDelete={existing ? () => deleteExercise(existing.id) : undefined} deleteTitle="Delete this exercise?"
      deleteMessage="It’s removed from your routines. Past workouts keep their sets.">
      <TextField label="Name" value={name} onChangeText={setName} placeholder="e.g. Landmine press" maxLength={50} autoFocus={!existing} />
      <SectionHeader title="Muscle group" />
      <ChipRow>{MUSCLE_GROUPS.map((g) => <Chip key={g.value} label={g.label} selected={muscle === g.value} onPress={() => setMuscle(g.value)} />)}</ChipRow>
      <SectionHeader title="Logged as" />
      <SegmentedControl<ExerciseKind> options={[{ value: 'weight', label: 'Weight × reps' }, { value: 'bodyweight', label: 'Bodyweight' }, { value: 'time', label: 'Time' }]} value={kind} onChange={setKind} />
      <TextField label="How you do it (optional)" value={notes} onChangeText={setNotes} multiline maxLength={1000} placeholder="Setup, cues, machine settings…" />
    </FormScreen>
  );
}
