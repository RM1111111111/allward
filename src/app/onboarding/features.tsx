import React, { useState } from 'react';
import { View } from 'react-native';
import { router } from 'expo-router';
import { AppText, Button, SectionHeader, Screen } from '@/components';
import { StepHeader } from '@/features/onboarding/StepHeader';
import { FeaturePickCard } from '@/features/registry/FeaturePickCard';
import { FEATURES, featuresByCategory, type FeatureId } from '@/features/registry/features';
import { usePreferences } from '@/state';
import { useTheme } from '@/theme/ThemeProvider';

export default function FeaturesStep() {
  const { spacing } = useTheme();
  const initial = usePreferences((s) => s.enabledFeatures);
  const setEnabled = usePreferences((s) => s.setEnabledFeatures);
  const [selected, setSelected] = useState<FeatureId[]>(initial);
  const [error, setError] = useState<string | null>(null);

  const toggle = (id: FeatureId) => {
    setError(null);
    setSelected((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]));
  };

  const next = () => {
    if (selected.length === 0) return setError('Choose at least one feature. You can change this any time.');
    setEnabled(selected);
    router.push('/onboarding/appearance');
  };

  return (
    <Screen
      header={<StepHeader step={2} total={3} title="Build your ALLWARD" subtitle="Pick exactly what you want. Change it any time — hiding a feature never deletes its data." />}
      footer={
        <View style={{ gap: spacing.sm }}>
          {error ? <AppText variant="caption" tone="danger" align="center">{error}</AppText> : null}
          <Button label={`Continue · ${selected.length} selected`} onPress={next} />
        </View>
      }
    >
      <View style={{ flexDirection: 'row', justifyContent: 'flex-end', gap: spacing.lg }}>
        <AppText variant="caption" tone="accent" onPress={() => setSelected(FEATURES.map((f) => f.id))} accessibilityRole="button">Select all</AppText>
        <AppText variant="caption" tone="secondary" onPress={() => setSelected([])} accessibilityRole="button">Clear</AppText>
      </View>
      {featuresByCategory().map((group) => (
        <View key={group.category} style={{ gap: spacing.sm }}>
          <SectionHeader title={group.category} />
          {group.features.map((f) => (
            <FeaturePickCard key={f.id} feature={f} selected={selected.includes(f.id)} onToggle={() => toggle(f.id)} />
          ))}
        </View>
      ))}
    </Screen>
  );
}
