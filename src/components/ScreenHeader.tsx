import React from 'react';
import { View } from 'react-native';
import { router } from 'expo-router';
import { useTheme } from '@/theme/ThemeProvider';
import { AppText } from './AppText';
import { IconButton } from './IconButton';

export interface ScreenHeaderProps {
  title?: string;
  /** Large title rendered below the bar (top-level screens). */
  largeTitle?: string;
  subtitle?: string;
  back?: boolean;
  onBack?: () => void;
  right?: React.ReactNode;
}

export function goBack(fallback: string = '/') {
  if (router.canGoBack()) router.back();
  else router.replace(fallback as never);
}

export function ScreenHeader({ title, largeTitle, subtitle, back = true, onBack, right }: ScreenHeaderProps) {
  const { spacing } = useTheme();
  return (
    <View style={{ paddingHorizontal: spacing.lg, paddingTop: spacing.sm, paddingBottom: largeTitle ? spacing.sm : spacing.md }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', minHeight: 44, gap: spacing.sm }}>
        {back ? <IconButton icon="chevronLeft" label="Back" onPress={onBack ?? (() => goBack())} /> : null}
        <View style={{ flex: 1 }}>
          {title ? (
            <AppText variant="bodyStrong" numberOfLines={1} align={back ? 'center' : 'left'} style={back ? { marginRight: right ? 0 : 44 } : undefined}>
              {title}
            </AppText>
          ) : null}
        </View>
        {right ? <View style={{ flexDirection: 'row', gap: spacing.xs }}>{right}</View> : null}
      </View>
      {largeTitle ? (
        <View style={{ paddingHorizontal: spacing.xs, marginTop: spacing.xs }}>
          <AppText variant="display" accessibilityRole="header">{largeTitle}</AppText>
          {subtitle ? <AppText tone="secondary" style={{ marginTop: 2 }}>{subtitle}</AppText> : null}
        </View>
      ) : null}
    </View>
  );
}
