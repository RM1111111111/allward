import React from 'react';
import { View } from 'react-native';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AccentGlow, AppText, Button, Wordmark } from '@/components';
import { useTheme } from '@/theme/ThemeProvider';

export default function Welcome() {
  const { colors, spacing } = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <View style={{ flex: 1, backgroundColor: colors.background, paddingTop: insets.top, paddingBottom: insets.bottom + spacing.xl, paddingHorizontal: spacing.xl }}>
      <AccentGlow height={520} opacity={0.28} />
      <View style={{ flex: 1, justifyContent: 'center', gap: spacing.xl }}>
        <Wordmark size={36} />
        <View style={{ gap: spacing.sm }}>
          <AppText variant="display" style={{ fontSize: 38, lineHeight: 44 }}>Your life.{'\n'}Your app.{'\n'}<AppText variant="display" tone="accent" style={{ fontSize: 38, lineHeight: 44 }}>Your potential.</AppText></AppText>
          <AppText tone="secondary" style={{ maxWidth: 320, marginTop: spacing.sm }}>
            Habits, goals, study, training, money and more — in one app that understands how they fit together.
          </AppText>
        </View>
      </View>
      <View style={{ gap: spacing.sm }}>
        <Button label="Get started" onPress={() => router.push('/onboarding')} />
        <Button label="I already have an account" variant="ghost" onPress={() => router.push('/sign-in')} />
      </View>
    </View>
  );
}
