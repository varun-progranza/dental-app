import { Theme as NavigationTheme } from '@react-navigation/native';

export const CommonColors = {
  // Nurvivo brand teal (matches dental.nurvivo.ai and the HTML mockups)
  primary: '#0E7C6B',
  primaryHover: '#13917D',
  white: '#FFFFFF',
  transparent: 'transparent',
  
  // Additional color scales for components
  primaryScale: {
    50: '#F0FDFA',
    100: '#CCFBF1',
    200: '#99F6E4',
    300: '#5EEAD4',
    400: '#2DD4BF',
    500: '#14B8A6',
    600: '#0D9488',
    700: '#0F766E',
    800: '#115E59',
    900: '#134E4A',
  },
  // Mint surfaces used for inputs, segmented controls and note panels
  mint: {
    50: '#F3FAF7',
    100: '#E3F3EC',
    200: '#CFE8DE',
  },
  success: {
    50: '#ECFDF5',
    100: '#D1FAE5',
    500: '#10B981',
    600: '#059669',
  },
  warning: {
    50: '#FFFBEB',
    100: '#FEF3C7',
    500: '#F59E0B',
    600: '#D97706',
  },
  error: {
    50: '#FEF2F2',
    100: '#FEE2E2',
    500: '#EF4444',
    600: '#DC2626',
  },
};

export const DarkColors = {
  ...CommonColors,
  background: '#0B0F14',
  surface: '#161D27',
  text: '#FFFFFF',
  textSecondary: '#CBD5E1',
  muted: '#94A3B8',
  border: '#273244',
  card: '#161D27',
  primaryLight: CommonColors.primaryScale[900],
  notification: CommonColors.error[500],
};

export const LightColors = {
  ...CommonColors,
  background: '#F6FAF8',
  surface: '#FFFFFF',
  text: '#10201B',
  textSecondary: '#4A5C56',
  muted: '#8A9A94',
  border: '#E5ECE9',
  card: '#FFFFFF',
  primaryLight: CommonColors.primaryScale[100],
  notification: CommonColors.error[500],
};

export type ThemeColors = typeof DarkColors;

export const getAppTheme = (isDark: boolean): NavigationTheme & { colors: ThemeColors } => {
  const colors = isDark ? DarkColors : LightColors;
  return {
    dark: isDark,
    colors: {
      ...colors,
      background: colors.background,
      card: colors.card,
      text: colors.text,
      border: colors.border,
      primary: colors.primary,
      notification: colors.notification,
    },
  };
};

export const Colors = DarkColors;
export const AppTheme = getAppTheme(true);
