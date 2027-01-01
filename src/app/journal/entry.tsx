import { JournalLock } from '@/features/journal/JournalLock';
import React, { useState } from 'react';
import { View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { AppText, Card, DateField, FormScreen, IconButton, RatingPicker, SectionHeader, TextField } from '@/components';
import { useJournal } from '@/state';
import { useNow } from '@/hooks/useToday';
import { useTheme } from '@/theme/ThemeProvider';
import { isEntryEmpty, nextPrompt, promptFor, wordCount } from '@/features/journal/logic';
import { MOOD_LABELS } from '@/features/journal/types';
import { FEATURE_MAP } from '@/features/registry/features';

export default function JournalEntryEditLocked() {
  return <JournalLock><JournalEntryEdit /></JournalLock>;
}

function JournalEntryEdit() {
  const { id, prompt: withPrompt } = useLocalSearchParams<{ id?: string; prompt?: string }>();
  const { spacing } = useTheme();
  const { today } = useNow();
  const existing = useJournal((s) => s.entries.find((e) => e.id === id));
  const { addEntry, updateEntry, deleteEntry } = useJournal.getState();
  const [date, setDate] = useState(existing?.date ?? today);
  const [title, setTitle] = useState(existing?.title ?? '');
  const [body, setBody] = useState(existing?.body ?? '');
  const [mood, setMood] = useState<number | null>(existing?.mood ?? null);
  const [prompt, setPrompt] = useState<string | undefined>(existing?.prompt ?? (withPrompt ? promptFor(today) : undefined));
  const [g, setG] = useState<string[]>(() => { const x = [...(existing?.gratitude ?? [])]; while (x.length < 3) x.push(''); return x; });

  return (
    <FormScreen title={existing ? 'Edit entry' : 'New entry'} saveLabel="Save entry" fallback="/journal"
      onSave={() => {
        const draft = { date, title, body, mood, gratitude: g, prompt };
        if (date > today) return 'Journal entries can’t be in the future.';
        if (isEntryEmpty(draft)) return 'Write something, add a mood or a gratitude first.';
        if (existing) updateEntry(existing.id, draft);
        else addEntry(draft);
      }}
      onDelete={existing ? () => deleteEntry(existing.id) : undefined} deleteTitle="Delete this entry?" deleteMessage="This entry will be permanently deleted.">
      <DateField label="Date" value={date} onChange={(d) => d && setDate(d)} />
      <RatingPicker label="Mood" value={mood} onChange={setMood} lowLabel={MOOD_LABELS[0]} highLabel={MOOD_LABELS[4]} color={FEATURE_MAP.journal.color} />
      {mood ? <AppText variant="caption" tone="secondary">{MOOD_LABELS[mood - 1]}</AppText> : null}
      <Card style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
        <View style={{ flex: 1, gap: 2 }}>
          <AppText variant="label" tone="secondary">Prompt</AppText>
          <AppText>{prompt ?? 'Free writing — tap the arrow for a prompt.'}</AppText>
        </View>
        <IconButton icon="reset" label="Another prompt" onPress={() => setPrompt(nextPrompt(prompt))} />
        {prompt ? <IconButton icon="close" label="No prompt" onPress={() => setPrompt(undefined)} /> : null}
      </Card>
      <TextField label="Title (optional)" value={title} onChangeText={setTitle} maxLength={80} />
      <TextField label="Entry" value={body} onChangeText={setBody} multiline placeholder="Write freely…" style={{ minHeight: 200 }} hint={`${wordCount(body)} words`} />
      <SectionHeader title="Grateful for" />
      {g.map((v, i) => (
        <TextField key={i} value={v} onChangeText={(t) => setG((arr) => arr.map((x, j) => (j === i ? t : x)))} placeholder={`${i + 1}.`} accessibilityLabel={`Gratitude ${i + 1}`} maxLength={120} />
      ))}
    </FormScreen>
  );
}
