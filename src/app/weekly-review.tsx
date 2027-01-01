import React, { useState } from 'react';
import { View } from 'react-native';
import { router } from 'expo-router';
import { AppText, Button, Card, ConfirmDialog, EmptyState, IconButton, ListGroup, ListRow, Notice, Screen, ScreenHeader, SectionHeader } from '@/components';
import { AiGate, useAiBlocker } from '@/features/ai/AiGate';
import { buildAiContext } from '@/features/ai/context';
import { aiErrorMessage, localTimeLabel, resetLabel } from '@/features/ai/logic';
import { allowedAiFeatures, currentAiContextInputs } from '@/services/ai';
import { runAiTool } from '@/services/aiTools';
import { useAi, usePreferences } from '@/state';
import type { SavedReview } from '@/state/ai';
import { useTheme } from '@/theme/ThemeProvider';
import { FEATURE_MAP } from '@/features/registry/features';
import { uuid } from '@/utilities/id';

function ReviewCard({ review }: { review: SavedReview }) {
  const { spacing } = useTheme();
  const r = review.result;
  const block = (title: string, items: string[], mark: string) => (items.length ? (
    <View style={{ gap: 4 }}>
      <AppText variant="label" tone="secondary">{title}</AppText>
      {items.map((t, i) => <AppText key={i}>{mark} {t}</AppText>)}
    </View>
  ) : null);
  return (
    <Card style={{ gap: spacing.md }}>
      <AppText variant="caption" tone="tertiary">{new Date(review.at).toLocaleDateString('en-AU', { weekday: 'long', day: 'numeric', month: 'long' })}</AppText>
      <AppText variant="title">{r.headline}</AppText>
      {block('What went well', r.wins, '✓')}
      {block('Worth watching', r.watch, '•')}
      {block('For next week', r.nextWeek, '→')}
    </Card>
  );
}

export default function WeeklyReview() {
  const reviews = useAi((s) => s.reviews);
  const { addReview, deleteReview } = useAi.getState();
  const blocked = useAiBlocker() !== null;
  // Subscribe so the list updates once saved settings load (and after a change in AI permissions).
  usePreferences((s) => s.aiPermissions);
  usePreferences((s) => s.enabledFeatures);
  const allowed = allowedAiFeatures();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<string | null>(null);
  const latest = reviews[0];
  const older = reviews.slice(1);

  const write = async () => {
    setBusy(true);
    setError(null);
    const now = new Date();
    const res = await runAiTool({ task: 'weekly_review', context: buildAiContext(currentAiContextInputs(now)), localTime: localTimeLabel(now) });
    setBusy(false);
    if (!res.ok) { setError(aiErrorMessage(res.code, resetLabel(new Date()))); return; }
    addReview({ id: uuid(), at: now.toISOString(), result: res.output.result });
  };

  return (
    <Screen header={<ScreenHeader largeTitle="Weekly review" subtitle="ALLWARD AI looks back at your week and suggests what to try next." right={latest ? <IconButton icon="trash" label="Delete latest review" onPress={() => setConfirm(latest.id)} /> : undefined} />}>
      <AiGate />
      {!blocked && allowed.length === 0 ? (
        <Notice icon="shield" title="Nothing to review yet" message="The review only uses features you allow in AI permissions. Allow a few (like Habits, Calendar or Study) first." />
      ) : null}
      {!blocked ? (
        <ListGroup>
          <ListRow icon="shield" title="Uses" subtitle={allowed.length ? allowed.map((id) => FEATURE_MAP[id].name).join(', ') : 'Nothing allowed yet'} onPress={() => router.push('/settings/ai')} />
        </ListGroup>
      ) : null}
      {error ? <Notice icon="warning" tone="warning" message={error} /> : null}
      <Button label={busy ? 'Writing…' : latest ? 'Write a new review' : 'Write my weekly review'} icon="sparkles" loading={busy} disabled={blocked || allowed.length === 0} onPress={() => void write()} />
      <AppText variant="caption" tone="tertiary">Uses one AI message. Reviews are saved on this phone only.</AppText>
      {latest ? <ReviewCard review={latest} /> : <EmptyState icon="chart" title="No reviews yet" message="Write one at the end of your week. It’s a quick look at what went well and what to adjust." />}
      {older.length ? (
        <>
          <SectionHeader title="Earlier reviews" />
          {older.map((r) => <ReviewCard key={r.id} review={r} />)}
        </>
      ) : null}
      <ConfirmDialog
        visible={confirm !== null}
        title="Delete this review?"
        message="It’s removed from this phone."
        confirmLabel="Delete"
        destructive
        onConfirm={() => { if (confirm) deleteReview(confirm); setConfirm(null); }}
        onCancel={() => setConfirm(null)}
      />
    </Screen>
  );
}
