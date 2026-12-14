import React from 'react';
import { ScrollView, View, type ScrollViewProps, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '@/theme/ThemeProvider';
import { AccentGlow } from './Brand';

export const TAB_BAR_SPACE = 104;

export interface ScreenProps extends Omit<ScrollViewProps, 'contentContainerStyle'> {
  children: React.ReactNode;
  /** Pinned above scroll content (e.g. a ScreenHeader). */
  header?: React.ReactNode;
  /** Pinned below scroll content (e.g. a save button). */
  footer?: React.ReactNode;
  scroll?: boolean;
  /** Leave room for the floating tab bar. */
  tabBarSpace?: boolean;
  contentStyle?: ViewStyle;
  /** Subtle accent glow at the top (hero screens). */
  glow?: boolean;
}

export function Screen({ children, header, footer, scroll = true, tabBarSpace = false, contentStyle, glow, ...rest }: ScreenProps) {
  const { colors, spacing } = useTheme();
  const insets = useSafeAreaInsets();
  const bottom = (tabBarSpace ? TAB_BAR_SPACE : spacing.xl) + (footer ? 0 : insets.bottom);
  const content: ViewStyle = { paddingHorizontal: spacing.xl - 4, paddingBottom: bottom, gap: spacing.lg, ...contentStyle };
  return (
    <View style={{ flex: 1, backgroundColor: colors.background, paddingTop: insets.top }}>
      {glow ? <AccentGlow height={320} opacity={0.12} /> : null}
      {header}
      {scroll ? (
        <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false} contentContainerStyle={content} {...rest}>
          {children}
        </ScrollView>
      ) : (
        <View style={[{ flex: 1 }, content]}>{children}</View>
      )}
      {footer ? (
        <View style={{ paddingHorizontal: spacing.xl - 4, paddingTop: spacing.md, paddingBottom: insets.bottom + spacing.md, backgroundColor: colors.background }}>
          {footer}
        </View>
      ) : null}
    </View>
  );
}
