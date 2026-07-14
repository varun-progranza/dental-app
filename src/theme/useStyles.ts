import { useMemo } from 'react';
import { StyleSheet } from 'react-native';
import { useAppTheme } from './ThemeContext';
import { ThemeColors } from './colors';

export function useStyles<T extends StyleSheet.NamedStyles<T> | StyleSheet.NamedStyles<any>>(
  styleFactory: (colors: ThemeColors, isDark: boolean) => T | StyleSheet.NamedStyles<T>
): T {
  const { colors, isDark } = useAppTheme();
  return useMemo(() => styleFactory(colors, isDark), [colors, isDark, styleFactory]) as T;
}
