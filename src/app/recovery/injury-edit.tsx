import React, { useState } from 'react';
import { useLocalSearchParams } from 'expo-router';
import { Chip, ChipRow, DateField, FormScreen, Notice, SectionHeader, SegmentedControl, TextField } from '@/components';
import { useRecovery } from '@/state';
import { useNow } from '@/hooks/useToday';
import { BODY_AREAS, type InjuryStatus } from '@/features/recovery/types';

export default function InjuryEdit() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const { today } = useNow();
  const existing = useRecovery((s) => s.injuries.find((i) => i.id === id));
  const { addInjury, updateInjury, deleteInjury } = useRecovery.getState();
  const [name, setName] = useState(existing?.name ?? '');
  const [area, setArea] = useState(existing?.area ?? '');
  const [startDate, setStartDate] = useState(existing?.startDate ?? today);
  const [status, setStatus] = useState<InjuryStatus>(existing?.status ?? 'active');
  const [advice, setAdvice] = useState(existing?.professionalAdvice ?? '');
  const [rehab, setRehab] = useState((existing?.rehabExercises ?? []).join('\n'));

  return (
    <FormScreen title={existing ? 'Edit injury' : 'Log an injury'} saveLabel="Save" fallback="/recovery"
      onSave={() => {
        if (!name.trim()) return 'Describe the injury in a few words.';
        if (!area) return 'Choose the area of the body.';
        if (startDate > today) return 'The start date can’t be in the future.';
        const input = {
          name: name.trim(), area, startDate, status,
          resolvedDate: status === 'resolved' ? existing?.resolvedDate ?? today : null,
          professionalAdvice: advice.trim() || undefined,
          rehabExercises: rehab.split('\n').map((s) => s.trim()).filter(Boolean),
        };
        if (existing) updateInjury(existing.id, input);
        else addInjury({ ...input, notes: [] });
      }}
      onDelete={existing ? () => deleteInjury(existing.id) : undefined} deleteTitle="Delete this injury?" deleteMessage="Its notes and rehab list will be deleted too.">
      <Notice icon="shield" message="This is your own record. ALLWARD doesn’t diagnose — follow advice from a qualified professional." />
      <TextField label="What happened?" value={name} onChangeText={setName} placeholder="e.g. Rolled left ankle" maxLength={60} autoFocus={!existing} />
      <SectionHeader title="Area" />
      <ChipRow>{BODY_AREAS.map((a) => <Chip key={a} label={a} selected={area === a} onPress={() => setArea(a)} />)}</ChipRow>
      <DateField label="Started" value={startDate} onChange={(d) => d && setStartDate(d)} />
      <SectionHeader title="Status" />
      <SegmentedControl<InjuryStatus> options={[{ value: 'active', label: 'Active' }, { value: 'recovering', label: 'Recovering' }, { value: 'resolved', label: 'Resolved' }]} value={status} onChange={setStatus} />
      <TextField label="Advice from your doctor or physio (optional)" value={advice} onChangeText={setAdvice} multiline placeholder="What they told you to do or avoid" />
      <TextField label="Rehab exercises (one per line)" value={rehab} onChangeText={setRehab} multiline placeholder={'e.g. Calf raises 3×15\nBalance on one leg 3×30s'} />
    </FormScreen>
  );
}
