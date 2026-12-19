import React, { useEffect, useState } from 'react';
import { TextInput, View } from 'react-native';
import { AppText, Chip, ChipRow, EmptyState, ListGroup, ListRow, Sheet, TextField } from '@/components';
import { useTheme } from '@/theme/ThemeProvider';
import { formatNumber, parseNumber } from '@/utilities/format';
import { allExercises, searchExercises } from './logic';
import { MUSCLE_GROUPS, type Exercise, type MuscleGroup } from './types';
import { exerciseMuscles } from './guides';
import { MuscleThumb } from './MuscleMap';
import { FEATURE_MAP } from '@/features/registry/features';

/** Small inline number box for set rows. Keeps typed text; reports parsed number or null. */
export function CompactNumber({ value, onChange, label, decimals = 2, placeholder, width = 64 }: {
  value: number | null; onChange: (n: number | null) => void; label: string; decimals?: number; placeholder?: string; width?: number;
}) {
  const { colors, radius, typography } = useTheme();
  const [text, setText] = useState(value === null ? '' : formatNumber(value, decimals));
  useEffect(() => {
    if (parseNumber(text) !== value) setText(value === null ? '' : formatNumber(value, decimals));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);
  return (
    <TextInput
      value={text}
      accessibilityLabel={label}
      placeholder={placeholder ?? '–'}
      placeholderTextColor={colors.textTertiary}
      selectionColor={colors.accent}
      keyboardType={decimals > 0 ? 'decimal-pad' : 'number-pad'}
      onChangeText={(t) => {
        setText(t);
        const n = parseNumber(t);
        onChange(n === null || n < 0 ? null : Math.round(n * 10 ** decimals) / 10 ** decimals);
      }}
      style={[typography.bodyStrong, { width, height: 40, textAlign: 'center', color: colors.text, backgroundColor: colors.surfaceRaised, borderRadius: radius.sm, borderWidth: 1, borderColor: colors.border }]}
    />
  );
}

/** The exercise's muscle picture, in the Gym colour. */
export function ExerciseThumb({ exercise, size }: { exercise: Pick<Exercise, 'id' | 'muscle'>; size?: number }) {
  const m = exerciseMuscles(exercise);
  return <MuscleThumb primary={m.primary} secondary={m.secondary} color={FEATURE_MAP.gym.color} size={size} />;
}

export function muscleLabel(m: MuscleGroup): string {
  return MUSCLE_GROUPS.find((g) => g.value === m)?.label ?? m;
}

export function ExerciseList({ exercises, onPick, emptyAction }: { exercises: Exercise[]; onPick: (e: Exercise) => void; emptyAction?: () => void }) {
  const [q, setQ] = useState('');
  const [muscle, setMuscle] = useState<MuscleGroup | null>(null);
  const results = searchExercises(exercises, q, muscle);
  return (
    <View style={{ gap: 12 }}>
      <TextField icon="search" value={q} onChangeText={setQ} placeholder="Search exercises" accessibilityLabel="Search exercises" />
      <ChipRow>
        <Chip label="All" selected={muscle === null} onPress={() => setMuscle(null)} />
        {MUSCLE_GROUPS.map((g) => <Chip key={g.value} label={g.label} selected={muscle === g.value} onPress={() => setMuscle(muscle === g.value ? null : g.value)} />)}
      </ChipRow>
      {results.length ? (
        <ListGroup>
          {results.map((e) => <ListRow key={e.id} leading={<ExerciseThumb exercise={e} />} title={e.name} subtitle={`${muscleLabel(e.muscle)}${e.custom ? ' · Custom' : ''}${e.kind === 'time' ? ' · Timed' : e.kind === 'bodyweight' ? ' · Bodyweight' : ''}`} onPress={() => onPick(e)} />)}
        </ListGroup>
      ) : (
        <EmptyState icon="search" title="No exercises found" message="Try another word, or add your own exercise." actionLabel={emptyAction ? 'Add custom exercise' : undefined} onAction={emptyAction} />
      )}
    </View>
  );
}

export function ExercisePickerSheet({ visible, onClose, onPick, custom, onCreate }: { visible: boolean; onClose: () => void; onPick: (e: Exercise) => void; custom: Exercise[]; onCreate?: () => void }) {
  return (
    <Sheet visible={visible} onClose={onClose} title="Add exercise">
      {visible ? <ExerciseList exercises={allExercises(custom)} onPick={(e) => { onPick(e); onClose(); }} emptyAction={onCreate} /> : null}
      {onCreate ? <AppText variant="caption" tone="accent" onPress={onCreate} accessibilityRole="button">+ Create a custom exercise</AppText> : null}
    </Sheet>
  );
}
