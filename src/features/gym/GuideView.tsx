import React from 'react';
import { View } from 'react-native';
import { AppText, Badge, Card, Icon } from '@/components';
import { useTheme } from '@/theme/ThemeProvider';
import { ensureContrast, mix } from '@/theme/color';
import { FEATURE_MAP } from '@/features/registry/features';
import { guideFor, MUSCLE_NAMES } from './guides';
import { alsoWorkedColor, MuscleMap } from './MuscleMap';
import { ExerciseDemo, hasDemo } from './ExerciseDemo';
import type { Exercise } from './types';
import type { Muscle } from './guides';

function MuscleGroup({ title, muscles, color, main }: { title: string; muscles: Muscle[]; color: string; main?: boolean }) {
  const { colors, scheme } = useTheme();
  if (!muscles.length) return null;
  const swatch = main ? color : alsoWorkedColor(colors.surface, color, scheme);
  return (
    <View style={{ flex: 1, minWidth: 120, gap: 8 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
        <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: swatch }} />
        <AppText variant="label" tone="secondary">{title}</AppText>
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
        {muscles.map((m) => <Badge key={m} label={MUSCLE_NAMES[m]} color={color} tone={main ? 'solid' : 'soft'} />)}
      </View>
    </View>
  );
}

function List({ title, items, icon, numbered }: { title: string; items: string[]; icon?: 'check' | 'warning' | 'star'; numbered?: boolean }) {
  const { colors, spacing } = useTheme();
  if (!items.length) return null;
  const color = FEATURE_MAP.gym.color;
  const ink = ensureContrast(color, colors.surface, 3);
  return (
    <View style={{ gap: spacing.sm }}>
      <AppText variant="label" tone="secondary">{title}</AppText>
      <Card style={{ gap: spacing.md }}>
        {items.map((t, i) => (
          <View key={i} style={{ flexDirection: 'row', gap: spacing.md, alignItems: 'flex-start' }}>
            {numbered ? (
              <View style={{ width: 24, height: 24, borderRadius: 12, backgroundColor: mix(colors.surface, color, 0.16), alignItems: 'center', justifyContent: 'center' }}>
                <AppText variant="caption" color={ink} style={{ fontFamily: 'Inter_600SemiBold' }}>{i + 1}</AppText>
              </View>
            ) : (
              <View style={{ width: 24, height: 24, alignItems: 'center', justifyContent: 'center' }}>
                <Icon name={icon ?? 'check'} size={16} color={icon === 'warning' ? colors.warning : ink} />
              </View>
            )}
            <AppText style={{ flex: 1, paddingTop: 1 }}>{t}</AppText>
          </View>
        ))}
      </Card>
    </View>
  );
}

/** Step-by-step instructions, muscles worked and common mistakes for an exercise. */
export function GuideView({ exercise, compact }: { exercise: Exercise; compact?: boolean }) {
  const { colors, spacing } = useTheme();
  const guide = guideFor(exercise.id);
  const color = FEATURE_MAP.gym.color;
  if (!guide) {
    return (
      <Card style={{ gap: spacing.sm }}>
        <AppText variant="bodyStrong">Your notes</AppText>
        <AppText tone={exercise.notes ? 'primary' : 'secondary'}>{exercise.notes || 'This is your own exercise. Edit it to add notes on how you do it — setup, cues, machine settings.'}</AppText>
      </Card>
    );
  }
  return (
    <View style={{ gap: spacing.lg }}>
      {hasDemo(exercise.id) ? <ExerciseDemo exercise={exercise} /> : null}
      <Card style={{ gap: spacing.md }}>
        <View style={{ alignItems: 'center', paddingTop: spacing.xs }}>
          <MuscleMap primary={guide.primary} secondary={guide.secondary} color={color} width={compact ? 250 : 296} />
        </View>
        <View style={{ height: 1, backgroundColor: colors.border }} />
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md }}>
          <MuscleGroup title="Main" muscles={guide.primary} color={color} main />
          <MuscleGroup title="Also worked" muscles={guide.secondary} color={color} />
        </View>
      </Card>
      <Card style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
        <View style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: mix(colors.surface, color, 0.16), alignItems: 'center', justifyContent: 'center' }}>
          <Icon name="dumbbell" size={20} color={ensureContrast(color, colors.surface, 3)} />
        </View>
        <View style={{ flex: 1, gap: 2 }}>
          <AppText variant="label" tone="tertiary">Equipment</AppText>
          <AppText variant="bodyStrong">{guide.equipment}</AppText>
        </View>
      </Card>
      <List title="How to do it" items={guide.steps} numbered />
      <List title="Form tips" items={guide.tips} icon="star" />
      <List title="Common mistakes" items={guide.mistakes} icon="warning" />
      <AppText variant="caption" tone="tertiary" align="center">General guidance, not a substitute for a qualified coach. Stop if you feel sharp pain.</AppText>
    </View>
  );
}
