import React from 'react';
import { router } from 'expo-router';
import { Button, Screen } from '@/components';
import { StepHeader } from '@/features/onboarding/StepHeader';
import { AppearanceEditor } from '@/features/settings/AppearanceEditor';
import { usePreferences } from '@/state';

export default function AppearanceStep() {
  const complete = usePreferences((s) => s.completeOnboarding);
  return (
    <Screen
      header={<StepHeader step={3} total={3} title="Make it yours" subtitle="Choose a look. You can fine-tune it later in Settings." />}
      footer={<Button label="Enter ALLWARD" onPress={() => { complete(); router.replace('/home'); }} />}
    >
      <AppearanceEditor />
    </Screen>
  );
}
