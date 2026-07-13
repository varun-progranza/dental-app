import React from 'react';
import { View, StyleSheet, ViewStyle } from 'react-native';
import { AppTheme, Spacing, BorderRadius, Shadows } from '../theme';

interface CardProps {
  children: React.ReactNode;
  style?: ViewStyle;
  variant?: 'default' | 'elevated' | 'outlined';
}

export function Card({ children, style, variant = 'default' }: CardProps) {
  const getCardStyle = (): ViewStyle => {
    const baseStyle: ViewStyle = {
      backgroundColor: AppTheme.colors.card,
      borderRadius: BorderRadius.lg,
      padding: Spacing.lg,
    };

    if (variant === 'elevated') {
      return {
        ...baseStyle,
        ...Shadows.md,
      };
    } else if (variant === 'outlined') {
      return {
        ...baseStyle,
        borderWidth: 1,
        borderColor: AppTheme.colors.border,
      };
    }

    return baseStyle;
  };

  return <View style={[getCardStyle(), style]}>{children}</View>;
}
