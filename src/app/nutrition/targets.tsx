import React, { useState } from 'react';
import { FormScreen, Notice, NumberField } from '@/components';
import { useNutrition } from '@/state';

export default function NutritionTargets() {
  const targets = useNutrition((s) => s.targets);
  const setTargets = useNutrition((s) => s.setTargets);
  const [cal, setCal] = useState(targets.calories);
  const [p, setP] = useState(targets.protein);
  const [c, setC] = useState(targets.carbs);
  const [f, setF] = useState(targets.fat);
  const [water, setWater] = useState(targets.waterMl);
  return (
    <FormScreen title="Daily targets" saveLabel="Save targets" fallback="/nutrition"
      onSave={() => { setTargets({ calories: cal, protein: p, carbs: c, fat: f, waterMl: water }); }}>
      <Notice message="Set your own targets, or leave any blank. If you’re unsure what’s right for you, ask a dietitian or doctor — ALLWARD doesn’t calculate medical or dietary requirements." />
      <NumberField label="Calories" value={cal} onChange={setCal} decimals={0} suffix="kcal a day" max={10000} placeholder="No target" />
      <NumberField label="Protein" value={p} onChange={setP} decimals={0} suffix="grams a day" max={1000} placeholder="No target" />
      <NumberField label="Carbs" value={c} onChange={setC} decimals={0} suffix="grams a day" max={2000} placeholder="No target" />
      <NumberField label="Fat" value={f} onChange={setF} decimals={0} suffix="grams a day" max={1000} placeholder="No target" />
      <NumberField label="Water" value={water} onChange={setWater} decimals={0} suffix="ml a day" max={10000} placeholder="No target" />
    </FormScreen>
  );
}
