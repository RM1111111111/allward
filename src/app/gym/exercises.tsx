import React from 'react';
import { router } from 'expo-router';
import { IconButton, Screen, ScreenHeader } from '@/components';
import { useGym } from '@/state';
import { allExercises } from '@/features/gym/logic';
import { ExerciseList } from '@/features/gym/parts';

export default function ExerciseLibrary() {
  const custom = useGym((s) => s.customExercises);
  return (
    <Screen header={<ScreenHeader title="Exercises" right={<IconButton icon="plus" label="New custom exercise" variant="accent" onPress={() => router.push('/gym/exercise-edit')} />} />}>
      <ExerciseList exercises={allExercises(custom)} onPick={(e) => router.push(`/gym/exercise?id=${e.id}`)} emptyAction={() => router.push('/gym/exercise-edit')} />
    </Screen>
  );
}
