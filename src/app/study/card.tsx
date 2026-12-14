import React, { useState } from 'react';
import { Redirect, useLocalSearchParams } from 'expo-router';
import { FormScreen, TextField } from '@/components';
import { useStudy } from '@/state';

export default function CardEdit() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const card = useStudy((s) => s.cards.find((c) => c.id === id));
  const { updateCard, deleteCard } = useStudy.getState();
  const [front, setFront] = useState(card?.front ?? '');
  const [back, setBack] = useState(card?.back ?? '');
  if (!card) return <Redirect href="/study" />;
  return (
    <FormScreen title="Edit card" saveLabel="Save card" fallback={`/study/deck?id=${card.deckId}`}
      onSave={() => { if (!front.trim() || !back.trim()) return 'Fill in both sides of the card.'; updateCard(card.id, { front: front.trim(), back: back.trim() }); }}
      onDelete={() => deleteCard(card.id)} deleteTitle="Delete this card?">
      <TextField label="Front (question)" value={front} onChangeText={setFront} multiline />
      <TextField label="Back (answer)" value={back} onChangeText={setBack} multiline />
    </FormScreen>
  );
}
