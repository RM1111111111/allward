import React from 'react';
import { View } from 'react-native';
import { AppText, Notice, Screen, ScreenHeader, SectionHeader } from '@/components';
import { FeaturePickCard } from '@/features/registry/FeaturePickCard';
import { featuresByCategory } from '@/features/registry/features';
import { usePreferences } from '@/state';
import { useTheme } from '@/theme/ThemeProvider';

export default function FeatureSettings() {
  const { spacing } = useTheme();
  const enabled = usePreferences((s) => s.enabledFeatures);
  const toggle = usePreferences((s) => s.toggleFeature);
  return (
    <Screen header={<ScreenHeader largeTitle="Features" subtitle={`${enabled.length} enabled`} />}>
      <Notice message="Turning a feature off hides it everywhere — Home, Track and AI — but never deletes its data. Turn it back on and everything returns." />
      {enabled.length === 0 ? <AppText tone="secondary" align="center">Everything is off. Your data is safe — turn a feature on to see it again.</AppText> : null}
      {featuresByCategory().map((g) => (
        <View key={g.category} style={{ gap: spacing.sm }}>
          <SectionHeader title={g.category} />
          {g.features.map((f) => <FeaturePickCard key={f.id} feature={f} selected={enabled.includes(f.id)} onToggle={() => toggle(f.id)} />)}
        </View>
      ))}
    </Screen>
  );
}
