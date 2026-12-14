import React, { useState } from 'react';
import { View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { AppText, Badge, Button, Card, Chip, ChipRow, ComingLater, ConfirmDialog, DateField, EmptyState, IconButton, ListGroup, ListRow, NumberField, Screen, ScreenHeader, SectionHeader, Sheet, TextField } from '@/components';
import { useFinances, useGym, useTemplates } from '@/state';
import { useNow } from '@/hooks/useToday';
import { useTheme } from '@/theme/ThemeProvider';
import { BUILT_IN_TEMPLATES } from '@/features/templates/builtins';
import { filterTemplates, splitBudget, templateSummary } from '@/features/templates/logic';
import { applyTemplate, type ApplyResult } from '@/features/templates/apply';
import { TEMPLATE_KINDS, type Template, type TemplateKind } from '@/features/templates/types';
import { findExercise } from '@/features/gym/logic';

import { categoryById } from '@/features/finances/parts';
import { toCents } from '@/features/finances/logic';
import { currencySymbol, formatMoney } from '@/utilities/format';

function Preview({ t, totalCents }: { t: Template; totalCents: number }) {
  const custom = useFinances((s) => s.customCategories);
  const currency = useFinances((s) => s.currency);
  const customEx = useGym((s) => s.customExercises);
  const lines: string[] = (() => {
    switch (t.kind) {
      case 'habits': return t.data.habits.map((h) => `${h.name} · ${h.routine}`);
      case 'gym': return t.data.routines.map((r) => `${r.name}: ${r.exercises.map((e) => findExercise(customEx, e.exerciseId)?.name ?? 'Exercise').join(', ')}`);
      case 'challenge': return t.data.rules;
      case 'budgets': return splitBudget(totalCents, t.data.shares).map((p) => `${categoryById(custom, p.categoryId)?.name ?? 'Category'}: ${totalCents ? formatMoney(p.amountCents / 100, currency) : `${Math.round((t.data.shares.find((s) => s.categoryId === p.categoryId)!.share) * 100)}%`}`);
      case 'trackers': return t.data.trackers.map((x) => `${x.name} (${x.type === 'checkbox' ? 'yes/no' : x.type}${x.unit ? `, ${x.unit}` : ''})`);
    }
  })();
  return (
    <ListGroup>
      {lines.map((l, i) => <ListRow key={i} title={l} />)}
    </ListGroup>
  );
}

export default function TemplatesGallery() {
  const params = useLocalSearchParams<{ kind?: string }>();
  const { spacing } = useTheme();
  const { today } = useNow();
  const saved = useTemplates((s) => s.saved);
  const deleteTemplate = useTemplates((s) => s.deleteTemplate);
  const currency = useFinances((s) => s.currency);
  const [kind, setKind] = useState<TemplateKind | null>(TEMPLATE_KINDS.some((k) => k.value === params.kind) ? (params.kind as TemplateKind) : null);
  const [q, setQ] = useState('');
  const [open, setOpen] = useState<Template | null>(null);
  const [total, setTotal] = useState<number | null>(null);
  const [start, setStart] = useState<string | null>(today);
  const [result, setResult] = useState<(ApplyResult & { name: string }) | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [remove, setRemove] = useState<Template | null>(null);
  const builtIns = filterTemplates(BUILT_IN_TEMPLATES, kind, q);
  const mine = filterTemplates(saved, kind, q);

  const openSheet = (t: Template) => { setOpen(t); setTotal(null); setStart(today); setError(null); };
  const apply = () => {
    if (!open) return;
    if (open.kind === 'budgets' && (!total || total <= 0)) { setError('Enter your monthly budget first.'); return; }
    if (open.kind === 'challenge' && !start) { setError('Choose a start date.'); return; }
    const r = applyTemplate(open, { today, startDate: start ?? today, totalCents: total ? toCents(total) : undefined });
    setResult({ ...r, name: open.name });
    setOpen(null);
  };
  const row = (t: Template) => (
    <Card key={t.id} onPress={() => openSheet(t)} accessibilityLabel={`Use template ${t.name}`} style={{ gap: 4 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
        <AppText variant="bodyStrong" style={{ flex: 1 }}>{t.name}</AppText>
        <Badge label={TEMPLATE_KINDS.find((k) => k.value === t.kind)!.label} />
        {!t.builtIn ? <IconButton icon="trash" label={`Delete template ${t.name}`} size={32} onPress={() => setRemove(t)} /> : null}
      </View>
      {t.description ? <AppText variant="caption" tone="secondary">{t.description}</AppText> : null}
      <AppText variant="caption" tone="tertiary">{templateSummary(t)}</AppText>
    </Card>
  );

  return (
    <Screen header={<ScreenHeader largeTitle="Templates" right={<IconButton icon="plus" label="Save your own template" variant="accent" onPress={() => router.push('/templates/save')} />} />}>
      <AppText tone="secondary">Ready-made routines, workouts, challenges, budgets and trackers. Using one creates normal entries you can change freely.</AppText>
      <TextField label="Search" icon="search" value={q} onChangeText={setQ} placeholder="Search templates" />
      <ChipRow>
        <Chip label="All" selected={kind === null} onPress={() => setKind(null)} />
        {TEMPLATE_KINDS.map((k) => <Chip key={k.value} label={k.label} selected={kind === k.value} onPress={() => setKind(k.value)} />)}
      </ChipRow>
      {result ? (
        <Card style={{ gap: spacing.sm }}>
          <AppText variant="bodyStrong">{result.created ? `“${result.name}” added` : 'Nothing new to add'}</AppText>
          <AppText variant="caption" tone="secondary">
            {result.created ? `${result.created} item${result.created === 1 ? '' : 's'} created.` : ''}{result.skipped ? ` ${result.skipped} skipped because you already have them.` : ''}
          </AppText>
          {result.created ? <Button label="Open" size="sm" variant="secondary" onPress={() => router.push(result.route)} /> : null}
        </Card>
      ) : null}
      {mine.length ? (<><SectionHeader title="Your templates" /><View style={{ gap: spacing.sm }}>{mine.map(row)}</View></>) : null}
      <SectionHeader title="Built in" />
      {builtIns.length ? <View style={{ gap: spacing.sm }}>{builtIns.map(row)}</View> : <EmptyState icon="search" title="No templates match" message="Try another search or category." />}
      <ComingLater items={['Share templates with friends and the community', 'Study plan and revision schedule templates (with AI Study Tools)']} />

      <Sheet visible={!!open} onClose={() => setOpen(null)} title={open?.name}
        footer={<View style={{ gap: spacing.sm }}>{error ? <AppText variant="caption" tone="danger" align="center">{error}</AppText> : null}<Button label="Use this template" onPress={apply} /></View>}>
        {open ? (
          <>
            {open.description ? <AppText tone="secondary">{open.description}</AppText> : null}
            {open.kind === 'budgets' ? (
              <NumberField label="Your monthly budget" value={total} onChange={(n) => { setTotal(n); setError(null); }} prefix={currencySymbol(currency)} decimals={2} hint="We split it across categories by the template’s shares" />
            ) : null}
            {open.kind === 'challenge' ? <DateField label="Start date" value={start} onChange={setStart} /> : null}
            <AppText variant="label" tone="secondary">This will add</AppText>
            <Preview t={open} totalCents={total ? toCents(total) : 0} />
            {open.kind === 'budgets' ? <AppText variant="caption" tone="tertiary">Budgets replace any existing budget for the same category.</AppText> : <AppText variant="caption" tone="tertiary">Anything you already have with the same name is skipped.</AppText>}
          </>
        ) : null}
      </Sheet>
      <ConfirmDialog visible={!!remove} title="Delete this template?" message="Anything you created from it stays." confirmLabel="Delete" destructive
        onCancel={() => setRemove(null)} onConfirm={() => { if (remove) deleteTemplate(remove.id); setRemove(null); }} />
    </Screen>
  );
}
