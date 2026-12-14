import React from 'react';
import { Pressable, View } from 'react-native';
import { router } from 'expo-router';
import { AppText, Chip, ChipRow } from '@/components';
import { useTheme } from '@/theme/ThemeProvider';
import { formatDayShort } from '@/utilities/dates';
import { formatMoney } from '@/utilities/format';
import { DEFAULT_CATEGORIES, type Category, type Transaction, type TxKind } from './types';

export function allCategories(custom: Category[]): Category[] {
  return [...DEFAULT_CATEGORIES, ...custom];
}

export function categoryById(custom: Category[], id: string | null): Category | undefined {
  return id ? allCategories(custom).find((c) => c.id === id) : undefined;
}

export function CategoryPicker({ custom, kind, value, onChange }: { custom: Category[]; kind: TxKind; value: string | null; onChange: (id: string | null) => void }) {
  return (
    <ChipRow>
      {allCategories(custom).filter((c) => c.kind === kind).map((c) => (
        <Chip key={c.id} label={c.name} color={c.color} selected={value === c.id} onPress={() => onChange(value === c.id ? null : c.id)} />
      ))}
    </ChipRow>
  );
}

export function TxRow({ t, category, currency }: { t: Transaction; category?: Category; currency: string }) {
  const { colors, spacing } = useTheme();
  const title = t.note || category?.name || (t.kind === 'income' ? 'Income' : 'Expense');
  const amount = `${t.kind === 'income' ? '+' : '−'}${formatMoney(t.amountCents / 100, currency)}`;
  return (
    <Pressable onPress={() => router.push(`/finances/transaction?id=${t.id}`)} accessibilityRole="button" accessibilityLabel={`${title}, ${amount}, ${formatDayShort(t.date)}`}
      style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingVertical: spacing.sm + 2, opacity: pressed ? 0.7 : 1 })}>
      <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: category?.color ?? colors.textTertiary }} />
      <View style={{ flex: 1 }}>
        <AppText numberOfLines={1}>{title}</AppText>
        <AppText variant="caption" tone="secondary" numberOfLines={1}>{formatDayShort(t.date)}{t.note && category ? ` · ${category.name}` : ''}{t.recurringId ? ' · Recurring' : ''}</AppText>
      </View>
      <AppText variant="bodyStrong" tone={t.kind === 'income' ? 'accent' : 'primary'}>{amount}</AppText>
    </Pressable>
  );
}
