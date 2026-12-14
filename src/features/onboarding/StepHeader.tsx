import React from 'react';
import { View } from 'react-native';
import { AppText, IconButton } from '@/components';
import { goBack } from '@/components/ScreenHeader';
import { useTheme } from '@/theme/ThemeProvider';

export function StepHeader({ step, total, title, subtitle }: { step: number; total: number; title: string; subtitle?: string }) {
  const { colors, spacing } = useTheme();
  return (
    <View style={{ paddingHorizontal: spacing.lg, paddingTop: spacing.sm, gap: spacing.lg, paddingBottom: spacing.md }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
        <IconButton icon="chevronLeft" label="Back" onPress={() => goBack('/welcome')} />
        <View style={{ flex: 1, flexDirection: 'row', gap: 6, marginRight: 44 }} accessibilityLabel={`Step ${step} of ${total}`}>
          {Array.from({ length: total }, (_, i) => (
            <View key={i} style={{ flex: 1, height: 3, borderRadius: 2, backgroundColor: i < step ? colors.accent : colors.track }} />
          ))}
        </View>
      </View>
      <View style={{ paddingHorizontal: spacing.xs, gap: 6 }}>
        <AppText variant="title" accessibilityRole="header">{title}</AppText>
        {subtitle ? <AppText tone="secondary">{subtitle}</AppText> : null}
      </View>
    </View>
  );
}
