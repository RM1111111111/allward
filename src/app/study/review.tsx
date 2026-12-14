import React, { useMemo, useState } from 'react';
import { Pressable, View } from 'react-native';
import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { AppText, Button, EmptyState, ProgressBar, Screen, ScreenHeader } from '@/components';
import { useStudy } from '@/state';
import { useNow } from '@/hooks/useToday';
import { useTheme } from '@/theme/ThemeProvider';
import { dueCards } from '@/features/study/logic';
import type { ReviewRating } from '@/features/study/types';

const RATINGS: { value: ReviewRating; label: string; hint: string }[] = [
  { value: 'again', label: 'Again', hint: 'Forgot' },
  { value: 'hard', label: 'Hard', hint: 'Struggled' },
  { value: 'good', label: 'Good', hint: 'Got it' },
  { value: 'easy', label: 'Easy', hint: 'Instantly' },
];

export default function Review() {
  const { deck: deckId, mode } = useLocalSearchParams<{ deck: string; mode?: string }>();
  const practice = mode === 'practice';
  const { colors, spacing, radius, typography } = useTheme();
  const { today } = useNow();
  const deck = useStudy((s) => s.decks.find((d) => d.id === deckId));
  const allCards = useStudy((s) => s.cards);
  const review = useStudy((s) => s.review);
  // Snapshot the queue when the session starts so cards don't vanish mid-review.
  const queue = useMemo(() => {
    const inDeck = allCards.filter((c) => c.deckId === deckId);
    return (practice ? inDeck : dueCards(inDeck, today)).map((c) => c.id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [deckId]);
  const [index, setIndex] = useState(0);
  const [shown, setShown] = useState(false);
  const [again, setAgain] = useState(0);
  if (!deck) return <Redirect href="/study" />;
  const card = allCards.find((c) => c.id === queue[index]);
  const finished = index >= queue.length;

  const rate = (r: ReviewRating) => {
    if (!card) return;
    if (!practice) review(card.id, r, today);
    if (r === 'again') setAgain((n) => n + 1);
    setShown(false);
    setIndex((i) => i + 1);
  };

  return (
    <Screen header={<ScreenHeader title={practice ? `${deck.name} · practice` : deck.name} />}>
      {queue.length === 0 ? (
        <EmptyState icon="cards" title="Nothing to review" message="Add cards to this deck first." />
      ) : finished ? (
        <View style={{ gap: spacing.lg, paddingTop: spacing.xl }}>
          <EmptyState icon="award" title="Session complete" message={`You reviewed ${queue.length} card${queue.length === 1 ? '' : 's'}${again ? ` and marked ${again} to see again soon` : ''}.${practice ? ' Practice mode doesn’t change your review schedule.' : ''}`} />
          <Button label="Done" onPress={() => router.back()} />
        </View>
      ) : card ? (
        <>
          <ProgressBar value={index / queue.length} label={`Card ${index + 1} of ${queue.length}`} />
          <AppText variant="caption" tone="secondary" align="center">Card {index + 1} of {queue.length}</AppText>
          <Pressable onPress={() => setShown(true)} accessibilityRole="button" accessibilityLabel={shown ? 'Answer shown' : 'Show answer'}
            style={{ minHeight: 280, borderRadius: radius.xl, backgroundColor: colors.surface, padding: spacing.xl, justifyContent: 'center', gap: spacing.lg, borderWidth: 1, borderColor: colors.border }}>
            <AppText style={{ ...typography.title }} align="center">{card.front}</AppText>
            {shown ? (
              <>
                <View style={{ height: 1, backgroundColor: colors.border }} />
                <AppText variant="heading" tone="secondary" align="center" style={{ fontFamily: 'Inter_400Regular' }}>{card.back}</AppText>
              </>
            ) : <AppText variant="caption" tone="tertiary" align="center">Tap to show the answer</AppText>}
          </Pressable>
          {shown ? (
            <View style={{ flexDirection: 'row', gap: spacing.sm }}>
              {RATINGS.map((r) => (
                <Pressable key={r.value} onPress={() => rate(r.value)} accessibilityRole="button" accessibilityLabel={`${r.label}: ${r.hint}`}
                  style={({ pressed }) => ({ flex: 1, paddingVertical: spacing.md, alignItems: 'center', borderRadius: radius.md, backgroundColor: r.value === 'good' ? colors.accent : pressed ? colors.surfacePressed : colors.surface, borderWidth: 1, borderColor: r.value === 'again' ? colors.danger : colors.border })}>
                  <AppText variant="bodyStrong" color={r.value === 'good' ? colors.onAccent : r.value === 'again' ? colors.danger : colors.text}>{r.label}</AppText>
                  <AppText variant="caption" color={r.value === 'good' ? colors.onAccent : colors.textTertiary} style={{ fontSize: 11 }}>{r.hint}</AppText>
                </Pressable>
              ))}
            </View>
          ) : <Button label="Show answer" onPress={() => setShown(true)} />}
        </>
      ) : <Button label="Next card" variant="secondary" onPress={() => setIndex((i) => i + 1)} />}
    </Screen>
  );
}
