export const Colors = {
  background: '#0B0F14',
  surface: '#161D27',
  primary: '#14B8A6',
  primaryHover: '#0D9488',
  text: '#FFFFFF',
  textSecondary: '#CBD5E1',
  muted: '#94A3B8',
  border: '#273244',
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

export const AppTheme = {
  dark: true,
  colors: {
    ...Colors,
    background: Colors.background,
    card: Colors.surface,
    text: Colors.text,
    textSecondary: Colors.textSecondary,
    border: Colors.border,
    primary: Colors.primary,
    primaryLight: Colors.primaryScale[900],
    primaryHover: Colors.primaryHover,
    muted: Colors.muted,
    notification: Colors.error[500],
  },
};
