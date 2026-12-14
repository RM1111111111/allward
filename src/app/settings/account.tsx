import React, { useState } from 'react';
import { router } from 'expo-router';
import { AppText, Button, Card, ListGroup, ListRow, Notice, Screen, ScreenHeader, SectionHeader, TextField } from '@/components';
import { PRICING } from '@/config/pricing';
import { effectivePlan } from '@/services/entitlements';
import { usePreferences } from '@/state';
import { useTheme } from '@/theme/ThemeProvider';

export default function Account() {
  const { spacing } = useTheme();
  const profile = usePreferences((s) => s.profile);
  const rename = usePreferences((s) => s.updateProfileName);
  const ent = usePreferences((s) => s.entitlement);
  const [name, setName] = useState(profile?.name ?? '');
  const [msg, setMsg] = useState<string | null>(null);
  const plan = effectivePlan(ent);

  return (
    <Screen header={<ScreenHeader largeTitle="Account" />}>
      <SectionHeader title="Profile" />
      <TextField label="Name" value={name} onChangeText={(t) => { setName(t); setMsg(null); }} maxLength={40} />
      <Button label="Save name" size="md" variant="secondary" onPress={() => { if (name.trim()) { rename(name); setMsg('Saved.'); } else setMsg('Name can’t be empty.'); }} />
      {msg ? <AppText variant="caption" tone="secondary">{msg}</AppText> : null}

      <SectionHeader title="Sign-in" />
      <ListGroup>
        <ListRow icon="user" title={profile?.accountType === 'cloud' ? profile.email ?? 'Signed in' : 'Device-only profile'} subtitle={profile?.accountType === 'cloud' ? 'Synced' : 'Link an account to sync and back up'} onPress={profile?.accountType === 'cloud' ? undefined : () => router.push('/sign-in')} />
      </ListGroup>

      <SectionHeader title="Subscription" />
      <Card style={{ gap: spacing.sm }}>
        <AppText variant="heading">{plan === 'free' ? 'Free plan' : plan === 'trial' ? 'Premium trial' : 'ALLWARD Premium'}</AppText>
        <AppText variant="caption" tone="secondary">Planned: {PRICING.trialDays}-day free trial, then ${PRICING.monthly} {PRICING.currency}/month or ${PRICING.annual} {PRICING.currency}/year. No ads.</AppText>
      </Card>
      <Notice message="Purchases aren’t available yet. During development every feature is unlocked. Subscriptions, restore purchases and billing management will be added before launch." />

      <SectionHeader title="Delete account" />
      <ListGroup>
        <ListRow icon="trash" title="Delete my data" subtitle="Erase everything stored for this profile" destructive onPress={() => router.push('/settings/privacy')} />
      </ListGroup>
    </Screen>
  );
}
