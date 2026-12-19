import React from 'react';
import { Pressable, View, type ViewStyle } from 'react-native';
import { useTheme } from '@/theme/ThemeProvider';

export interface CardProps {
  children: React.ReactNode;
  onPress?: () => void;
  accessibilityLabel?: string;
  style?: ViewStyle;
  padding?: number;
  tint?: string; // optional subtle tinted background
}

export function Card({ children, onPress, accessibilityLabel, style, padding, tint }: CardProps) {
  const { colors, radius, spacing, scheme } = useTheme();
  const base: ViewStyle = {
    backgroundColor: tint ?? colors.surface,
    borderRadius: radius.lg,
    padding: padding ?? spacing.lg + 2,
    // Light mode needs a hairline to separate white cards from the background.
    borderWidth: scheme === 'light' ? 1 : 0,
    borderColor: colors.border,
  };
  if (!onPress) return <View style={[base, style]}>{children}</View>;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      style={({ pressed }) => [base, { backgroundColor: pressed ? colors.surfacePressed : base.backgroundColor, transform: [{ scale: pressed ? 0.985 : 1 }] }, style]}
    >
      {children}
    </Pressable>
  );
}
