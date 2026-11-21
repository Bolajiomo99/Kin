import { createContext, useContext, useMemo, type ReactNode } from 'react';
import { useColorScheme } from 'react-native';
import { palette, type Colors } from './tokens';
import { useSettings } from '@/state/settings';

type Theme = { scheme: 'light' | 'dark'; c: Colors };

const ThemeContext = createContext<Theme>({ scheme: 'dark', c: palette.dark });

export function ThemeProvider({ children }: { children: ReactNode }) {
  const system = useColorScheme();
  const pref = useSettings((s) => s.theme);
  const scheme = pref === 'system' ? (system === 'light' ? 'light' : 'dark') : pref;
  const value = useMemo<Theme>(() => ({ scheme, c: palette[scheme] }), [scheme]);
  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export const useTheme = () => useContext(ThemeContext);
