import React, { useState } from 'react';
import { View } from 'react-native';
import { AppText, Button, Chip, ChipRow, ColorSwatches, ConfirmDialog, IconButton, ListGroup, ListRow, Screen, ScreenHeader, SectionHeader, SegmentedControl, TextField } from '@/components';
import { useFinances } from '@/state';
import { useTheme } from '@/theme/ThemeProvider';
import { TRACKER_COLORS } from '@/theme/tokens';
import { DEFAULT_CATEGORIES, type Category, type TxKind } from '@/features/finances/types';
import { CURRENCIES, currencySymbol } from '@/utilities/format';

export default function FinanceSettings() {
  const { spacing } = useTheme();
  const { currency, customCategories } = useFinances();
  const { setCurrency, addCategory, deleteCategory } = useFinances.getState();
  const [name, setName] = useState('');
  const [kind, setKind] = useState<TxKind>('expense');
  const [color, setColor] = useState(TRACKER_COLORS[0]);
  const [err, setErr] = useState<string | null>(null);
  const [toDelete, setToDelete] = useState<Category | null>(null);
  return (
    <Screen header={<ScreenHeader title="Finance settings" />}>
      <SectionHeader title="Currency" />
      <ChipRow>{CURRENCIES.map((c) => <Chip key={c} label={`${c} ${currencySymbol(c).trim()}`} selected={currency === c} onPress={() => setCurrency(c)} />)}</ChipRow>
      <AppText variant="caption" tone="tertiary">Changing currency changes the symbol shown; it doesn’t convert amounts you’ve already entered.</AppText>

      <SectionHeader title="Your categories" />
      {customCategories.length ? (
        <ListGroup>
          {customCategories.map((c) => (
            <ListRow key={c.id} title={c.name} subtitle={c.kind === 'expense' ? 'Spending' : 'Income'} right={<View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}><View style={{ width: 12, height: 12, borderRadius: 6, backgroundColor: c.color }} /><IconButton icon="trash" label={`Delete ${c.name}`} size={34} onPress={() => setToDelete(c)} /></View>} />
          ))}
        </ListGroup>
      ) : <AppText variant="caption" tone="secondary">{DEFAULT_CATEGORIES.length} built-in categories are always available. Add your own below.</AppText>}
      <SegmentedControl<TxKind> options={[{ value: 'expense', label: 'Spending' }, { value: 'income', label: 'Income' }]} value={kind} onChange={setKind} />
      <TextField label="New category" value={name} onChangeText={setName} placeholder="e.g. Car" maxLength={30} error={err} />
      <ColorSwatches colors={TRACKER_COLORS} value={color} onChange={setColor} size={28} />
      <Button label="Add category" size="md" variant="secondary" onPress={() => {
        const n = name.trim();
        if (!n) { setErr('Enter a name.'); return; }
        if ([...DEFAULT_CATEGORIES, ...customCategories].some((c) => c.kind === kind && c.name.toLowerCase() === n.toLowerCase())) { setErr('That category already exists.'); return; }
        addCategory({ name: n, kind, color }); setName(''); setErr(null);
      }} />
      <ConfirmDialog visible={!!toDelete} title={`Delete “${toDelete?.name}”?`} message="Transactions in it are kept and become uncategorised. Its budget is removed." confirmLabel="Delete" destructive
        onCancel={() => setToDelete(null)} onConfirm={() => { if (toDelete) deleteCategory(toDelete.id); setToDelete(null); }} />
    </Screen>
  );
}
