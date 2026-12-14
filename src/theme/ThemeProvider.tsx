import React, { createContext, useContext, useMemo } from 'react';
import { useColorScheme } from 'react-native';
import { usePreferences } from '@/state/preferences';
import { buildTheme, resolveScheme, type Theme } from './theme';

const ThemeContext = createContext<Theme>(buildTheme('dark', '#39F58B'));

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const system = useColorScheme();
  const mode = usePreferences((s) => s.appearance.mode);
  const accent = usePreferences((s) => s.appearance.accent);
  const theme = useMemo(() => buildTheme(resolveScheme(mode, system === 'light' ? 'light' : 'dark'), accent), [mode, accent, system]);
  return <ThemeContext.Provider value={theme}>{children}</ThemeContext.Provider>;
}

export function useTheme(): Theme {
  return useContext(ThemeContext);
}
