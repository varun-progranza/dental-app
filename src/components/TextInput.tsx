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
import { AppTheme, Spacing, BorderRadius } from "../theme";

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
        placeholderTextColor={AppTheme.colors.textSecondary}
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

const styles = StyleSheet.create({
  label: {
    fontSize: 14,
    fontWeight: "600",
    color: AppTheme.colors.text,
    marginBottom: Spacing.sm,
  },
  input: {
    backgroundColor: AppTheme.colors.surface,
    borderWidth: 1,
    borderColor: AppTheme.colors.border,
    borderRadius: BorderRadius.md,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.md,
    fontSize: 16,
    color: AppTheme.colors.text,
    minHeight: 48,
  },
  multiline: {
    minHeight: 120,
    textAlignVertical: "top",
  },
  inputError: {
    borderColor: AppTheme.colors.error[500],
  },
  errorText: {
    fontSize: 12,
    color: AppTheme.colors.error[500],
    marginTop: Spacing.xs,
  },
});
