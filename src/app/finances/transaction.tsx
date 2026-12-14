import React, { useState } from 'react';
import { router, useLocalSearchParams } from 'expo-router';
import { AppText, DateField, FormScreen, NumberField, SectionHeader, SegmentedControl, TextField } from '@/components';
import { useFinances } from '@/state';
import { useNow } from '@/hooks/useToday';
import { fromCents, toCents, validateAmount } from '@/features/finances/logic';
import { CategoryPicker } from '@/features/finances/parts';
import type { TxKind } from '@/features/finances/types';
import { currencySymbol } from '@/utilities/format';

export default function TransactionEdit() {
  const { id, kind: kindParam } = useLocalSearchParams<{ id?: string; kind?: TxKind }>();
  const { today } = useNow();
  const existing = useFinances((s) => s.transactions.find((t) => t.id === id));
  const { currency, customCategories } = useFinances();
  const { addTransaction, updateTransaction, deleteTransaction } = useFinances.getState();
  const [kind, setKind] = useState<TxKind>(existing?.kind ?? (kindParam === 'income' ? 'income' : 'expense'));
  const [amount, setAmount] = useState<number | null>(existing ? fromCents(existing.amountCents) : null);
  const [categoryId, setCategoryId] = useState<string | null>(existing?.categoryId ?? null);
  const [date, setDate] = useState(existing?.date ?? today);
  const [note, setNote] = useState(existing?.note ?? '');

  return (
    <FormScreen title={existing ? 'Edit transaction' : kind === 'income' ? 'Add income' : 'Add expense'} saveLabel={existing ? 'Save changes' : 'Save'} fallback="/finances"
      onSave={() => {
        const err = validateAmount(amount);
        if (err) return err;
        const input = { kind, amountCents: toCents(amount!), categoryId, date, note: note.trim() || undefined };
        if (existing) updateTransaction(existing.id, input);
        else addTransaction(input);
      }}
      onDelete={existing ? () => deleteTransaction(existing.id) : undefined} deleteTitle="Delete this transaction?">
      <SegmentedControl<TxKind> options={[{ value: 'expense', label: 'Expense' }, { value: 'income', label: 'Income' }]} value={kind} onChange={(k) => { setKind(k); setCategoryId(null); }} />
      <NumberField label="Amount" value={amount} onChange={setAmount} prefix={currencySymbol(currency)} decimals={2} hint={currency} />
      <TextField label="What was it? (optional)" value={note} onChangeText={setNote} placeholder={kind === 'expense' ? 'e.g. Woolworths' : 'e.g. Weekly pay'} maxLength={60} />
      <SectionHeader title="Category" actionLabel="Edit categories" onAction={() => router.push('/finances/settings')} />
      <CategoryPicker custom={customCategories} kind={kind} value={categoryId} onChange={setCategoryId} />
      {!categoryId ? <AppText variant="caption" tone="tertiary">Optional — uncategorised is fine.</AppText> : null}
      <DateField label="Date" value={date} onChange={(d) => d && setDate(d)} />
    </FormScreen>
  );
}
