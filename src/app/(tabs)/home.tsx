import React from 'react';
import { Pressable, View } from 'react-native';
import { router } from 'expo-router';
import { AppText, EmptyState, Icon, IconButton, Screen, type IconName } from '@/components';
import { WidgetView } from '@/features/dashboard/WidgetViews';
import { packRows, visibleWidgets } from '@/features/dashboard/widgets';
import { usePreferences } from '@/state';
import { useTheme } from '@/theme/ThemeProvider';
import { useNow } from '@/hooks/useToday';
import { formatDayLong, greeting } from '@/utilities/dates';
import type { FeatureId } from '@/features/registry/features';

const QUICK: { label: string; icon: IconName; feature: FeatureId; go: () => void }[] = [
  { label: 'Habit', icon: 'repeat', feature: 'habits', go: () => router.push('/habits/edit') },
  { label: 'Event', icon: 'calendar', feature: 'calendar', go: () => router.push('/planner/event') },
  { label: 'Task', icon: 'tasks', feature: 'calendar', go: () => router.push('/planner/task') },
  { label: 'Goal', icon: 'target', feature: 'goals', go: () => router.push('/goals/edit') },
];

export default function Home() {
  const { colors, spacing, radius } = useTheme();
  const { today, date } = useNow();
  const name = usePreferences((s) => s.profile?.name);
  const layout = usePreferences((s) => s.dashboard);
  const enabled = usePreferences((s) => s.enabledFeatures);
  const rows = packRows(visibleWidgets(layout, enabled));
  const quick = QUICK.filter((q) => enabled.includes(q.feature));

  return (
      <Screen tabBarSpace glow>
        <View style={{ flexDirection: 'row', alignItems: 'center', paddingTop: spacing.md }}>
          <View style={{ flex: 1 }}>
            <AppText variant="label" tone="secondary">{formatDayLong(today)}</AppText>
            <AppText variant="title" style={{ marginTop: 4 }}>{greeting(date)}{name ? `, ${name}` : ''}</AppText>
          </View>
          <IconButton icon="sliders" label="Edit dashboard" onPress={() => router.push('/dashboard-edit')} />
          <Pressable onPress={() => router.push('/settings')} accessibilityRole="button" accessibilityLabel="Profile and settings" style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: colors.surfaceRaised, alignItems: 'center', justifyContent: 'center', marginLeft: 4 }}>
            <AppText variant="bodyStrong">{(name ?? '?').slice(0, 1).toUpperCase()}</AppText>
          </Pressable>
        </View>

        {quick.length ? (
          <View style={{ flexDirection: 'row', gap: spacing.sm }}>
            {quick.map((q) => (
              <Pressable key={q.label} onPress={q.go} accessibilityRole="button" accessibilityLabel={`New ${q.label.toLowerCase()}`}
                style={({ pressed }) => ({ flex: 1, height: 44, borderRadius: radius.pill, backgroundColor: pressed ? colors.surfacePressed : colors.surface, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 })}>
                <Icon name="plus" size={14} color={colors.accentText} />
                <AppText variant="caption" style={{ fontFamily: 'Inter_500Medium' }}>{q.label}</AppText>
              </Pressable>
            ))}
          </View>
        ) : null}

        {rows.length === 0 ? (
          <EmptyState icon="grid" title="Your dashboard is empty" message="Turn on features or show widgets to see your day at a glance." actionLabel="Customise dashboard" onAction={() => router.push('/dashboard-edit')} />
        ) : (
          rows.map((row, i) => (
            <View key={i} style={{ flexDirection: 'row', gap: spacing.md }}>
              {row.map((w) => (
                <View key={w.id} style={{ flex: 1 }}>
                  {/* A half-width widget left on its own fills the row, so it shows its full-width view. */}
                  <WidgetView id={w.id} size={row.length === 1 ? 'large' : w.size} />
                </View>
              ))}
            </View>
          ))
        )}
      </Screen>
  );
}
