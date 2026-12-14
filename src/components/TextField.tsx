import React, { useState } from 'react';
import { TextInput, View, type TextInputProps } from 'react-native';
import { useTheme } from '@/theme/ThemeProvider';
import { AppText } from './AppText';
import { Icon, type IconName } from './Icon';

export interface TextFieldProps extends TextInputProps {
  label?: string;
  hint?: string;
  error?: string | null;
  icon?: IconName;
}

export function TextField({ label, hint, error, icon, style, multiline, ...rest }: TextFieldProps) {
  const { colors, radius, spacing, typography } = useTheme();
  const [focused, setFocused] = useState(false);
  return (
    <View style={{ gap: spacing.xs + 2 }}>
      {label ? <AppText variant="label" tone="secondary">{label}</AppText> : null}
      <View
        style={{
          flexDirection: 'row',
          alignItems: multiline ? 'flex-start' : 'center',
          backgroundColor: colors.surface,
          borderRadius: radius.md,
          paddingHorizontal: spacing.lg,
          minHeight: multiline ? 96 : 52,
          borderWidth: 1,
          borderColor: error ? colors.danger : focused ? colors.accent : colors.border,
          gap: spacing.sm,
        }}
      >
        {icon ? <Icon name={icon} size={18} color={colors.textSecondary} /> : null}
        <TextInput
          placeholderTextColor={colors.textTertiary}
          selectionColor={colors.accent}
          onFocus={(e) => {
            setFocused(true);
            rest.onFocus?.(e);
          }}
          onBlur={(e) => {
            setFocused(false);
            rest.onBlur?.(e);
          }}
          multiline={multiline}
          accessibilityLabel={label ?? rest.placeholder}
          {...rest}
          style={[
            typography.body,
            { flex: 1, color: colors.text, paddingVertical: multiline ? spacing.md : 0, minHeight: multiline ? 96 : 50, textAlignVertical: multiline ? 'top' : 'center' },
            // Remove browser focus outline on web; the border shows focus instead.
            { outlineStyle: 'none' } as object,
            style,
          ]}
        />
      </View>
      {error ? <AppText variant="caption" tone="danger" accessibilityLiveRegion="polite">{error}</AppText> : hint ? <AppText variant="caption" tone="tertiary">{hint}</AppText> : null}
    </View>
  );
}
