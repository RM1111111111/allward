import React, { useState } from 'react';
import { Pressable, View } from 'react-native';
import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { AppText, Button, Card, IconButton, Screen, ScreenHeader, SectionHeader, StatsCard, TextField } from '@/components';
import { useStudy } from '@/state';
import { useNow } from '@/hooks/useToday';
import { useTheme } from '@/theme/ThemeProvider';
import { daysUntil, dueCards } from '@/features/study/logic';

export default function DeckDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { colors, spacing, radius } = useTheme();
  const { today } = useNow();
  const deck = useStudy((s) => s.decks.find((d) => d.id === id));
  const cards = useStudy((s) => s.cards).filter((c) => c.deckId === id);
  const addCard = useStudy((s) => s.addCard);
  const [front, setFront] = useState('');
  const [back, setBack] = useState('');
  const [err, setErr] = useState<string | null>(null);
  if (!deck) return <Redirect href="/study" />;
  const due = dueCards(cards, today);
  const mastered = cards.filter((c) => c.intervalDays >= 21).length;
  const nextDue = cards.length && !due.length ? Math.min(...cards.map((c) => daysUntil(c.due, today))) : null;

  const add = () => {
    if (!front.trim() || !back.trim()) return setErr('Fill in both sides of the card.');
    addCard(deck.id, front, back, today);
    setFront(''); setBack(''); setErr(null);
  };

  return (
    <Screen header={<ScreenHeader largeTitle={deck.name} right={<IconButton icon="edit" label="Edit deck" onPress={() => router.push(`/study/deck-edit?id=${deck.id}`)} />} />}>
      <StatsCard items={[{ value: String(cards.length), label: 'Cards' }, { value: String(due.length), label: 'To review' }, { value: String(mastered), label: 'Mastered' }]} />
      {due.length ? (
        <Button label={`Review ${due.length} card${due.length === 1 ? '' : 's'}`} icon="play" onPress={() => router.push(`/study/review?deck=${deck.id}`)} />
      ) : cards.length ? (
        <View style={{ gap: spacing.sm }}>
          <AppText tone="secondary" align="center">All caught up{nextDue !== null ? ` — next review ${nextDue <= 1 ? 'tomorrow' : `in ${nextDue} days`}` : ''}.</AppText>
          <Button label="Practise anyway" variant="secondary" size="md" onPress={() => router.push(`/study/review?deck=${deck.id}&mode=practice`)} />
        </View>
      ) : null}
      <SectionHeader title="Add a card" />
      <Card style={{ gap: spacing.md }}>
        <TextField label="Front (question)" value={front} onChangeText={(t) => { setFront(t); setErr(null); }} placeholder="Question or term" multiline />
        <TextField label="Back (answer)" value={back} onChangeText={(t) => { setBack(t); setErr(null); }} placeholder="Answer or definition" multiline />
        {err ? <AppText variant="caption" tone="danger">{err}</AppText> : null}
        <Button label="Add card" icon="plus" size="md" onPress={add} />
      </Card>
      {cards.length ? (
        <>
          <SectionHeader title={`Cards (${cards.length})`} />
          <View style={{ gap: spacing.sm }}>
            {cards.map((c) => {
              const n = daysUntil(c.due, today);
              return (
                <Pressable key={c.id} onPress={() => router.push(`/study/card?id=${c.id}`)} accessibilityRole="button" accessibilityLabel={`Card: ${c.front}`}
                  style={({ pressed }) => ({ padding: spacing.md, borderRadius: radius.md, backgroundColor: pressed ? colors.surfacePressed : colors.surface, gap: 2 })}>
                  <AppText variant="bodyStrong" numberOfLines={2}>{c.front}</AppText>
                  <AppText variant="caption" tone="secondary" numberOfLines={1}>{c.back}</AppText>
                  <AppText variant="caption" tone="tertiary">{n <= 0 ? 'Due now' : n === 1 ? 'Due tomorrow' : `Due in ${n} days`}</AppText>
                </Pressable>
              );
            })}
          </View>
        </>
      ) : null}
    </Screen>
  );
}
