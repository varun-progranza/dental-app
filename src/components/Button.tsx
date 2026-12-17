import React from 'react';
import {
  Pressable,
  Text,
  View,
  ViewStyle,
  TextStyle,
  ActivityIndicator,
  StyleProp,
} from 'react-native';
import { useAppTheme, Spacing } from '../theme';

interface ButtonProps {
  title: string;
  onPress: () => void;
  variant?: 'primary' | 'secondary' | 'outline';
  disabled?: boolean;
  loading?: boolean;
  /** Optional element shown before the title (e.g. an icon). */
  icon?: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  textStyle?: StyleProp<TextStyle>;
  accessibilityLabel?: string;
}

export function Button({
  title,
  onPress,
  variant = 'primary',
  disabled = false,
  loading = false,
  icon,
  style,
  textStyle,
  accessibilityLabel,
}: ButtonProps) {
  const { colors } = useAppTheme();
  const inactive = disabled || loading;

  const container: ViewStyle = {
    minHeight: 48,
    borderRadius: 12,
    paddingHorizontal: Spacing.lg,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    gap: Spacing.sm,
  };
  const label: TextStyle = { fontSize: 15, fontWeight: '600' };

  if (variant === 'primary') {
    container.backgroundColor = colors.primary;
    label.color = colors.white;
  } else if (variant === 'secondary') {
    container.backgroundColor = colors.surface;
    container.borderWidth = 1;
    container.borderColor = colors.border;
    label.color = colors.text;
  } else {
    container.backgroundColor = 'transparent';
    container.borderWidth = 1;
    container.borderColor = colors.primary;
    label.color = colors.primary;
  }

  return (
    <Pressable
      onPress={onPress}
      disabled={inactive}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? title}
      accessibilityState={{ disabled: inactive, busy: loading }}
      style={({ pressed }) => [
        container,
        { opacity: disabled ? 0.5 : pressed ? 0.85 : 1 },
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator color={label.color as string} />
      ) : (
        <>
          {icon ? <View>{icon}</View> : null}
          <Text style={[label, textStyle]}>{title}</Text>
        </>
      )}
    </Pressable>
  );
}
