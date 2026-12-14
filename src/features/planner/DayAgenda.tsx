import React from 'react';
import { Pressable, View } from 'react-native';
import { router } from 'expo-router';
import { AppText, Icon } from '@/components';
import { useTheme } from '@/theme/ThemeProvider';
import { formatDuration, formatTime, type DateKey } from '@/utilities/dates';
import type { Availability } from './logic';
import { CATEGORY_META } from './types';

/**
 * Timeline agenda: commitments and real free gaps in chronological order.
 * Free blocks come from the deterministic availability engine.
 */
export function DayAgenda({ date, availability }: { date: DateKey; availability: Availability }) {
  const { colors, radius, spacing } = useTheme();
  const conflictIds = new Set(availability.conflicts.flatMap((c) => [c.a.event.id, c.b.event.id]));
  type Item = { kind: 'event'; start: number; end: number; o: Availability['occurrences'][number] } | { kind: 'free'; start: number; end: number };
  const items: Item[] = [
    ...availability.occurrences.map((o) => ({ kind: 'event' as const, start: o.start, end: o.end, o })),
    ...availability.free.map((f) => ({ kind: 'free' as const, start: f.start, end: f.end })),
  ].sort((a, b) => a.start - b.start || (a.kind === 'event' ? -1 : 1));

  if (items.length === 0) return <AppText tone="secondary" align="center">No waking hours left today.</AppText>;

  return (
    <View style={{ gap: spacing.sm }}>
      {items.map((it, i) => (
        <View key={i} style={{ flexDirection: 'row', gap: spacing.md }}>
          <View style={{ width: 46, paddingTop: spacing.md }}>
            <AppText variant="caption" tone="secondary">{formatTime(it.start)}</AppText>
            <AppText variant="caption" tone="tertiary" style={{ fontSize: 11 }}>{formatTime(it.end)}</AppText>
          </View>
          {it.kind === 'event' ? (
            <Pressable
              onPress={() => router.push({ pathname: '/planner/event', params: { id: it.o.event.id, date } })}
              accessibilityRole="button"
              accessibilityLabel={`${it.o.event.title}, ${formatTime(it.start)} to ${formatTime(it.end)}`}
              style={({ pressed }) => ({ flex: 1, flexDirection: 'row', borderRadius: radius.md, backgroundColor: pressed ? colors.surfacePressed : colors.surface, overflow: 'hidden', minHeight: 60 })}
            >
              <View style={{ width: 4, backgroundColor: CATEGORY_META[it.o.event.category].color }} />
              <View style={{ flex: 1, padding: spacing.md, gap: 2 }}>
                <AppText variant="bodyStrong" numberOfLines={1}>{it.o.event.title}</AppText>
                <AppText variant="caption" tone="secondary">
                  {CATEGORY_META[it.o.event.category].label} · {formatDuration(it.end - it.start)}
                  {it.o.event.kind === 'flexible' ? ' · Flexible' : ''}
                  {it.o.event.travelBeforeMin || it.o.event.travelAfterMin ? ` · +${it.o.event.travelBeforeMin + it.o.event.travelAfterMin}m travel` : ''}
                </AppText>
                {conflictIds.has(it.o.event.id) ? (
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                    <Icon name="warning" size={12} color={colors.danger} />
                    <AppText variant="caption" tone="danger">Overlaps another commitment</AppText>
                  </View>
                ) : null}
              </View>
            </Pressable>
          ) : (
            <Pressable
              onPress={() => router.push({ pathname: '/planner/event', params: { date, start: String(it.start), end: String(Math.min(it.end, it.start + 60)) } })}
              accessibilityRole="button"
              accessibilityLabel={`Free ${formatDuration(it.end - it.start)}. Add an event`}
              style={{ flex: 1, borderRadius: radius.md, borderWidth: 1, borderStyle: 'dashed', borderColor: colors.border, padding: spacing.md, flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}
            >
              <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: colors.accent }} />
              <AppText variant="caption" tone="accent" style={{ flex: 1, fontFamily: 'Inter_500Medium' }}>Free · {formatDuration(it.end - it.start)}</AppText>
              <Icon name="plus" size={14} color={colors.textTertiary} />
            </Pressable>
          )}
        </View>
      ))}
    </View>
  );
}
