import React, { createContext, useContext, useMemo, useState } from 'react';
import { useColorScheme as useReactNativeColorScheme } from 'react-native';
import { LightColors, DarkColors, ThemeColors } from './colors';

export type ThemeMode = 'light' | 'dark' | 'system';

interface ThemeContextType {
  isDark: boolean;
  colors: ThemeColors;
  /** The user's choice; 'system' follows the device setting. */
  mode: ThemeMode;
  setMode: (mode: ThemeMode) => void;
  /** Flips between explicit light and dark. */
  toggleTheme: () => void;
  /** Lite Mode: reduce animations (mirrors the web app's setting). */
  liteMode: boolean;
  setLiteMode: (on: boolean) => void;
}

const ThemeContext = createContext<ThemeContextType>({
  isDark: false,
  colors: LightColors,
  mode: 'system',
  setMode: () => {},
  toggleTheme: () => {},
  liteMode: false,
  setLiteMode: () => {},
});

export const useAppTheme = () => useContext(ThemeContext);

export const ThemeProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const systemColorScheme = useReactNativeColorScheme();
  const [mode, setMode] = useState<ThemeMode>('system');
  const [liteMode, setLiteMode] = useState(false);

  const isDark = mode === 'system' ? systemColorScheme === 'dark' : mode === 'dark';

  const value = useMemo<ThemeContextType>(
    () => ({
      isDark,
      colors: isDark ? DarkColors : LightColors,
      mode,
      setMode,
      toggleTheme: () => setMode(isDark ? 'light' : 'dark'),
      liteMode,
      setLiteMode,
    }),
    [isDark, mode, liteMode],
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
};
