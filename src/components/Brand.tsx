import React from 'react';
import { View } from 'react-native';
import Svg, { Defs, RadialGradient, Rect, Stop } from 'react-native-svg';
import { useTheme } from '@/theme/ThemeProvider';
import { AppText } from './AppText';

/** Restrained accent glow used behind hero content. */
export function AccentGlow({ height = 420, opacity = 0.22 }: { height?: number; opacity?: number }) {
  const { colors } = useTheme();
  return (
    <View pointerEvents="none" style={{ position: 'absolute', top: 0, left: 0, right: 0, height }}>
      <Svg width="100%" height="100%">
        <Defs>
          <RadialGradient id="glow" cx="50%" cy="0%" rx="75%" ry="70%">
            <Stop offset="0" stopColor={colors.accent} stopOpacity={opacity} />
            <Stop offset="1" stopColor={colors.accent} stopOpacity={0} />
          </RadialGradient>
        </Defs>
        <Rect x="0" y="0" width="100%" height="100%" fill="url(#glow)" />
      </Svg>
    </View>
  );
}

export function Wordmark({ size = 34 }: { size?: number }) {
  const { colors, fonts } = useTheme();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }} accessibilityRole="header" accessibilityLabel="ALLWARD">
      <View style={{ width: size * 0.55, height: size * 0.55, borderRadius: size, borderWidth: 2.5, borderColor: colors.accent, borderRightColor: 'transparent', transform: [{ rotate: '45deg' }] }} />
      <AppText style={{ fontFamily: fonts.bold, fontSize: size, letterSpacing: size * 0.14, lineHeight: size * 1.15 }}>ALLWARD</AppText>
    </View>
  );
}
