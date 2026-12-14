import React, { useState } from 'react';
import { useLocalSearchParams } from 'expo-router';
import { ColorSwatches, DateField, FormScreen, ListGroup, ListRow, NumberField, SectionHeader, TextField, Toggle } from '@/components';
import { useFinances } from '@/state';
import { useNow } from '@/hooks/useToday';
import { fromCents, toCents, validateAmount } from '@/features/finances/logic';
import { TRACKER_COLORS } from '@/theme/tokens';
import { currencySymbol } from '@/utilities/format';

export default function SavingsGoalEdit() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const { today } = useNow();
  const existing = useFinances((s) => s.goals.find((g) => g.id === id));
  const count = useFinances((s) => s.goals.length);
  const currency = useFinances((s) => s.currency);
  const { addGoal, updateGoal, deleteGoal } = useFinances.getState();
  const [name, setName] = useState(existing?.name ?? '');
  const [target, setTarget] = useState<number | null>(existing ? fromCents(existing.targetCents) : null);
  const [deadline, setDeadline] = useState(existing?.deadline ?? null);
  const [color, setColor] = useState(existing?.color ?? TRACKER_COLORS[(count + 1) % TRACKER_COLORS.length]);
  const [archived, setArchived] = useState(existing?.archived ?? false);
  return (
    <FormScreen title={existing ? 'Edit savings goal' : 'New savings goal'} saveLabel="Save" fallback="/finances"
      onSave={() => {
        if (!name.trim()) return 'What are you saving for?';
        const err = validateAmount(target);
        if (err) return err;
        if (deadline && deadline <= today) return 'Pick a target date in the future, or clear it.';
        const input = { name: name.trim(), targetCents: toCents(target!), deadline, color, archived };
        if (existing) updateGoal(existing.id, input);
        else addGoal(input);
      }}
      onDelete={existing ? () => deleteGoal(existing.id) : undefined} deleteTitle="Delete this savings goal?" deleteMessage="Its contribution history is deleted too.">
      <TextField label="Saving for" value={name} onChangeText={setName} placeholder="e.g. First car" maxLength={50} autoFocus={!existing} />
      <NumberField label="Target amount" value={target} onChange={setTarget} prefix={currencySymbol(currency)} decimals={2} />
      <DateField label="Target date (optional)" value={deadline} onChange={setDeadline} allowClear placeholder="No date" />
      <SectionHeader title="Colour" />
      <ColorSwatches colors={TRACKER_COLORS} value={color} onChange={setColor} size={30} />
      {existing ? <ListGroup><ListRow title="Archived" subtitle="Hide from the overview" right={<Toggle value={archived} onChange={setArchived} label="Archived" />} /></ListGroup> : null}
    </FormScreen>
  );
}
