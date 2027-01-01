import React, { useMemo, useState } from 'react';
import { AppText, Chip, ChipRow, EmptyState, FormScreen, ListGroup, ListRow, SectionHeader, TextField, Toggle } from '@/components';
import { useChallenges, useFinances, useGym, useHabits, useTemplates, useTrackers } from '@/state';
import { captureSources, capturePayload } from '@/features/templates/apply';
import { TEMPLATE_KINDS, type TemplateKind } from '@/features/templates/types';
import { categoryById } from '@/features/finances/parts';

export default function SaveTemplate() {
  const [kind, setKind] = useState<TemplateKind>('habits');
  const [selected, setSelected] = useState<string[]>([]);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const saveTemplate = useTemplates((s) => s.saveTemplate);
  // Subscribe so the list reflects current data.
  const habits = useHabits((s) => s.habits);
  const routines = useGym((s) => s.routines);
  const challenges = useChallenges((s) => s.challenges);
  const budgets = useFinances((s) => s.budgets);
  const custom = useFinances((s) => s.customCategories);
  const trackers = useTrackers((s) => s.trackers);
  // captureSources reads the stores directly; the subscriptions above make it re-run when they change.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const sources = useMemo(() => captureSources(kind), [kind, habits, routines, challenges, budgets, trackers]);
  const single = kind === 'challenge';
  const toggle = (id: string) => setSelected(single ? [id] : selected.includes(id) ? selected.filter((x) => x !== id) : [...selected, id]);

  return (
    <FormScreen title="Save a template" saveLabel="Save template" fallback="/templates"
      onSave={() => {
        if (!name.trim()) return 'Name your template.';
        const payload = capturePayload(kind, selected.filter((id) => sources.some((s) => s.id === id)));
        if (!payload) return 'Choose at least one item to include.';
        saveTemplate(name, description, payload);
      }}>
      <AppText tone="secondary">Save things you’ve set up so you can reuse them later. Templates hold the setup only — never your history or amounts logged.</AppText>
      <SectionHeader title="What to save" />
      <ChipRow>
        {TEMPLATE_KINDS.map((k) => <Chip key={k.value} label={k.label} selected={kind === k.value} onPress={() => { setKind(k.value); setSelected([]); }} />)}
      </ChipRow>
      {sources.length ? (
        <ListGroup>
          {sources.map((s) => {
            const label = kind === 'budgets' ? categoryById(custom, s.label)?.name ?? 'Category' : s.label;
            return <ListRow key={s.id} title={label} subtitle={s.detail} right={<Toggle value={selected.includes(s.id)} onChange={() => toggle(s.id)} label={`Include ${label}`} />} />;
          })}
        </ListGroup>
      ) : (
        <EmptyState icon="layers" title="Nothing to save yet" message={`You don’t have any ${TEMPLATE_KINDS.find((k) => k.value === kind)!.label.toLowerCase()} set up.`} />
      )}
      {kind === 'budgets' ? <AppText variant="caption" tone="tertiary">Budgets are saved as shares of their total, so you can reuse them with a different monthly amount.</AppText> : null}
      <TextField label="Template name" value={name} onChangeText={setName} placeholder="e.g. My exam-season routine" maxLength={50} />
      <TextField label="Description (optional)" value={description} onChangeText={setDescription} maxLength={140} />
    </FormScreen>
  );
}
