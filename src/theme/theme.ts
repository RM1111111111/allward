import { BRAND, fonts, radius, spacing, typography } from './tokens';
import { ensureContrast, mix, normalizeHex, readableOn, withAlpha } from './color';

export type ColorScheme = 'dark' | 'light';
export type AppearanceMode = ColorScheme | 'system';

export interface SemanticColors {
  background: string;
  surface: string;
  surfaceRaised: string;
  surfacePressed: string;
  border: string;
  text: string;
  textSecondary: string;
  textTertiary: string;
  accent: string;       // fills: buttons, rings, bars
  accentText: string;   // accent used as text/icon on background (contrast-adjusted)
  onAccent: string;     // text placed on an accent fill
  accentSoft: string;   // tinted backgrounds
  track: string;        // empty part of progress rings/bars
  danger: string;
  warning: string;
  tabBar: string;
  overlay: string;
}

export interface Theme {
  scheme: ColorScheme;
  colors: SemanticColors;
  spacing: typeof spacing;
  radius: typeof radius;
  typography: typeof typography;
  fonts: typeof fonts;
}

const BASE = {
  dark: {
    background: BRAND.background,
    surface: BRAND.surface,
    surfaceRaised: '#1F2421',
    surfacePressed: '#252B28',
    border: BRAND.border,
    text: BRAND.text,
    textSecondary: BRAND.textSecondary,
    textTertiary: '#5F6662',
    danger: '#FF6B6B',
    warning: '#FFB547',
    tabBar: 'rgba(23,27,25,0.92)',
    overlay: 'rgba(0,0,0,0.6)',
  },
  light: {
    background: '#F6F7F6',
    surface: '#FFFFFF',
    surfaceRaised: '#FFFFFF',
    surfacePressed: '#EEF0EF',
    border: '#E3E6E4',
    text: '#0E1110',
    textSecondary: '#5D6561',
    textTertiary: '#9AA19D',
    danger: '#D93636',
    warning: '#B86E00',
    tabBar: 'rgba(255,255,255,0.94)',
    overlay: 'rgba(9,11,10,0.35)',
  },
};

export function buildTheme(scheme: ColorScheme, accentInput: string): Theme {
  const chosen = normalizeHex(accentInput) ?? BRAND.accent;
  const base = BASE[scheme];
  // Text on an accent fill must reach WCAG AA (4.5:1). Mid-tone accents that
  // can't reach it with black or white are nudged just enough to comply.
  const onAccent = readableOn(chosen);
  const accent = ensureContrast(chosen, onAccent, 4.5);
  const colors: SemanticColors = {
    ...base,
    accent,
    accentText: ensureContrast(accent, base.background, 3),
    onAccent,
    accentSoft: withAlpha(accent, scheme === 'dark' ? 0.14 : 0.16),
    track: scheme === 'dark' ? mix(base.surface, '#FFFFFF', 0.08) : mix(base.surface, '#000000', 0.07),
  };
  return { scheme, colors, spacing, radius, typography, fonts };
}

export function resolveScheme(mode: AppearanceMode, system: ColorScheme | null | undefined): ColorScheme {
  if (mode === 'system') return system === 'light' ? 'light' : 'dark';
  return mode;
}
