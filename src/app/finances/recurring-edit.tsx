import React, { useState } from 'react';
import { useLocalSearchParams } from 'expo-router';
import { AppText, Button, Chip, ChipRow, DateField, FormScreen, ListGroup, ListRow, NumberField, SectionHeader, SegmentedControl, TextField, Toggle } from '@/components';
import { useFinances } from '@/state';
import { useNow } from '@/hooks/useToday';
import { fromCents, monthlyEquivalent, nextOccurrence, toCents, validateAmount } from '@/features/finances/logic';
import { CategoryPicker } from '@/features/finances/parts';
import { FREQUENCIES, type Frequency, type TxKind } from '@/features/finances/types';
import { currencySymbol, formatMoney } from '@/utilities/format';

export default function RecurringEdit() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const { today } = useNow();
  const existing = useFinances((s) => s.recurring.find((r) => r.id === id));
  const { currency, customCategories } = useFinances();
  const { addRecurring, updateRecurring, deleteRecurring } = useFinances.getState();
  const [name, setName] = useState(existing?.name ?? '');
  const [kind, setKind] = useState<TxKind>(existing?.kind ?? 'expense');
  const [amount, setAmount] = useState<number | null>(existing ? fromCents(existing.amountCents) : null);
  const [frequency, setFrequency] = useState<Frequency>(existing?.frequency ?? 'monthly');
  const [nextDate, setNextDate] = useState(existing?.nextDate ?? today);
  const [categoryId, setCategoryId] = useState<string | null>(existing?.categoryId ?? null);
  const [subscription, setSubscription] = useState(existing?.subscription ?? false);
  const [active, setActive] = useState(existing?.active ?? true);
  const eq = amount ? monthlyEquivalent({ amountCents: toCents(amount), frequency }) : null;

  return (
    <FormScreen title={existing ? 'Edit recurring' : 'New recurring payment'} saveLabel="Save" fallback="/finances/recurring"
      onSave={() => {
        if (!name.trim()) return 'Give it a name.';
        const err = validateAmount(amount);
        if (err) return err;
        const input = { name, kind, amountCents: toCents(amount!), frequency, nextDate, categoryId, subscription: kind === 'expense' && subscription, active };
        if (existing) updateRecurring(existing.id, input);
        else addRecurring(input);
      }}
      onDelete={existing ? () => deleteRecurring(existing.id) : undefined} deleteTitle="Delete this recurring payment?" deleteMessage="Transactions already logged are kept.">
      <SegmentedControl<TxKind> options={[{ value: 'expense', label: 'Payment' }, { value: 'income', label: 'Income' }]} value={kind} onChange={(k) => { setKind(k); setCategoryId(null); }} />
      <TextField label="Name" value={name} onChangeText={setName} placeholder={kind === 'expense' ? 'e.g. Phone plan' : 'e.g. Part-time pay'} maxLength={50} />
      <NumberField label="Amount each time" value={amount} onChange={setAmount} prefix={currencySymbol(currency)} decimals={2} />
      <SectionHeader title="How often" />
      <ChipRow>{FREQUENCIES.map((f) => <Chip key={f.value} label={f.label} selected={frequency === f.value} onPress={() => setFrequency(f.value)} />)}</ChipRow>
      {eq !== null && frequency !== 'monthly' ? <AppText variant="caption" tone="secondary">About {formatMoney(eq / 100, currency)} a month</AppText> : null}
      <DateField label="Next due" value={nextDate} onChange={(d) => d && setNextDate(d)} />
      <SectionHeader title="Category" />
      <CategoryPicker custom={customCategories} kind={kind} value={categoryId} onChange={setCategoryId} />
      <ListGroup>
        {kind === 'expense' ? <ListRow title="Subscription" subtitle="Counted in your subscription total" right={<Toggle value={subscription} onChange={setSubscription} label="Subscription" />} /> : null}
        <ListRow title="Active" subtitle="Pause to stop due reminders" right={<Toggle value={active} onChange={setActive} label="Active" />} />
      </ListGroup>
      {existing && active ? <Button label="Skip next payment" variant="ghost" size="sm" onPress={() => setNextDate(nextOccurrence(nextDate, frequency))} /> : null}
    </FormScreen>
  );
}
