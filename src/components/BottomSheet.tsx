import React from "react";
import { KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { ThemeColors, useAppTheme, useStyles } from "../theme";

interface BottomSheetProps {
  visible: boolean;
  title?: string;
  onClose: () => void;
  children: React.ReactNode;
}

export function BottomSheet({ visible, title, onClose, children }: BottomSheetProps) {
  const styles = useStyles(stylesFactory);
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      {/* Lift the sheet above the keyboard when it holds a text field. */}
      <KeyboardAvoidingView style={styles.fill} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <Pressable style={styles.backdrop} onPress={onClose} accessibilityLabel="Close" />
        <View style={[styles.sheet, { paddingBottom: Math.max(insets.bottom, 16) }]}>
          <View style={styles.handle} />
          {title ? <Text style={styles.title}>{title}</Text> : null}
          <ScrollView bounces={false} keyboardShouldPersistTaps="handled">{children}</ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

interface Option<T extends string> {
  value: T;
  label: string;
  icon?: keyof typeof Ionicons.glyphMap;
  destructive?: boolean;
}

/** A list of choices in a bottom sheet; the selected one gets a check mark. */
export function OptionSheet<T extends string>({
  visible,
  title,
  options,
  selected,
  onSelect,
  onClose,
}: {
  visible: boolean;
  title?: string;
  options: Option<T>[];
  selected?: T;
  onSelect: (value: T) => void;
  onClose: () => void;
}) {
  const styles = useStyles(stylesFactory);
  const { colors } = useAppTheme();
  return (
    <BottomSheet visible={visible} title={title} onClose={onClose}>
      {options.map((o) => {
        const active = o.value === selected;
        const tint = o.destructive ? colors.error[600] : active ? colors.primary : colors.text;
        return (
          <Pressable
            key={o.value}
            onPress={() => {
              onClose();
              onSelect(o.value);
            }}
            style={({ pressed }) => [styles.option, pressed && styles.optionPressed]}
            accessibilityRole="button"
            accessibilityState={{ selected: active }}
          >
            {o.icon ? <Ionicons name={o.icon} size={20} color={tint} /> : null}
            <Text style={[styles.optionText, { color: tint }, active && styles.optionActive]}>{o.label}</Text>
            {active ? <Ionicons name="checkmark" size={20} color={colors.primary} /> : null}
          </Pressable>
        );
      })}
    </BottomSheet>
  );
}

const stylesFactory = (colors: ThemeColors) =>
  StyleSheet.create({
    fill: { flex: 1 },
    backdrop: { flex: 1, backgroundColor: "rgba(0,0,0,0.35)" },
    sheet: {
      backgroundColor: colors.surface,
      borderTopLeftRadius: 20,
      borderTopRightRadius: 20,
      paddingHorizontal: 16,
      paddingTop: 8,
      maxHeight: "75%",
    },
    handle: { alignSelf: "center", width: 40, height: 5, borderRadius: 3, backgroundColor: colors.border, marginBottom: 12 },
    title: { fontSize: 17, fontWeight: "700", color: colors.text, marginBottom: 8, paddingHorizontal: 4 },
    option: { flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 14, paddingHorizontal: 4, borderRadius: 10 },
    optionPressed: { backgroundColor: colors.border },
    optionText: { flex: 1, fontSize: 16 },
    optionActive: { fontWeight: "600" },
  });
