/** Layout helpers: section headers, list rows, grouped lists. */
import React from 'react';
import { Pressable, View } from 'react-native';
import { useTheme } from '@/theme/ThemeProvider';
import { AppText } from './AppText';
import { Icon, type IconName } from './Icon';

export function SectionHeader({ title, actionLabel, onAction }: { title: string; actionLabel?: string; onAction?: () => void }) {
  const { spacing } = useTheme();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: spacing.sm, paddingHorizontal: spacing.xxs }}>
      <AppText variant="label" tone="secondary" accessibilityRole="header">{title}</AppText>
      {actionLabel && onAction ? (
        <Pressable onPress={onAction} accessibilityRole="button" hitSlop={10}>
          <AppText variant="caption" tone="accent" style={{ fontFamily: 'Inter_500Medium' }}>{actionLabel}</AppText>
        </Pressable>
      ) : null}
    </View>
  );
}

/** Grouped list container — rows separated by hairlines, one rounded surface. */
export function ListGroup({ children }: { children: React.ReactNode }) {
  const { colors, radius, scheme } = useTheme();
  const items = React.Children.toArray(children).filter(Boolean);
  return (
    <View style={{ backgroundColor: colors.surface, borderRadius: radius.lg, overflow: 'hidden', borderWidth: scheme === 'light' ? 1 : 0, borderColor: colors.border }}>
      {items.map((child, i) => (
        <View key={i}>
          {i > 0 ? <View style={{ height: 1, backgroundColor: colors.border, marginLeft: 56, opacity: 0.6 }} /> : null}
          {child}
        </View>
      ))}
    </View>
  );
}

export function ListRow({
  icon, iconColor, leading, title, subtitle, value, onPress, right, chevron = !!onPress, destructive,
}: {
  icon?: IconName; iconColor?: string; /** A picture in place of the icon, e.g. an exercise's muscles. */ leading?: React.ReactNode;
  title: string; subtitle?: string; value?: string; onPress?: () => void; right?: React.ReactNode; chevron?: boolean; destructive?: boolean;
}) {
  const { colors, spacing } = useTheme();
  const content = (
    <View style={{ flexDirection: 'row', alignItems: 'center', minHeight: 56, paddingHorizontal: spacing.lg, paddingVertical: spacing.md, gap: spacing.md }}>
      {leading ?? null}
      {!leading && icon ? (
        <View style={{ width: 28, alignItems: 'center' }}>
          <Icon name={icon} size={20} color={destructive ? colors.danger : iconColor ?? colors.textSecondary} />
        </View>
      ) : null}
      <View style={{ flex: 1 }}>
        <AppText variant="body" tone={destructive ? 'danger' : 'primary'}>{title}</AppText>
        {subtitle ? <AppText variant="caption" tone="secondary" style={{ marginTop: 1 }}>{subtitle}</AppText> : null}
      </View>
      {value ? <AppText variant="caption" tone="secondary">{value}</AppText> : null}
      {right}
      {chevron ? <Icon name="chevronRight" size={18} color={colors.textTertiary} /> : null}
    </View>
  );
  if (!onPress) return content;
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={title} style={({ pressed }) => ({ backgroundColor: pressed ? colors.surfacePressed : 'transparent' })}>
      {content}
    </Pressable>
  );
}

export function Row({ children, gap = 12, style }: { children: React.ReactNode; gap?: number; style?: object }) {
  return <View style={[{ flexDirection: 'row', alignItems: 'center', gap }, style]}>{children}</View>;
}
