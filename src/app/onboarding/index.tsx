import React, { useState } from 'react';
import { router } from 'expo-router';
import { Button, Screen, TextField } from '@/components';
import { StepHeader } from '@/features/onboarding/StepHeader';
import { usePreferences, useSession } from '@/state';

export default function NameStep() {
  const profile = usePreferences((s) => s.profile);
  const setProfile = usePreferences((s) => s.setProfile);
  const sessionEmail = useSession((s) => (s.status === 'signedIn' ? s.email : null));
  const [name, setName] = useState(profile?.name ?? '');
  const [error, setError] = useState<string | null>(null);

  const next = () => {
    const n = name.trim();
    if (!n) return setError('Tell us what to call you.');
    if (n.length > 40) return setError('Keep it under 40 characters.');
    setProfile({
      name: n,
      accountType: sessionEmail ? 'cloud' : profile?.accountType ?? 'device',
      email: sessionEmail ?? profile?.email ?? null,
      createdAt: profile?.createdAt ?? new Date().toISOString(),
    });
    router.push('/onboarding/features');
  };

  return (
    <Screen
      header={<StepHeader step={1} total={3} title="What should we call you?" subtitle="This stays on your device." />}
      footer={<Button label="Continue" onPress={next} />}
    >
      <TextField label="First name" value={name} onChangeText={(t) => { setName(t); setError(null); }} placeholder="Your name" autoFocus autoCapitalize="words" returnKeyType="next" onSubmitEditing={next} error={error} />
    </Screen>
  );
}
