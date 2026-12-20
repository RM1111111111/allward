/** Selection controls: Toggle, SegmentedControl, Chip, ColorSwatches. */
import React from 'react';
import { Pressable, Switch, View } from 'react-native';
import { useTheme } from '@/theme/ThemeProvider';
import { AppText } from './AppText';
import { Icon, type IconName } from './Icon';
import { readableOn } from '@/theme/color';

export function Toggle({ value, onChange, label }: { value: boolean; onChange: (v: boolean) => void; label: string }) {
  const { colors } = useTheme();
  return (
    <Switch
      accessibilityLabel={label}
      value={value}
      onValueChange={onChange}
      trackColor={{ false: colors.track, true: colors.accent }}
      thumbColor="#FFFFFF"
      {...({ activeThumbColor: '#FFFFFF' } as object)}
    />
  );
}

export interface SegmentOption<T extends string> {
  value: T;
  label: string;
  icon?: IconName;
}

export function SegmentedControl<T extends string>({ options, value, onChange }: { options: SegmentOption<T>[]; value: T; onChange: (v: T) => void }) {
  const { colors, radius } = useTheme();
  return (
    <View accessibilityRole="radiogroup" style={{ flexDirection: 'row', backgroundColor: colors.surface, borderRadius: radius.pill, padding: 4 }}>
      {options.map((o) => {
        const active = o.value === value;
        return (
          <Pressable
            key={o.value}
            accessibilityRole="radio"
            accessibilityState={{ checked: active }}
            aria-checked={active}
            accessibilityLabel={o.label}
            onPress={() => onChange(o.value)}
            style={{
              flex: 1,
              height: 38,
              borderRadius: radius.pill,
              alignItems: 'center',
              justifyContent: 'center',
              flexDirection: 'row',
              gap: 6,
              backgroundColor: active ? colors.surfaceRaised : 'transparent',
              borderWidth: active ? 1 : 0,
              borderColor: colors.border,
            }}
          >
            {o.icon ? <Icon name={o.icon} size={15} color={active ? colors.text : colors.textSecondary} /> : null}
            <AppText variant="caption" tone={active ? 'primary' : 'secondary'} style={{ fontFamily: 'Inter_500Medium' }}>
              {o.label}
            </AppText>
          </Pressable>
        );
      })}
    </View>
  );
}

export function Chip({ label, selected, onPress, icon, color }: { label: string; selected: boolean; onPress: () => void; icon?: IconName; color?: string }) {
  const { colors, radius } = useTheme();
  const c = color ?? colors.accent;
  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityState={{ checked: selected }}
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => ({
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        paddingHorizontal: 14,
        height: 36,
        borderRadius: radius.pill,
        backgroundColor: selected ? c : colors.surface,
        borderWidth: 1,
        borderColor: selected ? c : colors.border,
        opacity: pressed ? 0.85 : 1,
      })}
    >
      {icon ? <Icon name={icon} size={15} color={selected ? readableOn(c) : colors.textSecondary} /> : null}
      <AppText variant="caption" color={selected ? readableOn(c) : colors.text} style={{ fontFamily: 'Inter_500Medium' }}>
        {label}
      </AppText>
    </Pressable>
  );
}

export function ChipRow({ children }: { children: React.ReactNode }) {
  return <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>{children}</View>;
}

export function ColorSwatches({ colors: list, value, onChange, size = 34 }: { colors: string[]; value: string; onChange: (c: string) => void; size?: number }) {
  const { colors } = useTheme();
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
      {list.map((c) => {
        const active = c.toUpperCase() === value.toUpperCase();
        return (
          <Pressable
            key={c}
            accessibilityRole="radio"
            accessibilityState={{ checked: active }}
            accessibilityLabel={`Colour ${c}`}
            onPress={() => onChange(c)}
            style={{
              width: size + 8,
              height: size + 8,
              borderRadius: (size + 8) / 2,
              borderWidth: 2,
              borderColor: active ? colors.text : 'transparent',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: c, alignItems: 'center', justifyContent: 'center' }}>
              {active ? <Icon name="check" size={16} color={readableOn(c)} strokeWidth={2.4} /> : null}
            </View>
          </Pressable>
        );
      })}
    </View>
  );
}

/** Weekday picker: Mon-first letters, values 0=Sun…6=Sat. */
export function WeekdayPicker({ value, onChange }: { value: number[]; onChange: (d: number[]) => void }) {
  const { colors } = useTheme();
  const order = [1, 2, 3, 4, 5, 6, 0];
  const letters = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];
  const names = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
      {order.map((d) => {
        const on = value.includes(d);
        return (
          <Pressable
            key={d}
            accessibilityRole="checkbox"
            accessibilityState={{ checked: on }}
            accessibilityLabel={names[d]}
            onPress={() => onChange(on ? value.filter((x) => x !== d) : [...value, d].sort())}
            style={{ width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? colors.accent : colors.surface }}
          >
            <AppText variant="bodyStrong" color={on ? colors.onAccent : colors.textSecondary}>{letters[d]}</AppText>
          </Pressable>
        );
      })}
    </View>
  );
}
