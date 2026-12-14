import React from 'react';
import { Pressable, View } from 'react-native';
import { router } from 'expo-router';
import { AppText, Icon } from '@/components';
import { useTheme } from '@/theme/ThemeProvider';
import { readableOn } from '@/theme/color';
import type { CompletionStatus, Habit } from './types';

export function HabitRow({ habit, status, streak, onToggle, subtitle }: { habit: Habit; status?: CompletionStatus; streak: number; onToggle: () => void; subtitle: string }) {
  const { colors, radius, spacing } = useTheme();
  const done = status === 'done';
  const rest = status === 'rest';
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', backgroundColor: colors.surface, borderRadius: radius.lg, paddingLeft: spacing.lg, paddingRight: spacing.sm, minHeight: 68 }}>
      <Pressable onPress={() => router.push(`/habits/${habit.id}`)} style={{ flex: 1, paddingVertical: spacing.md }} accessibilityRole="button" accessibilityLabel={`${habit.name}, ${streak} day streak. Open details`}>
        <AppText variant="bodyStrong" tone={done ? 'secondary' : 'primary'}>{habit.name}</AppText>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 2 }}>
          {streak > 0 ? (<><Icon name="flame" size={12} color={colors.textSecondary} /><AppText variant="caption" tone="secondary">{streak}</AppText><AppText variant="caption" tone="tertiary">·</AppText></>) : null}
          <AppText variant="caption" tone={rest ? 'accent' : 'tertiary'}>{rest ? 'Rest day' : subtitle}</AppText>
        </View>
      </Pressable>
      <Pressable
        onPress={onToggle}
        accessibilityRole="checkbox"
        accessibilityState={{ checked: done }}
        accessibilityLabel={`Mark ${habit.name} ${done ? 'not done' : 'done'}`}
        hitSlop={8}
        style={{ width: 52, height: 52, alignItems: 'center', justifyContent: 'center' }}
      >
        <View style={{ width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center', backgroundColor: done ? habit.color : 'transparent', borderWidth: done ? 0 : 1.5, borderColor: rest ? colors.textTertiary : habit.color }}>
          {done ? <Icon name="check" size={18} color={readableOn(habit.color)} strokeWidth={2.6} /> : rest ? <Icon name="minus" size={16} color={colors.textTertiary} /> : null}
        </View>
      </Pressable>
    </View>
  );
}
