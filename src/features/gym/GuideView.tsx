import React from 'react';
import { View } from 'react-native';
import { AppText, Badge, Card, Icon } from '@/components';
import { useTheme } from '@/theme/ThemeProvider';
import { FEATURE_MAP } from '@/features/registry/features';
import { guideFor, MUSCLE_NAMES } from './guides';
import { MuscleMap } from './MuscleMap';
import type { Exercise } from './types';

function List({ title, items, icon, numbered }: { title: string; items: string[]; icon?: 'check' | 'warning' | 'star'; numbered?: boolean }) {
  const { colors, spacing } = useTheme();
  if (!items.length) return null;
  return (
    <View style={{ gap: spacing.sm }}>
      <AppText variant="label" tone="secondary">{title}</AppText>
      {items.map((t, i) => (
        <View key={i} style={{ flexDirection: 'row', gap: spacing.sm, alignItems: 'flex-start' }}>
          {numbered ? (
            <View style={{ width: 22, height: 22, borderRadius: 11, backgroundColor: colors.track, alignItems: 'center', justifyContent: 'center', marginTop: 1 }}>
              <AppText variant="caption" tone="secondary">{i + 1}</AppText>
            </View>
          ) : (
            <View style={{ marginTop: 2 }}><Icon name={icon ?? 'check'} size={16} color={icon === 'warning' ? colors.warning : FEATURE_MAP.gym.color} /></View>
          )}
          <AppText style={{ flex: 1 }}>{t}</AppText>
        </View>
      ))}
    </View>
  );
}

/** Step-by-step instructions, muscles worked and common mistakes for an exercise. */
export function GuideView({ exercise, compact }: { exercise: Exercise; compact?: boolean }) {
  const { spacing } = useTheme();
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
      <Card style={{ gap: spacing.md, alignItems: 'center' }}>
        <MuscleMap primary={guide.primary} secondary={guide.secondary} color={color} width={compact ? 240 : 290} />
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, justifyContent: 'center' }}>
          {guide.primary.map((m) => <Badge key={m} label={MUSCLE_NAMES[m]} color={color} tone="solid" />)}
          {guide.secondary.map((m) => <Badge key={m} label={MUSCLE_NAMES[m]} color={color} />)}
        </View>
        <AppText variant="caption" tone="tertiary">Bright = main muscles · faint = also worked</AppText>
      </Card>
      <AppText variant="caption" tone="secondary">Equipment: {guide.equipment}</AppText>
      <List title="How to do it" items={guide.steps} numbered />
      <List title="Form tips" items={guide.tips} icon="star" />
      <List title="Common mistakes" items={guide.mistakes} icon="warning" />
      <AppText variant="caption" tone="tertiary">General guidance, not a substitute for a qualified coach. Stop if you feel sharp pain. Video demos come later.</AppText>
    </View>
  );
}
