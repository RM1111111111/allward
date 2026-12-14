/**
 * Design tokens. Screens must use these (via useTheme) rather than literal
 * values, so the whole app responds to theme and accent changes.
 */
export const spacing = { xxs: 2, xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32, xxxl: 48 } as const;

export const radius = { sm: 10, md: 16, lg: 22, xl: 28, pill: 999 } as const;

export const fonts = {
  light: 'Inter_300Light',
  regular: 'Inter_400Regular',
  medium: 'Inter_500Medium',
  semibold: 'Inter_600SemiBold',
  bold: 'Inter_700Bold',
} as const;

/** Type scale. `stat` is for large numbers (light weight, tight tracking). */
export const typography = {
  stat: { fontFamily: fonts.light, fontSize: 44, lineHeight: 48, letterSpacing: -1.5 },
  display: { fontFamily: fonts.semibold, fontSize: 32, lineHeight: 38, letterSpacing: -0.8 },
  title: { fontFamily: fonts.semibold, fontSize: 24, lineHeight: 30, letterSpacing: -0.5 },
  heading: { fontFamily: fonts.semibold, fontSize: 18, lineHeight: 24, letterSpacing: -0.2 },
  body: { fontFamily: fonts.regular, fontSize: 15, lineHeight: 21, letterSpacing: 0 },
  bodyStrong: { fontFamily: fonts.medium, fontSize: 15, lineHeight: 21, letterSpacing: 0 },
  caption: { fontFamily: fonts.regular, fontSize: 13, lineHeight: 18, letterSpacing: 0 },
  label: { fontFamily: fonts.medium, fontSize: 11, lineHeight: 14, letterSpacing: 1.1, textTransform: 'uppercase' as const },
} as const;

export type TypographyVariant = keyof typeof typography;

/** Default ALLWARD palette from the brand brief. */
export const BRAND = {
  background: '#090B0A',
  surface: '#171B19',
  accent: '#39F58B',
  text: '#F5F5F5',
  textSecondary: '#8E9591',
  border: '#292E2B',
} as const;

export const ACCENT_PRESETS: { name: string; hex: string }[] = [
  { name: 'Emerald', hex: '#39F58B' },
  { name: 'Azure', hex: '#4DA3FF' },
  { name: 'Violet', hex: '#A78BFA' },
  { name: 'Amber', hex: '#FFB547' },
  { name: 'Coral', hex: '#FF6B6B' },
  { name: 'Rose', hex: '#F472B6' },
  { name: 'Cyan', hex: '#22D3EE' },
  { name: 'Silver', hex: '#D4D8D6' },
];

/** Colours offered for individual trackers (habits, goals, events). */
export const TRACKER_COLORS = ['#39F58B', '#4DA3FF', '#A78BFA', '#FFB547', '#FF6B6B', '#F472B6', '#22D3EE', '#FACC15', '#2DD4BF', '#94A3B8'];
