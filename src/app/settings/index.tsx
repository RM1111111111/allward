import React from 'react';
import { View } from 'react-native';
import { router } from 'expo-router';
import Constants from 'expo-constants';
import { AppText, Card, ListGroup, ListRow, Screen, ScreenHeader, SectionHeader } from '@/components';
import { FEATURES } from '@/features/registry/features';
import { usePreferences } from '@/state';
import { useTheme } from '@/theme/ThemeProvider';

export default function Settings() {
  const { colors, spacing } = useTheme();
  const profile = usePreferences((s) => s.profile);
  const enabled = usePreferences((s) => s.enabledFeatures);
  const mode = usePreferences((s) => s.appearance.mode);
  return (
    <Screen header={<ScreenHeader largeTitle="Settings" />}>
      <Card onPress={() => router.push('/settings/account')} accessibilityLabel="Account" style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.lg }}>
        <View style={{ width: 52, height: 52, borderRadius: 26, backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center' }}>
          <AppText variant="heading" color={colors.onAccent}>{(profile?.name ?? '?').slice(0, 1).toUpperCase()}</AppText>
        </View>
        <View style={{ flex: 1 }}>
          <AppText variant="heading">{profile?.name ?? 'Guest'}</AppText>
          <AppText variant="caption" tone="secondary">{profile?.accountType === 'cloud' ? profile.email : 'Stored on this device · Free plan'}</AppText>
        </View>
      </Card>
      <SectionHeader title="Your app" />
      <ListGroup>
        <ListRow icon="grid" title="Features" value={`${enabled.length} of ${FEATURES.length}`} onPress={() => router.push('/settings/features')} />
        <ListRow icon="sliders" title="Dashboard" onPress={() => router.push('/dashboard-edit')} />
        <ListRow icon="palette" title="Appearance" value={mode[0].toUpperCase() + mode.slice(1)} onPress={() => router.push('/settings/appearance')} />
      </ListGroup>
      <SectionHeader title="Planning" />
      <ListGroup>
        <ListRow icon="hourglass" title="Availability & sleep" subtitle="Used to calculate your real free time" onPress={() => router.push('/settings/schedule')} />
        <ListRow icon="bell" title="Notifications" onPress={() => router.push('/settings/notifications')} />
      </ListGroup>
      <SectionHeader title="Privacy" />
      <ListGroup>
        <ListRow icon="sparkles" title="AI data permissions" onPress={() => router.push('/settings/ai')} />
        <ListRow icon="shield" title="Data & privacy" subtitle="Export or erase your data" onPress={() => router.push('/settings/privacy')} />
      </ListGroup>
      <SectionHeader title="Account" />
      <ListGroup>
        <ListRow icon="user" title="Account & subscription" onPress={() => router.push('/settings/account')} />
      </ListGroup>
      <AppText variant="caption" tone="tertiary" align="center" style={{ marginTop: spacing.lg }}>
        ALLWARD {Constants.expoConfig?.version ?? ''} · Development build{'\n'}Your life. Your app. Your potential.
      </AppText>
    </Screen>
  );
}
