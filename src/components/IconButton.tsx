import React from 'react';
import { Pressable } from 'react-native';
import { useTheme } from '@/theme/ThemeProvider';
import { Icon, type IconName } from './Icon';

export interface IconButtonProps {
  icon: IconName;
  label: string; // accessibility label (required — icon-only buttons must be described)
  onPress: () => void;
  variant?: 'plain' | 'filled' | 'accent';
  size?: number;
  color?: string;
  disabled?: boolean;
}

export function IconButton({ icon, label, onPress, variant = 'plain', size = 44, color, disabled }: IconButtonProps) {
  const { colors } = useTheme();
  const bg = variant === 'accent' ? colors.accent : variant === 'filled' ? colors.surface : 'transparent';
  const fg = color ?? (variant === 'accent' ? colors.onAccent : colors.text);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      disabled={disabled}
      hitSlop={6}
      style={({ pressed }) => ({
        width: size,
        height: size,
        borderRadius: size / 2,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: pressed && variant === 'plain' ? colors.surfacePressed : bg,
        opacity: disabled ? 0.4 : pressed ? 0.8 : 1,
        transform: [{ scale: pressed ? 0.94 : 1 }],
      })}
    >
      <Icon name={icon} size={Math.round(size * 0.48)} color={fg} />
    </Pressable>
  );
}
