import React, { useState } from 'react';
import { useLocalSearchParams } from 'expo-router';
import { ColorSwatches, FormScreen, NumberField, SectionHeader, SegmentedControl, TextField } from '@/components';
import { useBusiness, useFinances } from '@/state';
import { fromCents, toCents } from '@/features/finances/logic';
import type { ProjectStatus } from '@/features/business/types';
import { TRACKER_COLORS } from '@/theme/tokens';
import { currencySymbol } from '@/utilities/format';

export default function ProjectEdit() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const existing = useBusiness((s) => s.projects.find((p) => p.id === id));
  const count = useBusiness((s) => s.projects.length);
  const currency = useFinances((s) => s.currency);
  const { addProject, updateProject, deleteProject } = useBusiness.getState();
  const [name, setName] = useState(existing?.name ?? '');
  const [description, setDescription] = useState(existing?.description ?? '');
  const [color, setColor] = useState(existing?.color ?? TRACKER_COLORS[(count + 3) % TRACKER_COLORS.length]);
  const [status, setStatus] = useState<ProjectStatus>(existing?.status ?? 'active');
  const [goal, setGoal] = useState<number | null>(existing?.monthlyRevenueGoalCents != null ? fromCents(existing.monthlyRevenueGoalCents) : null);
  return (
    <FormScreen title={existing ? 'Edit project' : 'New project'} saveLabel="Save" fallback="/business"
      onSave={() => {
        if (!name.trim()) return 'Name the project.';
        const input = { name: name.trim(), description: description.trim() || undefined, color, status, monthlyRevenueGoalCents: goal && goal > 0 ? toCents(goal) : null };
        if (existing) updateProject(existing.id, input);
        else addProject(input);
      }}
      onDelete={existing ? () => deleteProject(existing.id) : undefined} deleteTitle="Delete this project?" deleteMessage="Its revenue, expenses, milestones and work sessions are deleted too. To keep the history, set it to Closed instead.">
      <TextField label="Project name" value={name} onChangeText={setName} placeholder="e.g. Sneaker reselling" maxLength={50} autoFocus={!existing} />
      <TextField label="What is it? (optional)" value={description} onChangeText={setDescription} multiline placeholder="A sentence about the business" />
      <NumberField label="Monthly revenue goal (optional)" value={goal} onChange={setGoal} prefix={currencySymbol(currency)} decimals={2} />
      {existing ? (
        <>
          <SectionHeader title="Status" />
          <SegmentedControl<ProjectStatus> options={[{ value: 'active', label: 'Active' }, { value: 'paused', label: 'Paused' }, { value: 'closed', label: 'Closed' }]} value={status} onChange={setStatus} />
        </>
      ) : null}
      <SectionHeader title="Colour" />
      <ColorSwatches colors={TRACKER_COLORS} value={color} onChange={setColor} size={30} />
    </FormScreen>
  );
}
