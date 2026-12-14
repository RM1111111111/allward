import React, { useState } from 'react';
import { View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { AppText, Button, Chip, ChipRow, DateField, FormScreen, ListGroup, ListRow, NumberField, SectionHeader, SegmentedControl, TextField, Toggle } from '@/components';
import { useNutrition } from '@/state';
import { useNow } from '@/hooks/useToday';
import { useTheme } from '@/theme/ThemeProvider';
import { caloriesFromMacros, recentFoods, scaleMacros, validateFood } from '@/features/nutrition/logic';
import { MEAL_TYPES, type Macros, type MealType } from '@/features/nutrition/types';
import { formatNumber } from '@/utilities/format';
import { isValidDateKey } from '@/utilities/dates';

function defaultMeal(minutes: number): MealType {
  if (minutes < 10 * 60 + 30) return 'breakfast';
  if (minutes < 15 * 60) return 'lunch';
  if (minutes < 21 * 60) return 'dinner';
  return 'snack';
}

export default function FoodEdit() {
  const { id, meal: mealParam, date: dateParam } = useLocalSearchParams<{ id?: string; meal?: MealType; date?: string }>();
  const { spacing } = useTheme();
  const { today, minutes } = useNow();
  const logs = useNutrition((s) => s.logs);
  const foods = useNutrition((s) => s.foods);
  const existing = logs.find((l) => l.id === id);
  const { addLog, updateLog, deleteLog, addFood } = useNutrition.getState();
  const [meal, setMeal] = useState<MealType>(existing?.meal ?? (mealParam && MEAL_TYPES.some((m) => m.value === mealParam) ? mealParam : defaultMeal(minutes)));
  const [date, setDate] = useState(existing?.date ?? (dateParam && isValidDateKey(dateParam) ? dateParam : today));
  const [name, setName] = useState(existing?.name ?? '');
  const [servings, setServings] = useState<number | null>(existing?.servings ?? 1);
  const [cal, setCal] = useState<number | null>(existing?.perServing.calories ?? null);
  const [p, setP] = useState<number | null>(existing?.perServing.protein ?? null);
  const [c, setC] = useState<number | null>(existing?.perServing.carbs ?? null);
  const [f, setF] = useState<number | null>(existing?.perServing.fat ?? null);
  const [savedFoodId, setSavedFoodId] = useState<string | null>(existing?.savedFoodId ?? null);
  const [saveToFoods, setSaveToFoods] = useState(false);
  const fromMacros = caloriesFromMacros(p, c, f);
  const fill = (x: { name: string; perServing: Macros }, sid: string | null) => {
    setName(x.name); setCal(x.perServing.calories); setP(x.perServing.protein); setC(x.perServing.carbs); setF(x.perServing.fat); setSavedFoodId(sid); setServings(1);
  };
  const quick = [...foods.filter((x) => x.favourite), ...foods.filter((x) => !x.favourite)].slice(0, 10);
  const recent = recentFoods(logs, 8).filter((r) => !quick.some((q) => q.name.toLowerCase() === r.name.toLowerCase()));
  const total = cal !== null && servings ? scaleMacros({ calories: cal, protein: p, carbs: c, fat: f }, servings) : null;

  return (
    <FormScreen title={existing ? 'Edit food' : 'Add food'} saveLabel={existing ? 'Save changes' : 'Add food'} fallback="/nutrition"
      onSave={() => {
        const err = validateFood({ name, calories: cal, servings });
        if (err) return err;
        if (date > today) return 'You can’t log food for a future day.';
        const perServing = { calories: cal!, protein: p, carbs: c, fat: f };
        let sid = savedFoodId;
        if (saveToFoods && !existing) sid = addFood({ name, serving: '1 serving', perServing, favourite: false }).id;
        const input = { date, meal, name, servings: servings!, perServing, savedFoodId: sid };
        if (existing) updateLog(existing.id, input);
        else addLog(input);
      }}
      onDelete={existing ? () => deleteLog(existing.id) : undefined} deleteTitle="Remove this food?">
      {!existing && (quick.length || recent.length) ? (
        <View style={{ gap: spacing.sm }}>
          <SectionHeader title="Quick add" />
          <ChipRow>
            {quick.map((x) => <Chip key={x.id} label={x.name} icon={x.favourite ? 'star' : undefined} selected={savedFoodId === x.id} onPress={() => fill(x, x.id)} />)}
            {recent.map((x) => <Chip key={x.id} label={x.name} selected={false} onPress={() => fill(x, x.savedFoodId ?? null)} />)}
          </ChipRow>
        </View>
      ) : null}
      <SegmentedControl<MealType> options={MEAL_TYPES.map((m) => ({ value: m.value, label: m.label }))} value={meal} onChange={setMeal} />
      <TextField label="Food" value={name} onChangeText={(t) => { setName(t); setSavedFoodId(null); }} placeholder="e.g. Chicken wrap" maxLength={60} />
      <NumberField label="Servings" value={servings} onChange={setServings} decimals={2} min={0.01} max={50} />
      <SectionHeader title="Per serving" />
      <NumberField label="Calories" value={cal} onChange={setCal} decimals={0} suffix="kcal" max={10000} />
      {cal === null && fromMacros !== null ? (
        <Button label={`Use ${fromMacros} kcal (from macros)`} size="sm" variant="ghost" onPress={() => setCal(fromMacros)} />
      ) : null}
      <NumberField label="Protein (optional)" value={p} onChange={setP} decimals={1} suffix="grams" max={1000} />
      <NumberField label="Carbs (optional)" value={c} onChange={setC} decimals={1} suffix="grams" max={1000} />
      <NumberField label="Fat (optional)" value={f} onChange={setF} decimals={1} suffix="grams" max={1000} />
      {total && servings !== 1 ? <AppText variant="caption" tone="secondary">Total: {total.calories} kcal · P {formatNumber(total.protein ?? 0, 1)} · C {formatNumber(total.carbs ?? 0, 1)} · F {formatNumber(total.fat ?? 0, 1)}</AppText> : null}
      <DateField label="Date" value={date} onChange={(d) => d && setDate(d)} />
      {!existing && !savedFoodId ? (
        <ListGroup>
          <ListRow title="Save to my foods" subtitle="Add it again in one tap" right={<Toggle value={saveToFoods} onChange={setSaveToFoods} label="Save to my foods" />} />
        </ListGroup>
      ) : null}
    </FormScreen>
  );
}
