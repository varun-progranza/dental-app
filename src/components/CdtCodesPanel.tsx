/** "ODA Billing Codes" accordion on the AI Note (web: components/CdtCodesPanel.tsx). Codes are ODA (Ontario fee guide), not CDT. */
import React, { useState } from "react";
import { ActivityIndicator, Alert, Pressable, StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import * as Clipboard from "expo-clipboard";
import { ThemeColors, useAppTheme, useStyles } from "../theme";
import type { ClinicalJson } from "../clinical/types";
import { treatmentService, type SuggestedCode } from "../services/treatment";
import { logPhiAccess } from "../services/history";

const confidence = (c: number): { label: string; key: "high" | "med" | "low" } =>
  c >= 0.85 ? { label: "High", key: "high" } : c >= 0.6 ? { label: "Medium", key: "med" } : { label: "Low", key: "low" };

function groupByTooth(codes: SuggestedCode[]): [string, SuggestedCode[]][] {
  const g = new Map<string, SuggestedCode[]>();
  for (const c of codes) {
    const k = c.tooth_fdi ? `Tooth #${c.tooth_fdi}` : "General";
    g.set(k, [...(g.get(k) ?? []), c]);
  }
  return [...g.entries()].sort(([a], [b]) => (a === "General" ? 1 : b === "General" ? -1 : a.localeCompare(b, undefined, { numeric: true })));
}

interface Props {
  clinicalJson: ClinicalJson | null;
  /** Saved note the codes came from, for the export audit log. */
  noteId: string | null;
  codes: SuggestedCode[];
  onCodesChange: (codes: SuggestedCode[]) => void;
}

export function CdtCodesPanel({ clinicalJson, noteId, codes, onCodesChange }: Props) {
  const logExport = () => noteId && void logPhiAccess("export", "clinical_note", [noteId]);
  const styles = useStyles(stylesFactory);
  const { colors } = useAppTheme();
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [ran, setRan] = useState(codes.length > 0);
  const [copied, setCopied] = useState<string | null>(null);

  const suggest = async () => {
    if (!clinicalJson) {
      Alert.alert("Can't suggest codes", "This note was formatted without structured data. Re-format it and try again.");
      return;
    }
    setLoading(true);
    try {
      onCodesChange(await treatmentService.suggestCodes(clinicalJson));
      setRan(true);
      setOpen(true);
    } catch (e: any) {
      Alert.alert("Couldn't suggest codes", e?.message ?? "Failed to extract billing codes.");
    } finally {
      setLoading(false);
    }
  };
  const copy = async (code: string) => {
    await Clipboard.setStringAsync(code);
    logExport();
    setCopied(code);
    setTimeout(() => setCopied((c) => (c === code ? null : c)), 2000);
  };
  const copyAll = async () => {
    await Clipboard.setStringAsync(
      codes.map((c) => `${c.code}  ${c.description}${c.treatment_status === "planned" ? "  [PLANNED - not yet performed]" : ""}`).join("\n"),
    );
    logExport();
    Alert.alert("Copied", "All codes copied to the clipboard.");
  };

  return (
    <View style={styles.box}>
      <View style={styles.head}>
        <Pressable onPress={() => setOpen(!open)} style={styles.toggle} accessibilityRole="button" accessibilityState={{ expanded: open }}>
          <Ionicons name={open ? "chevron-up" : "chevron-down"} size={16} color={styles.title.color} />
          <Text style={styles.title}>ODA Billing Codes</Text>
          {codes.length > 0 && <Text style={styles.count}>({codes.length})</Text>}
        </Pressable>
        {codes.length > 0 ? (
          <Pressable onPress={copyAll} style={styles.ghostBtn} accessibilityRole="button">
            <Ionicons name="copy-outline" size={15} color={colors.text} />
            <Text style={styles.ghostText}>Copy All</Text>
          </Pressable>
        ) : (
          <Pressable onPress={suggest} disabled={loading} style={styles.outlineBtn} accessibilityRole="button">
            {loading && <ActivityIndicator size="small" color={colors.textSecondary} />}
            <Text style={styles.outlineText}>{loading ? "Analyzing…" : "Suggest Codes"}</Text>
          </Pressable>
        )}
      </View>

      {open && (
        <View style={styles.body}>
          {codes.length === 0 ? (
            <Text style={styles.empty}>
              {ran ? "No billable procedures found in this note." : 'Tap "Suggest Codes" to extract ODA billing codes from this note.'}
            </Text>
          ) : (
            <>
              {groupByTooth(codes).map(([label, list]) => (
                <View key={label} style={styles.group}>
                  <Text style={styles.groupLabel}>{label}</Text>
                  {list.map((c, i) => {
                    const conf = confidence(c.confidence);
                    return (
                      <View key={`${c.code}-${i}`} style={styles.row}>
                        <Text style={styles.code}>{c.code}</Text>
                        <View style={styles.flex}>
                          <Text style={styles.desc} numberOfLines={2}>{c.description}</Text>
                          <Text style={styles.meta}>
                            {c.category.toUpperCase()} ·{" "}
                            <Text style={styles[conf.key]}>{conf.label} confidence</Text>
                            {c.treatment_status === "planned" ? <Text style={styles.planned}> · Planned, not yet performed</Text> : null}
                          </Text>
                        </View>
                        <Pressable onPress={() => copy(c.code)} hitSlop={8} accessibilityRole="button" accessibilityLabel={`Copy code ${c.code}`}>
                          <Ionicons name={copied === c.code ? "checkmark" : "copy-outline"} size={18} color={colors.textSecondary} />
                        </Pressable>
                      </View>
                    );
                  })}
                </View>
              ))}
              <Text style={styles.note}>
                Codes marked "Planned" are for treatment not yet performed. Bill them only once the procedure is completed.
              </Text>
              <Pressable onPress={suggest} disabled={loading} style={[styles.outlineBtn, { alignSelf: "flex-start" }]} accessibilityRole="button">
                {loading ? <ActivityIndicator size="small" color={colors.textSecondary} /> : <Ionicons name="refresh" size={14} color={colors.text} />}
                <Text style={styles.outlineText}>{loading ? "Analyzing…" : "Re-suggest"}</Text>
              </Pressable>
            </>
          )}
        </View>
      )}
    </View>
  );
}

const stylesFactory = (colors: ThemeColors, isDark: boolean) =>
  StyleSheet.create({
    flex: { flex: 1 },
    box: { borderWidth: 1, borderColor: colors.border, borderRadius: 14, padding: 12, marginTop: 12 },
    head: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
    toggle: { flexDirection: "row", alignItems: "center", gap: 6, flexShrink: 1, paddingVertical: 4 },
    title: { fontSize: 14.5, fontWeight: "600", color: isDark ? colors.primaryScale[300] : colors.primary },
    count: { fontSize: 12.5, color: colors.textSecondary },
    outlineBtn: { flexDirection: "row", alignItems: "center", gap: 6, borderWidth: 1, borderColor: colors.border, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 7 },
    outlineText: { fontSize: 13, fontWeight: "600", color: colors.text },
    ghostBtn: { flexDirection: "row", alignItems: "center", gap: 5, paddingHorizontal: 6, paddingVertical: 6 },
    ghostText: { fontSize: 13, fontWeight: "600", color: colors.text },
    body: { marginTop: 10, gap: 10 },
    empty: { fontSize: 13, color: colors.textSecondary },
    group: { gap: 6 },
    groupLabel: { fontSize: 12.5, fontWeight: "600", color: colors.textSecondary },
    row: { flexDirection: "row", alignItems: "center", gap: 10, padding: 10, borderRadius: 10, backgroundColor: isDark ? "rgba(255,255,255,0.05)" : "#F4F8F7" },
    code: { fontSize: 14, fontWeight: "700", color: colors.text, fontVariant: ["tabular-nums"], minWidth: 48 },
    desc: { fontSize: 13.5, color: colors.text },
    meta: { fontSize: 11.5, color: colors.textSecondary, marginTop: 2 },
    high: { color: colors.success[600] },
    med: { color: colors.warning[600] },
    low: { color: colors.error[600] },
    planned: { color: colors.warning[600] },
    note: { fontSize: 12, color: colors.textSecondary, lineHeight: 17 },
  });
