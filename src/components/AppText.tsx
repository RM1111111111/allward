import React from 'react';
import { Text, type TextProps, type TextStyle } from 'react-native';
import { useTheme } from '@/theme/ThemeProvider';
import type { TypographyVariant } from '@/theme/tokens';

type Tone = 'primary' | 'secondary' | 'tertiary' | 'accent' | 'danger' | 'warning' | 'onAccent';

export interface AppTextProps extends TextProps {
  variant?: TypographyVariant;
  tone?: Tone;
  color?: string;
  align?: TextStyle['textAlign'];
}

export function AppText({ variant = 'body', tone = 'primary', color, align, style, ...rest }: AppTextProps) {
  const { typography, colors } = useTheme();
  const toneColor = {
    primary: colors.text,
    secondary: colors.textSecondary,
    tertiary: colors.textTertiary,
    accent: colors.accentText,
    danger: colors.danger,
    warning: colors.warning,
    onAccent: colors.onAccent,
  }[tone];
  return <Text {...rest} style={[typography[variant], { color: color ?? toneColor, textAlign: align }, style]} />;
}
