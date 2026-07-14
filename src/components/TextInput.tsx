import React from "react";
import {
  TextInput as RNTextInput,
  View,
  Text,
  StyleSheet,
  ViewStyle,
  TextStyle,
  KeyboardTypeOptions,
} from "react-native";
import { useAppTheme, useStyles, Spacing, BorderRadius, ThemeColors } from "../theme";

interface TextInputProps {
  label?: string;
  placeholder?: string;
  value: string;
  onChangeText: (text: string) => void;
  multiline?: boolean;
  numberOfLines?: number;
  style?: ViewStyle;
  error?: string;
  keyboardType?: KeyboardTypeOptions;
}

export function TextInput({
  label,
  placeholder,
  value,
  onChangeText,
  multiline = false,
  numberOfLines = 1,
  style,
  error,
  keyboardType,
}: TextInputProps) {
  const { colors } = useAppTheme();
  const styles = useStyles(stylesFactory);

  return (
    <View style={style}>
      {label && <Text style={styles.label}>{label}</Text>}
      <RNTextInput
        style={[
          styles.input,
          multiline && styles.multiline,
          error && styles.inputError,
        ]}
        placeholder={placeholder}
        placeholderTextColor={colors.textSecondary}
        value={value}
        onChangeText={onChangeText}
        multiline={multiline}
        numberOfLines={numberOfLines}
        keyboardType={keyboardType}
      />
      {error && <Text style={styles.errorText}>{error}</Text>}
    </View>
  );
}

const stylesFactory = (colors: ThemeColors) => StyleSheet.create({
  label: {
    fontSize: 14,
    fontWeight: "600",
    color: colors.text,
    marginBottom: Spacing.sm,
  },
  input: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: BorderRadius.md,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.md,
    fontSize: 16,
    color: colors.text,
    minHeight: 48,
  },
  multiline: {
    minHeight: 120,
    textAlignVertical: "top",
  },
  inputError: {
    borderColor: colors.error[500],
  },
  errorText: {
    fontSize: 12,
    color: colors.error[500],
    marginTop: Spacing.xs,
  },
});
