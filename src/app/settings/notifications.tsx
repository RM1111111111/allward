import React from 'react';
import { AppText, ListGroup, ListRow, Notice, Screen, ScreenHeader, SectionHeader, TimeField, Toggle } from '@/components';
import { usePreferences } from '@/state';
import { View } from 'react-native';
import { useTheme } from '@/theme/ThemeProvider';

const CATS = [
  { key: 'habits', title: 'Habit reminders' },
  { key: 'planner', title: 'Events & tasks' },
  { key: 'goals', title: 'Goal deadlines' },
  { key: 'ai', title: 'AI suggestions' },
  { key: 'groups', title: 'Group activity' },
] as const;

export default function NotificationSettings() {
  const { spacing } = useTheme();
  const n = usePreferences((s) => s.notifications);
  const set = usePreferences((s) => s.setNotifications);
  const setCat = usePreferences((s) => s.setNotificationCategory);
  return (
    <Screen header={<ScreenHeader largeTitle="Notifications" />}>
      <Notice icon="info" message="Your choices are saved now. Device notifications are switched on in a later update (Phase 7), and will follow these settings." />
      <ListGroup>
        <ListRow icon="bell" title="Allow notifications" chevron={false} right={<Toggle value={n.enabled} onChange={(v) => set({ enabled: v })} label="Allow notifications" />} />
      </ListGroup>
      {n.enabled ? (
        <>
          <SectionHeader title="Categories" />
          <ListGroup>
            {CATS.map((c) => <ListRow key={c.key} title={c.title} chevron={false} right={<Toggle value={n.categories[c.key]} onChange={(v) => setCat(c.key, v)} label={c.title} />} />)}
          </ListGroup>
          <SectionHeader title="Quiet hours" />
          <View style={{ flexDirection: 'row', gap: spacing.md }}>
            <View style={{ flex: 1 }}><TimeField label="From" value={n.quietStart} onChange={(v) => v !== null && set({ quietStart: v })} /></View>
            <View style={{ flex: 1 }}><TimeField label="Until" value={n.quietEnd} onChange={(v) => v !== null && set({ quietEnd: v })} /></View>
          </View>
          <AppText variant="caption" tone="tertiary">No notifications will be sent during quiet hours.</AppText>
        </>
      ) : null}
    </Screen>
  );
}
