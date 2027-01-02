import React from 'react';
import { Platform } from 'react-native';
import { AppText, Screen, ScreenHeader } from '@/components';
import { AppPicker } from '@/features/focus/AppPicker';

export default function BlockApps() {
  const ios = Platform.OS === 'ios';
  return (
    <Screen header={<ScreenHeader title="Apps to block" />}>
      <AppText tone="secondary">
        {ios
          ? 'Choose the apps and categories to keep closed during focus and study sessions. They open again as soon as the session ends.'
          : 'Choose the apps to keep closed during focus and study sessions, like Instagram or TikTok. Every app you don’t choose keeps working, and blocked apps open again as soon as the session ends.'}
      </AppText>
      <AppPicker />
      {ios ? <AppText variant="caption" tone="tertiary">Apple keeps this choice private on your iPhone. ALLWARD only knows how many you chose.</AppText> : null}
    </Screen>
  );
}
