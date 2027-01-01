import React, { useEffect, useRef } from 'react';
import { View } from 'react-native';
import { Stack, router, usePathname, type ErrorBoundaryProps } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import * as SplashScreen from 'expo-splash-screen';
import { useFonts } from 'expo-font';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { Inter_300Light } from '@expo-google-fonts/inter/300Light';
import { Inter_400Regular } from '@expo-google-fonts/inter/400Regular';
import { Inter_500Medium } from '@expo-google-fonts/inter/500Medium';
import { Inter_600SemiBold } from '@expo-google-fonts/inter/600SemiBold';
import { Inter_700Bold } from '@expo-google-fonts/inter/700Bold';
import { ThemeProvider, useTheme } from '@/theme/ThemeProvider';
import { useHydrated } from '@/state';
import { ErrorState, LoadingState } from '@/components';
import { initSession } from '@/services/auth';
import { startAutoBackup } from '@/services/backup';
import { startReminders } from '@/services/reminders';
import { startHealthAutoSync } from '@/services/health';
import { startFocusGuard } from '@/services/focusGuard';
import { onNotificationTap, setupNotificationDisplay } from '@/services/notifier';

/** Screens that already show a running timer, so its "time's up" banner isn't needed there. */
const TIMER_SCREENS = ['/focus', '/gym/workout', '/study/timer'];

SplashScreen.preventAutoHideAsync().catch(() => {});

function ThemedStack() {
  const { colors, scheme } = useTheme();
  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <StatusBar style={scheme === 'dark' ? 'light' : 'dark'} />
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.background }, animation: 'slide_from_right' }} />
      <ReminderBridge />
    </View>
  );
}

/** Keeps phone reminders scheduled, and opens the right screen when one is tapped. */
function ReminderBridge() {
  const pathname = usePathname();
  const path = useRef(pathname);
  path.current = pathname;
  useEffect(() => {
    setupNotificationDisplay(() => TIMER_SCREENS.some((p) => path.current.startsWith(p)));
    const stopTaps = onNotificationTap((url) => router.push(url as never));
    const stopReminders = startReminders();
    const stopHealth = startHealthAutoSync();
    const stopFocusGuard = startFocusGuard();
    return () => {
      stopFocusGuard();
      stopTaps();
      stopReminders();
      stopHealth();
    };
  }, []);
  return null;
}

/** Shown if any screen throws while rendering — never a blank screen. */
export function ErrorBoundary({ error, retry }: ErrorBoundaryProps) {
  return (
    <SafeAreaProvider>
      <ThemeProvider>
        <ErrorScreen message={error.message} onRetry={retry} />
      </ThemeProvider>
    </SafeAreaProvider>
  );
}

function ErrorScreen({ message, onRetry }: { message: string; onRetry: () => void }) {
  const { colors } = useTheme();
  return (
    <View style={{ flex: 1, backgroundColor: colors.background, justifyContent: 'center', padding: 24 }}>
      <ErrorState title="Something went wrong" message={`Your data is safe. ${message}`} onRetry={onRetry} />
    </View>
  );
}

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts({ Inter_300Light, Inter_400Regular, Inter_500Medium, Inter_600SemiBold, Inter_700Bold });
  const hydrated = useHydrated();
  const ready = (fontsLoaded || !!fontError) && hydrated;

  useEffect(() => {
    if (ready) SplashScreen.hideAsync().catch(() => {});
  }, [ready]);

  // Accounts and backup start once saved data has loaded, so automatic backup
  // always sees this device's real data.
  useEffect(() => {
    if (!hydrated) return;
    const stopSession = initSession();
    const stopBackup = startAutoBackup();
    return () => {
      stopSession();
      stopBackup();
    };
  }, [hydrated]);

  return (
    <SafeAreaProvider>
      <ThemeProvider>{ready ? <ThemedStack /> : <LoadingState />}</ThemeProvider>
    </SafeAreaProvider>
  );
}
