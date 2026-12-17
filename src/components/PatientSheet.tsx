/** Patient picker with inline "Add new patient…" (web: components/PatientSelector.tsx). */
import React, { useEffect, useState } from "react";
import { ActivityIndicator, Alert, Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { BottomSheet } from "./BottomSheet";
import { ThemeColors, useAppTheme, useStyles } from "../theme";
import type { Patient } from "../services/dashboard";
import { notesService } from "../services/notes";

interface Props {
  visible: boolean;
  patients: Patient[] | null;
  selectedId: string | null;
  loading: boolean;
  onSelect: (id: string | null) => void;
  /** Called with the new patient after it is saved; the parent adds it to its list. */
  onAdded: (p: Patient) => void;
  onRefresh: () => void;
  onClose: () => void;
}

export function PatientSheet({ visible, patients, selectedId, loading, onSelect, onAdded, onRefresh, onClose }: Props) {
  const styles = useStyles(stylesFactory);
  const { colors } = useAppTheme();
  const [adding, setAdding] = useState(false);
  const [name, setName] = useState("");
  const [saving, setSaving] = useState(false);

  // Fresh list every time the sheet opens, so patients added on the web show up.
  useEffect(() => {
    if (visible) onRefresh();
    else {
      setAdding(false);
      setName("");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible]);

  const pick = (id: string | null) => {
    onSelect(id);
    onClose();
  };

  const add = async () => {
    const n = name.trim();
    if (!n || saving) return;
    const dup = patients?.find((p) => p.name.trim().toLowerCase() === n.toLowerCase());
    if (dup) {
      Alert.alert("Patient already exists", `${dup.name} is already in your list.`, [
        { text: "Cancel", style: "cancel" },
        { text: "Select", onPress: () => pick(dup.id) },
        { text: "Add anyway", onPress: () => save(n) },
      ]);
      return;
    }
    await save(n);
  };
  const save = async (n: string) => {
    setSaving(true);
    try {
      const p = await notesService.quickAddPatient(n);
      onAdded(p);
      pick(p.id);
    } catch (e: any) {
      Alert.alert("Couldn't add patient", e?.message ?? "Please try again.");
    } finally {
      setSaving(false);
    }
  };

  const Row = ({ id, label }: { id: string | null; label: string }) => {
    const on = id === selectedId;
    return (
      <Pressable
        onPress={() => pick(id)}
        style={({ pressed }) => [styles.row, pressed && styles.pressed]}
        accessibilityRole="button"
        accessibilityState={{ selected: on }}
      >
        {id ? (
          <View style={styles.avatar}>
            <Text style={styles.avatarText}>{label.charAt(0).toUpperCase()}</Text>
          </View>
        ) : null}
        <Text style={[styles.rowText, on && styles.rowTextOn]} numberOfLines={1}>
          {label}
        </Text>
        {on ? <Ionicons name="checkmark" size={20} color={colors.primary} /> : null}
      </Pressable>
    );
  };

  return (
    <BottomSheet visible={visible} title="Patient" onClose={onClose}>
      <Row id={null} label="No patient selected" />
      {(patients ?? []).map((p) => (
        <Row key={p.id} id={p.id} label={p.name} />
      ))}
      {loading && !patients?.length ? (
        <View style={styles.loading}>
          <ActivityIndicator size="small" color={colors.textSecondary} />
        </View>
      ) : null}

      <View style={styles.divider} />
      {adding ? (
        <View style={styles.addRow}>
          <TextInput
            value={name}
            onChangeText={setName}
            placeholder="Patient full name"
            placeholderTextColor={colors.muted}
            autoFocus
            autoCapitalize="words"
            autoComplete="off"
            textContentType="none"
            returnKeyType="done"
            onSubmitEditing={add}
            style={styles.input}
            accessibilityLabel="Patient full name"
          />
          <Pressable
            onPress={add}
            disabled={!name.trim() || saving}
            style={[styles.addBtn, (!name.trim() || saving) && styles.disabled]}
            accessibilityRole="button"
          >
            {saving ? <ActivityIndicator size="small" color="#FFFFFF" /> : <Text style={styles.addBtnText}>Add</Text>}
          </Pressable>
          <Pressable onPress={() => { setAdding(false); setName(""); }} hitSlop={8} accessibilityRole="button">
            <Text style={styles.cancel}>Cancel</Text>
          </Pressable>
        </View>
      ) : (
        <Pressable onPress={() => setAdding(true)} style={({ pressed }) => [styles.row, pressed && styles.pressed]} accessibilityRole="button">
          <Ionicons name="person-add-outline" size={19} color={styles.addLink.color} />
          <Text style={styles.addLink}>Add new patient…</Text>
        </Pressable>
      )}
    </BottomSheet>
  );
}

const stylesFactory = (colors: ThemeColors, isDark: boolean) =>
  StyleSheet.create({
    row: { flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 13, paddingHorizontal: 4 },
    pressed: { opacity: 0.6 },
    rowText: { flex: 1, fontSize: 16, color: colors.text },
    rowTextOn: { fontWeight: "600", color: colors.primary },
    avatar: { width: 28, height: 28, borderRadius: 14, alignItems: "center", justifyContent: "center", backgroundColor: isDark ? "rgba(14,124,107,0.25)" : "#E3F1EE" },
    avatarText: { fontSize: 13, fontWeight: "700", color: isDark ? colors.primaryScale[300] : colors.primary },
    loading: { paddingVertical: 12, alignItems: "center" },
    divider: { height: 1, backgroundColor: colors.border, marginVertical: 6 },
    addLink: { fontSize: 16, fontWeight: "600", color: isDark ? colors.primaryScale[300] : colors.primary },
    addRow: { flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 10 },
    input: {
      flex: 1,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: 12,
      paddingHorizontal: 12,
      paddingVertical: 11,
      fontSize: 16,
      color: colors.text,
      backgroundColor: isDark ? "rgba(255,255,255,0.06)" : "#F4F8F7",
    },
    addBtn: { backgroundColor: colors.primary, borderRadius: 12, paddingHorizontal: 16, paddingVertical: 12, minWidth: 64, alignItems: "center" },
    addBtnText: { fontSize: 15, fontWeight: "700", color: "#FFFFFF" },
    disabled: { opacity: 0.5 },
    cancel: { fontSize: 15, fontWeight: "600", color: colors.textSecondary },
  });
