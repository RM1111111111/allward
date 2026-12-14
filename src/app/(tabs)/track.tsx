import React, { useState } from 'react';
import { Pressable, View } from 'react-native';
import { router } from 'expo-router';
import { AppText, EmptyState, Icon, IconButton, Screen, ScreenHeader, SectionHeader, TextField } from '@/components';
import { FEATURES, searchFeatures, type FeatureDefinition } from '@/features/registry/features';
import { useFeatureSummaries } from '@/features/track/useFeatureSummary';
import { usePreferences } from '@/state';
import { useTheme } from '@/theme/ThemeProvider';

function FeatureTile({ f, summary }: { f: FeatureDefinition; summary?: string }) {
  const { colors, radius, spacing, scheme } = useTheme();
  return (
    <Pressable
      onPress={() => router.push(f.route as never)}
      accessibilityRole="button"
      accessibilityLabel={`${f.name}${summary ? ', ' + summary : ''}${f.status === 'planned' ? ', in development' : ''}`}
      style={({ pressed }) => ({ width: '48.5%', minHeight: 128, padding: spacing.lg, borderRadius: radius.lg, backgroundColor: pressed ? colors.surfacePressed : colors.surface, justifyContent: 'space-between', borderWidth: scheme === 'light' ? 1 : 0, borderColor: colors.border })}
    >
      <View style={{ width: 38, height: 38, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surfaceRaised }}>
        <Icon name={f.icon} size={20} color={f.color} />
      </View>
      <View style={{ gap: 2 }}>
        <AppText variant="bodyStrong">{f.name}</AppText>
        <AppText variant="caption" tone={f.status === 'planned' ? 'tertiary' : 'secondary'} numberOfLines={1}>
          {f.status === 'planned' ? 'In development' : summary ?? f.tagline}
        </AppText>
      </View>
    </Pressable>
  );
}

export default function Track() {
  const { colors, spacing } = useTheme();
  const [q, setQ] = useState('');
  const enabled = usePreferences((s) => s.enabledFeatures);
  const toggle = usePreferences((s) => s.toggleFeature);
  const summaries = useFeatureSummaries();
  const results = searchFeatures(q);
  const mine = results.filter((f) => enabled.includes(f.id)).sort((a, b) => (a.status === b.status ? 0 : a.status === 'available' ? -1 : 1));
  const others = results.filter((f) => !enabled.includes(f.id));

  return (
    <Screen tabBarSpace header={<ScreenHeader back={false} largeTitle="Track" right={<IconButton icon="settings" label="Manage features" onPress={() => router.push('/settings/features')} />} />}>
      <TextField icon="search" value={q} onChangeText={setQ} placeholder="Search features, e.g. flashcards" accessibilityLabel="Search features" returnKeyType="search" />
      {mine.length ? (
        <>
          <SectionHeader title="Your features" />
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: spacing.md }}>
            {mine.map((f) => <FeatureTile key={f.id} f={f} summary={summaries[f.id]} />)}
          </View>
        </>
      ) : null}
      {others.length ? (
        <>
          <SectionHeader title="Add to your app" />
          {others.map((f) => (
            <View key={f.id} style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingVertical: spacing.xs }}>
              <Icon name={f.icon} size={20} color={f.color} />
              <Pressable style={{ flex: 1 }} onPress={() => router.push(f.route as never)} accessibilityRole="button" accessibilityLabel={`About ${f.name}`}>
                <AppText variant="bodyStrong">{f.name}</AppText>
                <AppText variant="caption" tone="secondary" numberOfLines={1}>{f.tagline}</AppText>
              </Pressable>
              <IconButton icon="plus" label={`Add ${f.name}`} variant="filled" size={36} color={colors.accentText} onPress={() => toggle(f.id)} />
            </View>
          ))}
        </>
      ) : null}
      {results.length === 0 ? <EmptyState icon="search" title="No matches" message={`Nothing in ALLWARD matches “${q}”. Try “study”, “budget” or “sleep”.`} /> : null}
      {q === '' && FEATURES.length === enabled.length ? <AppText variant="caption" tone="tertiary" align="center">You’ve enabled every feature.</AppText> : null}
    </Screen>
  );
}
