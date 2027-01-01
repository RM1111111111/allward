import React, { useState } from 'react';
import { Image, Platform, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import * as ImagePicker from 'expo-image-picker';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import { AppText, Badge, Button, Card, Chip, ChipRow, Notice, NumberField, Screen, ScreenHeader, TextField, Toggle } from '@/components';
import { AiGate, useAiBlocker } from '@/features/ai/AiGate';
import { aiErrorMessage, resetLabel } from '@/features/ai/logic';
import { MEAL_TYPES, type MealType } from '@/features/nutrition/types';
import { kcalMid, type FoodEstimateItem } from '../../../supabase/functions/_shared/ai-tools-core.ts';
import { runAiTool } from '@/services/aiTools';
import { useNutrition } from '@/state';
import { useTheme } from '@/theme/ThemeProvider';
import { isValidDateKey, todayKey } from '@/utilities/dates';

/** An estimate the person can correct before it goes in the log. */
interface Draft { include: boolean; name: string; serving: string; calories: number | null; protein: number | null; carbs: number | null; fat: number | null; range: string; confidence: FoodEstimateItem['confidence'] }

const PHOTO_WIDTH = 1280;

function mealForNow(now: Date): MealType {
  const h = now.getHours();
  return h < 10 ? 'breakfast' : h < 15 ? 'lunch' : h < 21 ? 'dinner' : 'snack';
}

export default function FoodPhoto() {
  const params = useLocalSearchParams<{ date?: string }>();
  const date = params.date && isValidDateKey(params.date) ? params.date : todayKey();
  const { colors, spacing } = useTheme();
  const addLog = useNutrition((s) => s.addLog);
  const blocked = useAiBlocker() !== null;
  const [photo, setPhoto] = useState<{ uri: string; base64: string } | null>(null);
  const [note, setNote] = useState('');
  const [meal, setMeal] = useState<MealType>(mealForNow(new Date()));
  const [items, setItems] = useState<Draft[] | null>(null);
  const [aiNote, setAiNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const pick = async (from: 'camera' | 'library') => {
    setError(null);
    try {
      if (from === 'camera') {
        const perm = await ImagePicker.requestCameraPermissionsAsync();
        if (!perm.granted) { setError('Camera access is off. You can turn it on in your phone’s Settings → ALLWARD.'); return; }
      }
      const res = from === 'camera'
        ? await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], quality: 1 })
        : await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 1 });
      if (res.canceled || !res.assets?.length) return;
      // Shrunk on the phone before it's sent: smaller, faster, and no location or camera details.
      const first = await ImageManipulator.manipulate(res.assets[0].uri).renderAsync();
      const ref = first.width > PHOTO_WIDTH ? await ImageManipulator.manipulate(first).resize({ width: PHOTO_WIDTH, height: null }).renderAsync() : first;
      const out = await ref.saveAsync({ compress: 0.75, format: SaveFormat.JPEG, base64: true });
      if (!out.base64) throw new Error('no data');
      setPhoto({ uri: out.uri, base64: out.base64 });
      setItems(null);
    } catch {
      setError('That photo couldn’t be opened. Try another one.');
    }
  };

  const estimate = async () => {
    if (!photo) return;
    setBusy(true);
    setError(null);
    const res = await runAiTool({ task: 'food_photo', file: { mediaType: 'image/jpeg', data: photo.base64 }, note: note.trim() });
    setBusy(false);
    if (!res.ok) { setError(aiErrorMessage(res.code, resetLabel(new Date()))); return; }
    const r = res.output.result;
    setAiNote(r.note);
    if (r.notFood) { setItems([]); return; }
    setItems(r.items.map((i) => ({
      include: true, name: i.name, serving: i.serving, calories: kcalMid(i), protein: i.protein, carbs: i.carbs, fat: i.fat,
      range: `${i.kcalLow}–${i.kcalHigh} kcal`, confidence: i.confidence,
    })));
  };

  const update = (i: number, patch: Partial<Draft>) => setItems((list) => list && list.map((d, k) => (k === i ? { ...d, ...patch } : d)));
  const chosen = (items ?? []).filter((d) => d.include);
  const invalid = chosen.some((d) => !d.name.trim() || d.calories === null || d.calories < 0);

  const save = () => {
    if (invalid || !chosen.length) return;
    for (const d of chosen) {
      addLog({
        date, meal, name: `${d.name.trim()} (photo estimate)`, servings: 1, savedFoodId: null,
        perServing: { calories: d.calories ?? 0, protein: d.protein, carbs: d.carbs, fat: d.fat },
      });
    }
    router.back();
  };

  return (
    <Screen header={<ScreenHeader title="Food photo estimate" />}>
      <AiGate />
      {Platform.OS === 'web' ? null : (
        <View style={{ flexDirection: 'row', gap: spacing.sm }}>
          <Button label={photo ? 'Retake' : 'Take photo'} icon="camera" variant="secondary" size="md" full={false} style={{ flex: 1 }} onPress={() => void pick('camera')} />
          <Button label="Choose photo" icon="image" variant="secondary" size="md" full={false} style={{ flex: 1 }} onPress={() => void pick('library')} />
        </View>
      )}
      {photo ? <Image source={{ uri: photo.uri }} accessibilityLabel="Your food photo" style={{ width: '100%', aspectRatio: 4 / 3, borderRadius: 12, backgroundColor: colors.surface }} resizeMode="cover" /> : null}
      {photo && !items ? (
        <>
          <TextField label="Anything to add? (optional)" value={note} onChangeText={setNote} placeholder="e.g. large bowl, cooked in olive oil, half eaten" maxLength={200} />
          <Button label={busy ? 'Estimating…' : 'Estimate'} icon="sparkles" loading={busy} disabled={blocked} onPress={() => void estimate()} />
          <AppText variant="caption" tone="tertiary">Uses one AI message. The photo is sent to Anthropic (the AI company behind Claude) for this estimate and isn’t saved by ALLWARD.</AppText>
        </>
      ) : null}
      {error ? <Notice icon="warning" tone="warning" message={error} /> : null}
      {items && items.length === 0 ? <Notice icon="info" message={aiNote || 'ALLWARD AI couldn’t see any food in that photo. Try another photo, or add the food yourself.'} /> : null}
      {items && items.length ? (
        <>
          <Notice icon="info" title="Estimates — check them" message={`${aiNote ? `${aiNote} ` : ''}Photos can’t show oil, sauces or exact portions. Change anything that looks off before adding.`} />
          {items.map((d, i) => (
            <Card key={i} style={{ gap: spacing.sm, opacity: d.include ? 1 : 0.6 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
                <AppText variant="bodyStrong" style={{ flex: 1 }}>{d.serving || 'Serving'}</AppText>
                <Badge label={`${d.confidence} confidence`} color={d.confidence === 'low' ? colors.warning : undefined} />
              </View>
              <Toggle label="Add this" value={d.include} onChange={(v) => update(i, { include: v })} />
              <TextField label="Food" value={d.name} onChangeText={(t) => update(i, { name: t })} maxLength={80} />
              <NumberField label="Calories" value={d.calories} onChange={(n) => update(i, { calories: n })} suffix="kcal" decimals={0} hint={`Estimated ${d.range}`} />
              <View style={{ flexDirection: 'row', gap: spacing.sm }}>
                <View style={{ flex: 1 }}><NumberField label="Protein" value={d.protein} onChange={(n) => update(i, { protein: n })} suffix="g" decimals={1} /></View>
                <View style={{ flex: 1 }}><NumberField label="Carbs" value={d.carbs} onChange={(n) => update(i, { carbs: n })} suffix="g" decimals={1} /></View>
                <View style={{ flex: 1 }}><NumberField label="Fat" value={d.fat} onChange={(n) => update(i, { fat: n })} suffix="g" decimals={1} /></View>
              </View>
            </Card>
          ))}
          <ChipRow>
            {MEAL_TYPES.map((m) => <Chip key={m.value} label={m.label} selected={meal === m.value} onPress={() => setMeal(m.value)} />)}
          </ChipRow>
          {invalid ? <AppText variant="caption" tone="danger">Each food you add needs a name and calories.</AppText> : null}
          <Button label={chosen.length ? `Add ${chosen.length} to ${MEAL_TYPES.find((m) => m.value === meal)!.label.toLowerCase()}` : 'Choose something to add'} icon="plus" disabled={invalid || !chosen.length} onPress={save} />
          <Button label="Start again" variant="ghost" size="sm" onPress={() => { setItems(null); setPhoto(null); setNote(''); }} />
        </>
      ) : null}
      <AppText variant="caption" tone="tertiary">ALLWARD doesn’t give dietary advice. For specific needs, talk to a dietitian or doctor.</AppText>
    </Screen>
  );
}
