import React, { useState } from 'react';
import { useLocalSearchParams } from 'expo-router';
import { AppText, Chip, ChipRow, FormScreen, NumberField, SectionHeader } from '@/components';
import { useFinances } from '@/state';
import { fromCents, toCents, validateAmount } from '@/features/finances/logic';
import { allCategories } from '@/features/finances/parts';
import { currencySymbol } from '@/utilities/format';

export default function BudgetEdit() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const { budgets, customCategories, currency } = useFinances();
  const existing = budgets.find((b) => b.id === id);
  const { saveBudget, deleteBudget } = useFinances.getState();
  const [categoryId, setCategoryId] = useState<string | null>(existing ? existing.categoryId : null);
  const [amount, setAmount] = useState<number | null>(existing ? fromCents(existing.amountCents) : null);
  const clash = budgets.find((b) => b.categoryId === categoryId && b.id !== existing?.id);
  return (
    <FormScreen title={existing ? 'Edit budget' : 'Monthly budget'} saveLabel="Save budget" fallback="/finances"
      onSave={() => {
        const err = validateAmount(amount);
        if (err) return err;
        saveBudget({ categoryId, amountCents: toCents(amount!) }, existing?.id);
      }}
      onDelete={existing ? () => deleteBudget(existing.id) : undefined} deleteTitle="Delete this budget?" deleteMessage="Your transactions aren’t affected.">
      <SectionHeader title="Budget for" />
      <ChipRow>
        <Chip label="All spending" selected={categoryId === null} onPress={() => setCategoryId(null)} />
        {allCategories(customCategories).filter((c) => c.kind === 'expense').map((c) => <Chip key={c.id} label={c.name} color={c.color} selected={categoryId === c.id} onPress={() => setCategoryId(c.id)} />)}
      </ChipRow>
      {clash ? <AppText variant="caption" tone="secondary">You already have a budget for this — saving replaces it.</AppText> : null}
      <NumberField label="Amount per month" value={amount} onChange={setAmount} prefix={currencySymbol(currency)} decimals={2} />
      <AppText variant="caption" tone="tertiary">Budgets reset at the start of each calendar month.</AppText>
    </FormScreen>
  );
}
