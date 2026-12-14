import React, { useState } from 'react';
import { router } from 'expo-router';
import { AppText, Button, EmptyState, IconButton, ListGroup, ListRow, NumberField, Screen, ScreenHeader, Sheet, TextField, Toggle } from '@/components';
import { useNutrition } from '@/state';
import type { SavedFood } from '@/features/nutrition/types';
import { formatNumber } from '@/utilities/format';

export default function SavedFoods() {
  const foods = useNutrition((s) => s.foods);
  const [editing, setEditing] = useState<SavedFood | 'new' | null>(null);
  const sorted = [...foods].sort((a, b) => Number(b.favourite) - Number(a.favourite) || a.name.localeCompare(b.name));
  return (
    <Screen header={<ScreenHeader title="My foods" right={<IconButton icon="plus" label="New saved food" variant="accent" onPress={() => setEditing('new')} />} />}>
      {sorted.length ? (
        <ListGroup>
          {sorted.map((f) => (
            <ListRow key={f.id} icon={f.favourite ? 'star' : undefined} title={f.name} subtitle={`${f.serving} · P ${formatNumber(f.perServing.protein ?? 0, 0)} · C ${formatNumber(f.perServing.carbs ?? 0, 0)} · F ${formatNumber(f.perServing.fat ?? 0, 0)}`} value={`${f.perServing.calories} kcal`} onPress={() => setEditing(f)} />
          ))}
        </ListGroup>
      ) : <EmptyState icon="star" title="No saved foods yet" message="Save foods you eat often so you can add them in one tap." actionLabel="Add a food" onAction={() => setEditing('new')} />}
      <AppText variant="caption" tone="tertiary">Tip: favourites appear first in Quick add.</AppText>
      <Button label="Back to today" variant="ghost" size="sm" onPress={() => router.replace('/nutrition')} />
      {editing ? <FoodSheet food={editing === 'new' ? null : editing} onClose={() => setEditing(null)} /> : null}
    </Screen>
  );
}

function FoodSheet({ food, onClose }: { food: SavedFood | null; onClose: () => void }) {
  const { addFood, updateFood, deleteFood } = useNutrition.getState();
  const [name, setName] = useState(food?.name ?? '');
  const [serving, setServing] = useState(food?.serving ?? '1 serving');
  const [cal, setCal] = useState<number | null>(food?.perServing.calories ?? null);
  const [p, setP] = useState<number | null>(food?.perServing.protein ?? null);
  const [c, setC] = useState<number | null>(food?.perServing.carbs ?? null);
  const [f, setF] = useState<number | null>(food?.perServing.fat ?? null);
  const [fav, setFav] = useState(food?.favourite ?? false);
  const [err, setErr] = useState<string | null>(null);
  const save = () => {
    if (!name.trim()) return setErr('Give the food a name.');
    if (cal === null) return setErr('Enter the calories per serving.');
    const input = { name: name.trim(), serving: serving.trim() || '1 serving', perServing: { calories: cal, protein: p, carbs: c, fat: f }, favourite: fav };
    if (food) updateFood(food.id, input); else addFood(input);
    onClose();
  };
  return (
    <Sheet visible onClose={onClose} title={food ? 'Edit food' : 'New food'}
      footer={<>
        {err ? <AppText variant="caption" tone="danger" align="center">{err}</AppText> : null}
        <Button label="Save" onPress={save} />
        {food ? <Button label="Delete" variant="ghost" size="md" onPress={() => { deleteFood(food.id); onClose(); }} /> : null}
      </>}>
      <TextField label="Name" value={name} onChangeText={setName} maxLength={60} />
      <TextField label="Serving size" value={serving} onChangeText={setServing} placeholder="e.g. 1 cup, 100 g" maxLength={30} />
      <NumberField label="Calories per serving" value={cal} onChange={setCal} decimals={0} max={10000} />
      <NumberField label="Protein (g)" value={p} onChange={setP} decimals={1} max={1000} />
      <NumberField label="Carbs (g)" value={c} onChange={setC} decimals={1} max={1000} />
      <NumberField label="Fat (g)" value={f} onChange={setF} decimals={1} max={1000} />
      <ListGroup><ListRow title="Favourite" right={<Toggle value={fav} onChange={setFav} label="Favourite" />} /></ListGroup>
    </Sheet>
  );
}
