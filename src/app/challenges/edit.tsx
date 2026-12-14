import React, { useState } from 'react';
import { View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { AppText, Button, ColorSwatches, DateField, FormScreen, IconButton, ListGroup, ListRow, SectionHeader, Stepper, TextField, Toggle } from '@/components';
import { useChallenges } from '@/state';
import { useNow } from '@/hooks/useToday';
import { TRACKER_COLORS } from '@/theme/tokens';
import { CHALLENGE_PRESETS } from '@/features/challenges/types';
import { validateChallenge } from '@/features/challenges/logic';

export default function ChallengeEdit() {
  const { id, preset: presetId } = useLocalSearchParams<{ id?: string; preset?: string }>();
  const { today } = useNow();
  const existing = useChallenges((s) => s.challenges.find((c) => c.id === id));
  const preset = CHALLENGE_PRESETS.find((p) => p.id === presetId);
  const { addChallenge, updateChallenge, deleteChallenge } = useChallenges.getState();
  const [name, setName] = useState(existing?.name ?? preset?.name ?? '');
  const [description, setDescription] = useState(existing?.description ?? preset?.description ?? '');
  const [duration, setDuration] = useState(existing?.durationDays ?? preset?.durationDays ?? 30);
  const [start, setStart] = useState<string | null>(existing?.startDate ?? today);
  const [rules, setRules] = useState<string[]>(existing ? existing.rules.map((r) => r.text) : preset ? [...preset.rules] : ['']);
  const [strict, setStrict] = useState(existing?.strict ?? preset?.strict ?? false);
  const [color, setColor] = useState(existing?.color ?? preset?.color ?? TRACKER_COLORS[0]);
  const hasChecks = !!existing && Object.values(existing.checks).some((x) => x.length);

  return (
    <FormScreen title={existing ? 'Edit challenge' : 'New challenge'} saveLabel={existing ? 'Save' : 'Start challenge'} fallback="/challenges"
      onSave={() => {
        const err = validateChallenge({ name, durationDays: duration, rules });
        if (err) return err;
        if (!start) return 'Choose a start date.';
        const input = { name, description, color, startDate: start, durationDays: duration, rules, strict, presetId: existing?.presetId ?? preset?.id ?? null };
        if (existing) updateChallenge(existing.id, input);
        else addChallenge(input);
      }}
      onDelete={existing ? () => deleteChallenge(existing.id) : undefined} deleteTitle="Delete this challenge?" deleteMessage="Its daily check-ins are deleted too.">
      <TextField label="Name" value={name} onChangeText={setName} placeholder="e.g. 30 days of reading" maxLength={50} />
      <TextField label="Description (optional)" value={description} onChangeText={setDescription} multiline maxLength={200} />
      <Stepper label="Length" value={duration} onChange={setDuration} min={1} max={365} step={1} format={(n) => `${n} day${n === 1 ? '' : 's'}`} />
      <DateField label="Start date" value={start} onChange={setStart} />
      <SectionHeader title="Daily rules" />
      <AppText variant="caption" tone="secondary">Each day is complete when every rule is ticked.</AppText>
      {rules.map((r, i) => (
        <View key={i} style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 8 }}>
          <View style={{ flex: 1 }}>
            <TextField label={`Rule ${i + 1}`} value={r} onChangeText={(t) => setRules(rules.map((x, j) => (j === i ? t : x)))} placeholder="e.g. Read 10 pages" maxLength={80} />
          </View>
          <IconButton icon="close" label={`Remove rule ${i + 1}`} onPress={() => setRules(rules.length > 1 ? rules.filter((_, j) => j !== i) : [''])} />
        </View>
      ))}
      {rules.length < 12 ? <Button label="Add a rule" icon="plus" variant="secondary" size="md" onPress={() => setRules([...rules, ''])} /> : null}
      {hasChecks ? <AppText variant="caption" tone="tertiary">Renamed rules start fresh; unchanged rules keep their ticks.</AppText> : null}
      <ListGroup>
        <ListRow title="Strict mode" subtitle="Miss any rule on any day and the challenge must restart" right={<Toggle value={strict} onChange={setStrict} label="Strict mode" />} />
      </ListGroup>
      <SectionHeader title="Colour" />
      <ColorSwatches colors={TRACKER_COLORS.includes(color) ? TRACKER_COLORS : [color, ...TRACKER_COLORS]} value={color} onChange={setColor} size={30} />
    </FormScreen>
  );
}
