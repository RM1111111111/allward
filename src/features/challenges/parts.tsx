import React from 'react';
import { Pressable, View } from 'react-native';
import { AppText, Badge, Icon } from '@/components';
import { useTheme } from '@/theme/ThemeProvider';
import { readableOn } from '@/theme/color';
import type { ChallengeStatus } from './logic';

export const STATUS_LABEL: Record<ChallengeStatus, string> = {
  upcoming: 'Starts soon', active: 'In progress', completed: 'Completed', failed: 'Missed a day', ended: 'Ended',
};

export function StatusBadge({ status, color }: { status: ChallengeStatus; color: string }) {
  const { colors } = useTheme();
  return <Badge label={STATUS_LABEL[status]} color={status === 'failed' ? colors.danger : status === 'ended' ? colors.textTertiary : color} />;
}

export function RuleCheck({ text, done, color, onPress, disabled }: { text: string; done: boolean; color: string; onPress: () => void; disabled?: boolean }) {
  const { colors, spacing } = useTheme();
  return (
    <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: done, disabled }} accessibilityLabel={text} onPress={onPress} disabled={disabled}
      style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingVertical: spacing.md, paddingHorizontal: spacing.lg, backgroundColor: pressed ? colors.surfacePressed : 'transparent', opacity: disabled ? 0.5 : 1 })}>
      <View style={{ width: 26, height: 26, borderRadius: 13, alignItems: 'center', justifyContent: 'center', backgroundColor: done ? color : 'transparent', borderWidth: 2, borderColor: done ? color : colors.border }}>
        {done ? <Icon name="check" size={16} color={readableOn(color)} /> : null}
      </View>
      <AppText style={{ flex: 1, textDecorationLine: done ? 'line-through' : 'none' }} tone={done ? 'secondary' : 'primary'}>{text}</AppText>
    </Pressable>
  );
}
