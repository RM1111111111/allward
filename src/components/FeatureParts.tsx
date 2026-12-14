/** Pieces shared by feature overview screens. */
import React from 'react';
import { Pressable, View } from 'react-native';
import { useTheme } from '@/theme/ThemeProvider';
import { addDays, formatDayLong, type DateKey } from '@/utilities/dates';
import { AppText } from './AppText';
import { Icon } from './Icon';
import { IconButton } from './IconButton';
import { Notice } from './Feedback';

/** Honest list of what a feature doesn't do yet. */
export function ComingLater({ items }: { items: string[] }) {
  if (!items.length) return null;
  return <Notice icon="hourglass" title="Coming later" message={items.join(' · ')} />;
}

/** ‹ Today › day switcher. Future days can be blocked. */
export function DayNav({ date, onChange, today, allowFuture = false }: { date: DateKey; onChange: (d: DateKey) => void; today: DateKey; allowFuture?: boolean }) {
  const { spacing } = useTheme();
  const label = date === today ? 'Today' : date === addDays(today, -1) ? 'Yesterday' : date === addDays(today, 1) ? 'Tomorrow' : formatDayLong(date);
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
      <IconButton icon="chevronLeft" label="Previous day" variant="filled" size={36} onPress={() => onChange(addDays(date, -1))} />
      <Pressable style={{ flex: 1, alignItems: 'center' }} onPress={() => onChange(today)} accessibilityRole="button" accessibilityLabel={`${label}. Go to today`}>
        <AppText variant="bodyStrong">{label}</AppText>
      </Pressable>
      <IconButton icon="chevronRight" label="Next day" variant="filled" size={36} disabled={!allowFuture && date >= today} onPress={() => onChange(addDays(date, 1))} />
    </View>
  );
}

/** Big round quick action used for "Start", "Log", etc. */
export function QuickAction({ icon, label, onPress, color }: { icon: Parameters<typeof Icon>[0]['name']; label: string; onPress: () => void; color?: string }) {
  const { colors, radius, spacing } = useTheme();
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={label}
      style={({ pressed }) => ({ flex: 1, alignItems: 'center', gap: spacing.xs, paddingVertical: spacing.md, borderRadius: radius.lg, backgroundColor: pressed ? colors.surfacePressed : colors.surface })}>
      <Icon name={icon} size={22} color={color ?? colors.accentText} />
      <AppText variant="caption" style={{ fontFamily: 'Inter_500Medium' }}>{label}</AppText>
    </Pressable>
  );
}
