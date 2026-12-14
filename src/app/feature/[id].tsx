import React from 'react';
import { View } from 'react-native';
import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { AppText, Button, Card, Icon, Notice, Screen, ScreenHeader, SectionHeader } from '@/components';
import { getFeature, FEATURE_MAP } from '@/features/registry/features';
import { usePreferences } from '@/state';
import { useTheme } from '@/theme/ThemeProvider';

/**
 * Honest screen for features that are designed but not yet built. Shows what
 * the section will contain and lets the user keep it in their app.
 */
export default function FeatureInfo() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { colors, spacing } = useTheme();
  const f = getFeature(String(id));
  const enabled = usePreferences((s) => s.enabledFeatures);
  const toggle = usePreferences((s) => s.toggleFeature);
  if (!f) return <Redirect href="/track" />;
  if (f.status === 'available') return <Redirect href={f.route as never} />;
  const on = enabled.includes(f.id);
  return (
    <Screen glow header={<ScreenHeader />} footer={<Button label={on ? 'Remove from my app' : 'Add to my app'} variant={on ? 'secondary' : 'primary'} onPress={() => toggle(f.id)} />}>
      <View style={{ gap: spacing.md }}>
        <View style={{ width: 56, height: 56, borderRadius: 18, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center' }}>
          <Icon name={f.icon} size={28} color={f.color} />
        </View>
        <AppText variant="display">{f.name}</AppText>
        <AppText tone="secondary">{f.description}</AppText>
      </View>
      <Notice icon="hourglass" title={`In development · Phase ${f.phase}`} message={on ? 'It’s in your app. This section will appear in Track and on your dashboard as soon as it ships.' : 'Add it now and it will appear automatically when it ships.'} />
      <SectionHeader title="What it will include" />
      <Card style={{ gap: spacing.md }}>
        {f.scope.map((s) => (
          <View key={s} style={{ flexDirection: 'row', gap: spacing.md, alignItems: 'center' }}>
            <Icon name="check" size={16} color={colors.textTertiary} />
            <AppText style={{ flex: 1 }}>{s}</AppText>
          </View>
        ))}
      </Card>
      {f.related.length ? (
        <>
          <SectionHeader title="Works with" />
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
            {f.related.map((r) => (
              <Button key={r} label={FEATURE_MAP[r].name} size="sm" variant="secondary" full={false} icon={FEATURE_MAP[r].icon} onPress={() => router.push(FEATURE_MAP[r].route as never)} />
            ))}
          </View>
        </>
      ) : null}
      <AppText variant="caption" tone="tertiary">
        {f.tier === 'premium' ? 'Planned as part of ALLWARD Premium.' : 'Planned with a free version.'} {f.sensitive ? 'Private by default — never shared with groups or AI without your permission.' : ''}
      </AppText>
    </Screen>
  );
}
