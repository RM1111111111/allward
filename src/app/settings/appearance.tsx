import React from 'react';
import { Button, Screen, ScreenHeader } from '@/components';
import { AppearanceEditor } from '@/features/settings/AppearanceEditor';
import { usePreferences } from '@/state';

export default function AppearanceSettings() {
  const reset = usePreferences((s) => s.resetAppearance);
  return (
    <Screen header={<ScreenHeader largeTitle="Appearance" subtitle="Changes apply instantly across the app." />}>
      <AppearanceEditor />
      <Button label="Reset to ALLWARD default" variant="ghost" icon="reset" onPress={reset} />
    </Screen>
  );
}
