import React from 'react';
import { Pressable, View } from 'react-native';
import { Redirect } from 'expo-router';
import { Tabs, type BottomTabBarProps } from 'expo-router/js-tabs';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '@/theme/ThemeProvider';
import { AppText, Icon, type IconName } from '@/components';
import { usePreferences } from '@/state';

const TABS: { name: string; label: string; icon: IconName }[] = [
  { name: 'home', label: 'Home', icon: 'home' },
  { name: 'track', label: 'Track', icon: 'grid' },
  { name: 'planner', label: 'Planner', icon: 'calendarDays' },
  { name: 'groups', label: 'Groups', icon: 'users' },
  { name: 'ai', label: 'AI', icon: 'sparkles' },
];

/** Floating pill tab bar — five destinations only, per the navigation brief. */
function FloatingTabBar({ state, navigateToTab }: BottomTabBarProps) {
  const { colors, radius, scheme } = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <View pointerEvents="box-none" style={{ position: 'absolute', left: 0, right: 0, bottom: Math.max(insets.bottom, 12), alignItems: 'center' }}>
      <View
        accessibilityRole="tablist"
        style={{
          flexDirection: 'row',
          backgroundColor: colors.tabBar,
          borderRadius: radius.pill,
          padding: 6,
          gap: 2,
          borderWidth: 1,
          borderColor: colors.border,
          shadowColor: '#000',
          shadowOpacity: scheme === 'dark' ? 0.5 : 0.12,
          shadowRadius: 24,
          shadowOffset: { width: 0, height: 10 },
          elevation: 12,
          ...({ backdropFilter: 'blur(20px)' } as object),
        }}
      >
        {state.routes.map((route, i) => {
          const tab = TABS.find((t) => t.name === route.name);
          if (!tab) return null;
          const focused = state.index === i;
          return (
            <Pressable
              key={route.key}
              accessibilityRole="tab"
              accessibilityState={{ selected: focused }}
              accessibilityLabel={tab.label}
              onPress={() => navigateToTab(route.key)}
              style={{
                height: 52,
                minWidth: 60,
                paddingHorizontal: focused ? 16 : 10,
                borderRadius: radius.pill,
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 6,
                backgroundColor: focused ? colors.accent : 'transparent',
              }}
            >
              <Icon name={tab.icon} size={21} color={focused ? colors.onAccent : colors.textSecondary} strokeWidth={focused ? 2 : 1.6} />
              {focused ? <AppText variant="caption" color={colors.onAccent} style={{ fontFamily: 'Inter_600SemiBold' }}>{tab.label}</AppText> : null}
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

export default function TabsLayout() {
  const onboarded = usePreferences((s) => s.onboardingComplete);
  const { colors } = useTheme();
  if (!onboarded) return <Redirect href="/welcome" />;
  return (
    <Tabs tabBar={(p) => <FloatingTabBar {...p} />} screenOptions={{ headerShown: false, sceneStyle: { backgroundColor: colors.background } }}>
      {TABS.map((t) => (
        <Tabs.Screen key={t.name} name={t.name} options={{ title: t.label }} />
      ))}
    </Tabs>
  );
}
