/** Calendar components: WeekStrip, MonthGrid, DateField, TimeField. */
import React, { useState } from 'react';
import { Pressable, View } from 'react-native';
import { useTheme } from '@/theme/ThemeProvider';
import { AppText } from './AppText';
import { Icon } from './Icon';
import { Sheet } from './Feedback';
import { Button } from './Button';
import { TextField } from './TextField';
import {
  addDays, dayOfMonth, formatDayLong, formatDayShort, formatMonthYear, formatTime, fromDateKey, parseTime, startOfWeek,
  toDateKey, todayKey, WEEKDAY_LETTER, weekDays, weekday, type DateKey,
} from '@/utilities/dates';

export function WeekStrip({ selected, onSelect, marks }: { selected: DateKey; onSelect: (d: DateKey) => void; marks?: Record<DateKey, number> }) {
  const { colors, radius } = useTheme();
  const today = todayKey();
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
      {weekDays(selected).map((d) => {
        const active = d === selected;
        const isToday = d === today;
        return (
          <Pressable
            key={d}
            onPress={() => onSelect(d)}
            accessibilityRole="button"
            accessibilityState={{ selected: active }}
            accessibilityLabel={formatDayLong(d)}
            style={{ width: 42, paddingVertical: 10, borderRadius: radius.md, alignItems: 'center', gap: 6, backgroundColor: active ? colors.accent : 'transparent' }}
          >
            <AppText variant="caption" style={{ fontSize: 11 }} color={active ? colors.onAccent : colors.textTertiary}>{WEEKDAY_LETTER[weekday(d)]}</AppText>
            <AppText variant="bodyStrong" color={active ? colors.onAccent : isToday ? colors.accentText : colors.text}>{dayOfMonth(d)}</AppText>
            <View style={{ width: 4, height: 4, borderRadius: 2, backgroundColor: marks?.[d] ? (active ? colors.onAccent : colors.textSecondary) : 'transparent' }} />
          </Pressable>
        );
      })}
    </View>
  );
}

export function MonthGrid({ month, selected, onSelect, marks }: { month: DateKey; selected: DateKey | null; onSelect: (d: DateKey) => void; marks?: Record<DateKey, number> }) {
  const { colors } = useTheme();
  const first = toDateKey(new Date(fromDateKey(month).getFullYear(), fromDateKey(month).getMonth(), 1));
  const gridStart = startOfWeek(first);
  const cells = Array.from({ length: 42 }, (_, i) => addDays(gridStart, i));
  const m = fromDateKey(first).getMonth();
  const today = todayKey();
  return (
    <View>
      <View style={{ flexDirection: 'row' }}>
        {[1, 2, 3, 4, 5, 6, 0].map((d) => (
          <AppText key={d} variant="caption" tone="tertiary" align="center" style={{ flex: 1, fontSize: 11 }}>{WEEKDAY_LETTER[d]}</AppText>
        ))}
      </View>
      {Array.from({ length: 6 }, (_, r) => (
        <View key={r} style={{ flexDirection: 'row' }}>
          {cells.slice(r * 7, r * 7 + 7).map((d) => {
            const inMonth = fromDateKey(d).getMonth() === m;
            const active = d === selected;
            return (
              <Pressable key={d} onPress={() => onSelect(d)} accessibilityRole="button" accessibilityLabel={formatDayLong(d)} style={{ flex: 1, alignItems: 'center', paddingVertical: 4 }}>
                <View style={{ width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center', backgroundColor: active ? colors.accent : 'transparent' }}>
                  <AppText variant="body" color={active ? colors.onAccent : d === today ? colors.accentText : inMonth ? colors.text : colors.textTertiary}>{dayOfMonth(d)}</AppText>
                </View>
                <View style={{ width: 4, height: 4, borderRadius: 2, marginTop: 1, backgroundColor: marks?.[d] && inMonth ? colors.textSecondary : 'transparent' }} />
              </Pressable>
            );
          })}
        </View>
      ))}
    </View>
  );
}

export function MonthNav({ month, onChange }: { month: DateKey; onChange: (m: DateKey) => void }) {
  const shift = (n: number) => {
    const d = fromDateKey(month);
    onChange(toDateKey(new Date(d.getFullYear(), d.getMonth() + n, 1)));
  };
  const { colors } = useTheme();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
      <AppText variant="heading">{formatMonthYear(month)}</AppText>
      <View style={{ flexDirection: 'row', gap: 16 }}>
        <Pressable accessibilityRole="button" accessibilityLabel="Previous month" onPress={() => shift(-1)} hitSlop={10}><Icon name="chevronLeft" color={colors.textSecondary} /></Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel="Next month" onPress={() => shift(1)} hitSlop={10}><Icon name="chevronRight" color={colors.textSecondary} /></Pressable>
      </View>
    </View>
  );
}

/** A field that opens a month-grid picker in a sheet. */
export function DateField({ label, value, onChange, allowClear, placeholder = 'Choose a date' }: { label: string; value: DateKey | null; onChange: (d: DateKey | null) => void; allowClear?: boolean; placeholder?: string }) {
  const { colors, radius, spacing } = useTheme();
  const [open, setOpen] = useState(false);
  const [month, setMonth] = useState<DateKey>(value ?? todayKey());
  return (
    <View style={{ gap: spacing.xs + 2 }}>
      <AppText variant="label" tone="secondary">{label}</AppText>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${label}: ${value ? formatDayLong(value) : placeholder}`}
        onPress={() => setOpen(true)}
        style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm, height: 52, paddingHorizontal: spacing.lg, borderRadius: radius.md, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border }}
      >
        <Icon name="calendar" size={18} color={colors.textSecondary} />
        <AppText style={{ flex: 1 }} tone={value ? 'primary' : 'tertiary'}>{value ? formatDayLong(value) : placeholder}</AppText>
      </Pressable>
      <Sheet visible={open} onClose={() => setOpen(false)} title={label}
        footer={allowClear && value ? <Button label="Clear date" variant="ghost" size="md" onPress={() => { onChange(null); setOpen(false); }} /> : undefined}>
        <MonthNav month={month} onChange={setMonth} />
        <MonthGrid month={month} selected={value} onSelect={(d) => { onChange(d); setOpen(false); }} />
      </Sheet>
    </View>
  );
}

/** HH:MM time input. Native wheel pickers can replace this later without changing callers. */
export function TimeField({ label, value, onChange }: { label: string; value: number | null; onChange: (min: number | null) => void }) {
  const [text, setText] = useState(value === null ? '' : formatTime(value));
  const [err, setErr] = useState<string | null>(null);
  return (
    <TextField
      label={label}
      value={text}
      placeholder="HH:MM"
      keyboardType="numbers-and-punctuation"
      maxLength={5}
      error={err}
      onChangeText={(t) => {
        setText(t);
        const p = parseTime(t);
        setErr(t.length >= 4 && p === null ? 'Use 24-hour time, e.g. 16:30' : null);
        onChange(p);
      }}
    />
  );
}

export { formatDayShort };
