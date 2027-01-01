import React, { useState } from 'react';
import { View } from 'react-native';
import { router } from 'expo-router';
import { AppText, BarChart, Button, Card, ComingLater, DayNav, IconButton, ListGroup, ListRow, ProgressBar, ProgressRing, ProgressRow, Screen, ScreenHeader, SectionHeader } from '@/components';
import { useNutrition } from '@/state';
import { useNow } from '@/hooks/useToday';
import { useTheme } from '@/theme/ThemeProvider';
import { dayTotals } from '@/features/nutrition/logic';
import { PLATFORM_NAME } from '@/features/health/logic';
import { useNutritionDays } from '@/hooks/useNutritionDays';
import { MEAL_TYPES, WATER_COLOR } from '@/features/nutrition/types';
import { addDays, WEEKDAY_LETTER, weekday } from '@/utilities/dates';
import { formatNumber } from '@/utilities/format';
import { FEATURE_MAP } from '@/features/registry/features';

export default function NutritionOverview() {
  const { colors, spacing } = useTheme();
  const { today } = useNow();
  const [date, setDate] = useState(today);
  const { logs, targets } = useNutrition();
  const { addWater, copyDay } = useNutrition.getState();
  const days = useNutritionDays();
  const t = days.day(date);
  const ml = t.waterMl;
  const foodFromHealth = t.foodFrom !== null && t.foodFrom !== 'allward' ? PLATFORM_NAME[t.foodFrom] : null;
  const waterFromHealth = t.waterFrom !== null && t.waterFrom !== 'allward' ? PLATFORM_NAME[t.waterFrom] : null;
  const color = FEATURE_MAP.nutrition.color;
  const series = days.series(today, 7);
  const hasHealthDays = series.some((d) => d.fromHealth);
  const max = Math.max(targets.calories ?? 0, 1, ...series.map((d) => d.calories));
  const avg = days.average(addDays(today, -6), today);
  const yesterday = addDays(date, -1);
  const canCopy = t.items === 0 && logs.some((l) => l.date === yesterday);
  const macro = (label: string, v: number, target: number | null) => (
    <ProgressRow key={label} label={label} detail={target ? `${formatNumber(v, 0)} / ${target} g` : `${formatNumber(v, 0)} g`} ratio={target ? v / target : 0} color={color} overColor={colors.warning} />
  );

  return (
    <Screen header={<ScreenHeader largeTitle="Nutrition" right={<IconButton icon="settings" label="Nutrition targets" onPress={() => router.push('/nutrition/targets')} />} />}>
      <DayNav date={date} onChange={setDate} today={today} />
      <Card style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.lg }}>
        <ProgressRing value={targets.calories ? t.calories / targets.calories : 0} color={t.calories > (targets.calories ?? Infinity) ? colors.warning : color} label="Calories" size={96}>
          <AppText variant="heading">{formatNumber(t.calories, 0)}</AppText>
          <AppText variant="caption" tone="secondary">kcal</AppText>
        </ProgressRing>
        <View style={{ flex: 1, gap: spacing.sm }}>
          {targets.calories ? (
            <AppText variant="caption" tone="secondary">{t.calories <= targets.calories ? `${formatNumber(targets.calories - t.calories, 0)} kcal left of ${targets.calories}` : `${formatNumber(t.calories - targets.calories, 0)} kcal over ${targets.calories}`}</AppText>
          ) : <AppText variant="caption" tone="secondary" onPress={() => router.push('/nutrition/targets')}>No calorie target set. <AppText variant="caption" tone="accent">Set targets</AppText></AppText>}
          {macro('Protein', t.protein, targets.protein)}
          {macro('Carbs', t.carbs, targets.carbs)}
          {macro('Fat', t.fat, targets.fat)}
        </View>
      </Card>
      {foodFromHealth ? (
        <AppText variant="caption" tone="secondary">From {foodFromHealth}: food logged in other apps. Anything you log here replaces it for this day.</AppText>
      ) : null}

      <Card style={{ gap: spacing.sm }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
          <AppText variant="bodyStrong" style={{ flex: 1 }}>Water</AppText>
          <AppText variant="caption" tone="secondary">{formatNumber(ml / 1000, 2)} L{targets.waterMl ? ` of ${formatNumber(targets.waterMl / 1000, 1)} L` : ''}</AppText>
        </View>
        {targets.waterMl ? <ProgressBar value={Math.min(1, ml / targets.waterMl)} color={WATER_COLOR} label="Water progress" /> : null}
        {waterFromHealth ? <AppText variant="caption" tone="secondary">From {waterFromHealth}. Adding water here replaces it for this day.</AppText> : null}
        <View style={{ flexDirection: 'row', gap: spacing.sm }}>
          <IconButton icon="minus" label="Remove 250 ml of water" variant="filled" size={40} disabled={ml <= 0 || !!waterFromHealth} onPress={() => addWater(date, -250)} />
          <Button label="+250 ml" size="sm" variant="secondary" full={false} onPress={() => addWater(date, 250)} />
          <Button label="+500 ml" size="sm" variant="secondary" full={false} onPress={() => addWater(date, 500)} />
        </View>
      </Card>

      <Button label="Estimate from a photo" icon="camera" variant="secondary" size="md" onPress={() => router.push(`/nutrition/photo?date=${date}`)} />
      {canCopy ? <Button label="Copy the previous day’s food" icon="copy" variant="ghost" size="sm" onPress={() => copyDay(yesterday, date)} /> : null}

      {MEAL_TYPES.map((m) => {
        const items = logs.filter((l) => l.date === date && l.meal === m.value);
        const mt = dayTotals(logs, date, m.value);
        return (
          <View key={m.value} style={{ gap: spacing.sm }}>
            <SectionHeader title={`${m.label}${mt.items ? ` · ${formatNumber(mt.calories, 0)} kcal` : ''}`} actionLabel="Add" onAction={() => router.push(`/nutrition/food?meal=${m.value}&date=${date}`)} />
            {items.length ? (
              <ListGroup>
                {items.map((l) => (
                  <ListRow key={l.id} title={l.name} subtitle={`${l.servings !== 1 ? `${formatNumber(l.servings, 2)} × · ` : ''}P ${formatNumber(l.protein ?? 0, 0)} · C ${formatNumber(l.carbs ?? 0, 0)} · F ${formatNumber(l.fat ?? 0, 0)}`} value={`${formatNumber(l.calories, 0)} kcal`} onPress={() => router.push(`/nutrition/food?id=${l.id}`)} />
                ))}
              </ListGroup>
            ) : null}
          </View>
        );
      })}

      {logs.length || hasHealthDays ? (
        <Card style={{ gap: spacing.md }}>
          <AppText variant="label" tone="secondary">Calories — last 7 days{avg !== null ? ` · avg ${formatNumber(avg, 0)}` : ''}</AppText>
          {hasHealthDays && days.platform ? <AppText variant="caption" tone="tertiary">Includes days filled in from {PLATFORM_NAME[days.platform]}.</AppText> : null}
          <BarChart color={color} data={series.map((d) => ({ label: WEEKDAY_LETTER[weekday(d.date)], value: d.calories / max, highlight: d.date === today }))} />
        </Card>
      ) : null}
      <Button label="My saved foods" icon="star" variant="ghost" size="sm" onPress={() => router.push('/nutrition/foods')} />
      <AppText variant="caption" tone="tertiary">Numbers are what you enter, or what other apps wrote to your phone’s health app. ALLWARD doesn’t give dietary advice — for specific needs, talk to a dietitian or doctor.</AppText>
      <ComingLater items={['Barcode scanning', 'Searchable food database', 'Saving your food log to Apple Health / Health Connect']} />
    </Screen>
  );
}
