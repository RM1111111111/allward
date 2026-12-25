import React from 'react';
import { View } from 'react-native';
import { router } from 'expo-router';
import { AppText, Card, ListGroup, ListRow } from '@/components';
import { useHealth } from '@/state';
import { useTheme } from '@/theme/ThemeProvider';
import { HEALTH_PLATFORM } from '@/services/health';
import { addDays, formatDayShort, formatDuration, formatTime, type DateKey } from '@/utilities/dates';
import { formatNumber } from '@/utilities/format';
import { compareToBaseline, PLATFORM_NAME, stepsAverage, syncedLabel, trendNote, WORKOUT_LABEL } from './logic';

/**
 * Resting heart rate, HRV, steps and recent workouts from Apple Health /
 * Health Connect, for the Recovery screen. Offers to connect when the phone
 * supports it; shows nothing on the web preview.
 */
export function PhoneHealthCard({ today, color }: { today: DateKey; color: string }) {
  const { spacing } = useTheme();
  const { platform, dataFrom, days, workouts, hrvMetric, lastSyncAt } = useHealth();
  const from = platform ?? dataFrom;

  if (!from) {
    if (!HEALTH_PLATFORM) return null;
    return (
      <ListGroup>
        <ListRow icon="heart" iconColor={color} title={`Connect ${PLATFORM_NAME[HEALTH_PLATFORM]}`} subtitle="Add resting heart rate, HRV, steps, workouts and food from your phone or watch" onPress={() => router.push('/settings/health')} />
      </ListGroup>
    );
  }

  const rhr = compareToBaseline(days, 'restingHr', today);
  const hrv = compareToBaseline(days, 'hrv', today);
  const steps = stepsAverage(days, addDays(today, -6), today);
  const latestRhr = [...days].reverse().find((d) => d.restingHr !== null && d.date <= today);
  const latestHrv = [...days].reverse().find((d) => d.hrv !== null && d.date <= today);
  const recent = workouts.filter((w) => w.date >= addDays(today, -6) && w.date <= today).reverse();
  const notes = [trendNote('restingHr', rhr), trendNote('hrv', hrv)].filter(Boolean) as string[];
  const hasAnything = latestRhr || latestHrv || steps !== null || recent.length;

  return (
    <View style={{ gap: spacing.sm }}>
      <Card style={{ gap: spacing.md }} onPress={() => router.push('/settings/health')} accessibilityLabel={`From ${PLATFORM_NAME[from]}. Open settings`}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: spacing.sm }}>
          <AppText variant="label" tone="secondary">From {PLATFORM_NAME[from]}</AppText>
          <AppText variant="caption" tone="tertiary">{platform ? syncedLabel(lastSyncAt, new Date()) : 'Not syncing'}</AppText>
        </View>
        {hasAnything ? (
          <>
            <View style={{ flexDirection: 'row', gap: spacing.md }}>
              <Metric label="Resting HR" value={latestRhr ? String(rhr?.value ?? latestRhr.restingHr) : '–'} unit={latestRhr ? 'bpm' : undefined} sub={rhr ? `normal ${rhr.baseline}` : undefined} />
              <Metric label={hrvMetric === 'rmssd' ? 'HRV · RMSSD' : 'HRV · SDNN'} value={latestHrv ? String(hrv?.value ?? latestHrv.hrv) : '–'} unit={latestHrv ? 'ms' : undefined} sub={hrv ? `normal ${hrv.baseline}` : undefined} />
              <Metric label="Steps" value={steps === null ? '–' : formatNumber(steps, 0)} sub={steps === null ? undefined : '7-day average'} />
            </View>
            {notes.map((n) => <AppText key={n} variant="caption" tone="secondary">{n}</AppText>)}
            {!rhr && !hrv && (latestRhr || latestHrv) ? <AppText variant="caption" tone="tertiary">ALLWARD compares with your normal once it has a week of readings.</AppText> : null}
          </>
        ) : (
          <AppText variant="caption" tone="secondary">
            {from === 'apple_health'
              ? 'No data yet. If you didn’t allow ALLWARD to read Health data, change it in Settings → Health → Data Access & Devices → ALLWARD.'
              : 'No data yet. Check ALLWARD’s permissions in Health Connect.'}
          </AppText>
        )}
      </Card>
      {recent.length ? (
        <ListGroup>
          {recent.slice(0, 5).map((w) => (
            <ListRow key={w.id} icon="activity" iconColor={color} title={WORKOUT_LABEL[w.kind]} subtitle={`${formatDayShort(w.date)} · ${formatTime(w.startMin)} · ${formatDuration(w.durationMin)}${w.energyKcal ? ` · ${w.energyKcal} kcal` : ''}`} />
          ))}
        </ListGroup>
      ) : null}
    </View>
  );
}

function Metric({ label, value, unit, sub }: { label: string; value: string; unit?: string; sub?: string }) {
  const { typography } = useTheme();
  return (
    <View style={{ flex: 1, gap: 2 }} accessible accessibilityLabel={`${label}: ${value}${unit ? ' ' + unit : ''}${sub ? ', ' + sub : ''}`}>
      <AppText variant="caption" tone="secondary" numberOfLines={1}>{label}</AppText>
      <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 3 }}>
        <AppText style={{ ...typography.stat, fontSize: 24, lineHeight: 28 }} numberOfLines={1} adjustsFontSizeToFit>{value}</AppText>
        {unit ? <AppText variant="caption" tone="secondary" style={{ marginBottom: 3 }}>{unit}</AppText> : null}
      </View>
      {sub ? <AppText variant="caption" tone="tertiary" numberOfLines={2}>{sub}</AppText> : null}
    </View>
  );
}
