import React from 'react';
import { Pressable, View } from 'react-native';
import { router } from 'expo-router';
import { AppText, Badge, Chip, ChipRow, Icon } from '@/components';
import { useTheme } from '@/theme/ThemeProvider';
import { formatDayShort, formatDuration, type DateKey } from '@/utilities/dates';
import { formatPercent } from '@/utilities/format';
import { countdownLabel, daysUntil, gradeRatio } from './logic';
import { ASSESSMENT_KINDS, type Assessment, type StudySession, type Subject } from './types';

export function SubjectPicker({ subjects, value, onChange }: { subjects: Subject[]; value: string | null; onChange: (id: string | null) => void }) {
  return (
    <ChipRow>
      <Chip label="No subject" selected={value === null} onPress={() => onChange(null)} />
      {subjects.filter((s) => !s.archived || s.id === value).map((s) => (
        <Chip key={s.id} label={s.name} color={s.color} selected={value === s.id} onPress={() => onChange(s.id)} />
      ))}
    </ChipRow>
  );
}

export function Dot({ color, size = 10 }: { color: string; size?: number }) {
  return <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: color }} />;
}

export function AssessmentRow({ a, subject, today }: { a: Assessment; subject?: Subject; today: DateKey }) {
  const { colors, spacing, radius } = useTheme();
  const r = gradeRatio(a);
  const n = daysUntil(a.due, today);
  const urgent = !a.done && n <= 3;
  return (
    <Pressable onPress={() => router.push(`/study/assessment?id=${a.id}`)} accessibilityRole="button" accessibilityLabel={`${a.title}, ${a.done ? 'done' : countdownLabel(a.due, today)}`}
      style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: spacing.md, padding: spacing.md, borderRadius: radius.md, backgroundColor: pressed ? colors.surfacePressed : colors.surface })}>
      <Dot color={subject?.color ?? colors.textTertiary} />
      <View style={{ flex: 1, gap: 2 }}>
        <AppText variant="bodyStrong" numberOfLines={1} style={a.done ? { textDecorationLine: 'line-through', color: colors.textSecondary } : undefined}>{a.title}</AppText>
        <AppText variant="caption" tone="secondary" numberOfLines={1}>
          {ASSESSMENT_KINDS.find((k) => k.value === a.kind)?.label}{subject ? ` · ${subject.name}` : ''} · {formatDayShort(a.due)}
        </AppText>
      </View>
      {r !== null ? <Badge label={formatPercent(r)} /> : a.done ? <Icon name="check" size={18} color={colors.accentText} /> : <AppText variant="caption" tone={urgent ? 'danger' : 'secondary'}>{countdownLabel(a.due, today)}</AppText>}
    </Pressable>
  );
}

export function SessionRow({ s, subject }: { s: StudySession; subject?: Subject }) {
  const { colors, spacing } = useTheme();
  return (
    <Pressable onPress={() => router.push(`/study/session?id=${s.id}`)} accessibilityRole="button" accessibilityLabel={`${subject?.name ?? 'Study'}, ${formatDuration(s.minutes)}, ${formatDayShort(s.date)}`}
      style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingVertical: spacing.sm, opacity: pressed ? 0.7 : 1 })}>
      <Dot color={subject?.color ?? colors.textTertiary} size={8} />
      <View style={{ flex: 1 }}>
        <AppText numberOfLines={1}>{subject?.name ?? 'No subject'}{s.note ? <AppText tone="secondary"> · {s.note}</AppText> : null}</AppText>
      </View>
      <AppText variant="caption" tone="secondary">{formatDayShort(s.date)}</AppText>
      <AppText variant="bodyStrong" style={{ minWidth: 56, textAlign: 'right' }}>{formatDuration(s.minutes)}</AppText>
    </Pressable>
  );
}
