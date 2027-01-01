import React, { useState } from 'react';
import { router } from 'expo-router';
import { AppText, Button, Chip, ChipRow, Screen, ScreenHeader, TextField } from '@/components';
import { GROUP_KINDS, validateGroupName, type GroupKind } from '@/features/groups/logic';
import { createGroup } from '@/services/groups';

export default function NewGroup() {
  const [name, setName] = useState('');
  const [kind, setKind] = useState<GroupKind>('study');
  const [description, setDescription] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const save = async () => {
    const e = validateGroupName(name);
    setError(e);
    if (e) return;
    setBusy(true);
    try {
      const id = await createGroup(name, kind, description);
      router.replace(`/groups/invite?id=${id}&new=1` as never);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong.');
    } finally {
      setBusy(false);
    }
  };
  return (
    <Screen header={<ScreenHeader title="New group" />} footer={<Button label="Create group" onPress={save} loading={busy} />}>
      <TextField label="Group name" value={name} onChangeText={setName} maxLength={60} placeholder="e.g. Year 12 Biology" />
      <AppText variant="label" tone="secondary">What kind of group?</AppText>
      <ChipRow>
        {GROUP_KINDS.map((k) => <Chip key={k.value} label={k.label} icon={k.icon} selected={kind === k.value} onPress={() => setKind(k.value)} />)}
      </ChipRow>
      <TextField label="Description (optional)" value={description} onChangeText={setDescription} maxLength={300} multiline placeholder="What’s the group for?" />
      {error ? <AppText variant="caption" tone="danger" accessibilityRole="alert">{error}</AppText> : null}
      <AppText variant="caption" tone="tertiary">
        You’ll be the owner. Groups are private: only people you give a code to can join, and nobody sees anything until they choose to share it. Up to 50 members.
      </AppText>
    </Screen>
  );
}
