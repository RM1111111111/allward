import React from 'react';
import { View } from 'react-native';
import { AppText, Button, Card, IconButton, Notice, Screen, ScreenHeader, SegmentedControl, Toggle } from '@/components';
import { availableWidgets, WIDGET_MAP, WIDGETS } from '@/features/dashboard/widgets';
import { getFeature } from '@/features/registry/features';
import { usePreferences } from '@/state';
import { useTheme } from '@/theme/ThemeProvider';

export default function DashboardEdit() {
  const { spacing } = useTheme();
  const layout = usePreferences((s) => s.dashboard);
  const enabled = usePreferences((s) => s.enabledFeatures);
  const setVisible = usePreferences((s) => s.setWidgetVisible);
  const setSize = usePreferences((s) => s.setWidgetSize);
  const move = usePreferences((s) => s.moveWidget);
  const reset = usePreferences((s) => s.resetDashboard);
  const items = availableWidgets(layout, enabled);
  const unavailable = WIDGETS.filter((w) => !items.some((i) => i.id === w.id));

  return (
    <Screen header={<ScreenHeader largeTitle="Dashboard" subtitle="Choose what Home shows, in what order and size." />}>
      {items.map((item, idx) => {
        const def = WIDGET_MAP[item.id];
        return (
          <Card key={item.id} style={{ gap: spacing.md }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
              <View style={{ flex: 1 }}>
                <AppText variant="bodyStrong">{def.name}</AppText>
                <AppText variant="caption" tone="secondary">{def.description}</AppText>
              </View>
              <IconButton icon="arrowUp" label={`Move ${def.name} up`} onPress={() => move(item.id, -1)} disabled={idx === 0} size={36} />
              <IconButton icon="arrowDown" label={`Move ${def.name} down`} onPress={() => move(item.id, 1)} disabled={idx === items.length - 1} size={36} />
              <Toggle value={item.visible} onChange={(v) => setVisible(item.id, v)} label={`Show ${def.name}`} />
            </View>
            {def.sizes.length > 1 && item.visible ? (
              <SegmentedControl value={item.size} onChange={(v) => setSize(item.id, v)} options={[{ value: 'small', label: 'Half width' }, { value: 'large', label: 'Full width' }]} />
            ) : null}
          </Card>
        );
      })}
      {unavailable.length ? (
        <Notice message={`Turn on ${Array.from(new Set(unavailable.map((w) => getFeature(w.requires ?? '')?.name).filter(Boolean))).join(', ')} to use ${unavailable.length} more widget${unavailable.length > 1 ? 's' : ''}. Their positions are remembered.`} />
      ) : null}
      <Button label="Reset to default" variant="ghost" icon="reset" onPress={reset} />
    </Screen>
  );
}
