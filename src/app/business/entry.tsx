import React, { useState } from 'react';
import { useLocalSearchParams } from 'expo-router';
import { DateField, FormScreen, NumberField, SegmentedControl, TextField } from '@/components';
import { useBusiness, useFinances } from '@/state';
import { useNow } from '@/hooks/useToday';
import { fromCents, toCents, validateAmount } from '@/features/finances/logic';
import type { BizKind } from '@/features/business/types';
import { currencySymbol } from '@/utilities/format';

export default function BizEntryEdit() {
  const { id, project, kind: kindParam } = useLocalSearchParams<{ id?: string; project?: string; kind?: BizKind }>();
  const { today } = useNow();
  const existing = useBusiness((s) => s.entries.find((e) => e.id === id));
  const projectId = existing?.projectId ?? project ?? '';
  const proj = useBusiness((s) => s.projects.find((p) => p.id === projectId));
  const currency = useFinances((s) => s.currency);
  const { addEntry, updateEntry, deleteEntry } = useBusiness.getState();
  const [kind, setKind] = useState<BizKind>(existing?.kind ?? (kindParam === 'expense' ? 'expense' : 'revenue'));
  const [amount, setAmount] = useState<number | null>(existing ? fromCents(existing.amountCents) : null);
  const [date, setDate] = useState(existing?.date ?? today);
  const [note, setNote] = useState(existing?.note ?? '');
  const fallback = projectId ? `/business/project?id=${projectId}` : '/business';
  return (
    <FormScreen title={existing ? 'Edit entry' : kind === 'revenue' ? 'Add revenue' : 'Add expense'} saveLabel="Save" fallback={fallback}
      onSave={() => {
        if (!proj) return 'This project no longer exists.';
        const err = validateAmount(amount);
        if (err) return err;
        const input = { kind, amountCents: toCents(amount!), date, note: note.trim() || undefined };
        if (existing) updateEntry(existing.id, input);
        else addEntry({ ...input, projectId });
      }}
      onDelete={existing ? () => deleteEntry(existing.id) : undefined} deleteTitle="Delete this entry?">
      <SegmentedControl<BizKind> options={[{ value: 'revenue', label: 'Revenue' }, { value: 'expense', label: 'Expense' }]} value={kind} onChange={setKind} />
      <NumberField label="Amount" value={amount} onChange={setAmount} prefix={currencySymbol(currency)} decimals={2} hint={proj?.name} />
      <TextField label="Note (optional)" value={note} onChangeText={setNote} placeholder={kind === 'revenue' ? 'e.g. Sold 2 pairs' : 'e.g. Shipping supplies'} maxLength={80} />
      <DateField label="Date" value={date} onChange={(d) => d && setDate(d)} />
    </FormScreen>
  );
}
