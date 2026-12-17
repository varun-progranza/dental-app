import React, { forwardRef, useState } from "react";
import {
  TextInput as RNTextInput,
  TextInputProps as RNTextInputProps,
  View,
  Text,
  StyleSheet,
  StyleProp,
  ViewStyle,
} from "react-native";
import { useAppTheme, useStyles, Spacing, ThemeColors } from "../theme";

interface TextInputProps extends Omit<RNTextInputProps, "style" | "onChangeText" | "value"> {
  label?: string;
  value: string;
  onChangeText: (text: string) => void;
  style?: StyleProp<ViewStyle>;
  error?: string;
  /** Element rendered inside the field on the right (e.g. a show/hide toggle). */
  trailing?: React.ReactNode;
}

export const TextInput = forwardRef<RNTextInput, TextInputProps>(function TextInput(
  { label, value, onChangeText, multiline = false, numberOfLines = 1, style, error, trailing, onFocus, onBlur, ...rest },
  ref,
) {
  const { colors } = useAppTheme();
  const styles = useStyles(stylesFactory);
  const [focused, setFocused] = useState(false);

  return (
    <View style={style}>
      {label ? <Text style={styles.label}>{label}</Text> : null}
      <View
        style={[
          styles.field,
          multiline && styles.multiline,
          focused && styles.fieldFocused,
          !!error && styles.fieldError,
        ]}
      >
        <RNTextInput
          ref={ref}
          style={[styles.input, multiline && styles.inputMultiline]}
          placeholderTextColor={colors.muted}
          value={value}
          onChangeText={onChangeText}
          multiline={multiline}
          numberOfLines={numberOfLines}
          accessibilityLabel={rest.accessibilityLabel ?? label}
          onFocus={(e) => {
            setFocused(true);
            onFocus?.(e);
          }}
          onBlur={(e) => {
            setFocused(false);
            onBlur?.(e);
          }}
          {...rest}
        />
        {trailing}
      </View>
      {error ? <Text style={styles.errorText}>{error}</Text> : null}
    </View>
  );
});

const stylesFactory = (colors: ThemeColors, isDark: boolean) =>
  StyleSheet.create({
    label: {
      fontSize: 14,
      fontWeight: "600",
      color: colors.text,
      marginBottom: Spacing.sm,
    },
    field: {
      flexDirection: "row",
      alignItems: "center",
      backgroundColor: isDark ? colors.surface : colors.mint[50],
      borderWidth: 1,
      borderColor: isDark ? colors.border : colors.mint[200],
      borderRadius: 12,
      minHeight: 48,
    },
    fieldFocused: {
      borderColor: colors.primary,
    },
    fieldError: {
      borderColor: colors.error[500],
    },
    multiline: {
      minHeight: 120,
      alignItems: "flex-start",
    },
    input: {
      flex: 1,
      paddingHorizontal: 14,
      paddingVertical: 12,
      fontSize: 16,
      color: colors.text,
    },
    inputMultiline: {
      textAlignVertical: "top",
    },
    errorText: {
      fontSize: 12,
      color: colors.error[600],
      marginTop: Spacing.xs,
    },
  });
