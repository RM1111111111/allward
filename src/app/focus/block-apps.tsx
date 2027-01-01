import React from 'react';
import { AppText, Screen, ScreenHeader } from '@/components';
import { AppPicker } from '@/features/focus/AppPicker';

export default function BlockApps() {
  return (
    <Screen header={<ScreenHeader title="Apps to block" />}>
      <AppText tone="secondary">Choose the apps and categories to keep closed during focus and study sessions. They open again as soon as the session ends.</AppText>
      <AppPicker />
      <AppText variant="caption" tone="tertiary">Apple keeps this choice private on your iPhone. ALLWARD only knows how many you chose.</AppText>
    </Screen>
  );
}
