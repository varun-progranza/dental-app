import React, { useEffect, useMemo, useState } from "react";
import { ActivityIndicator, Alert, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { ToothChart } from "../components/ToothChart";
import { extractToothFindings, formatClinicalJsonToNote } from "../clinical/formatClinicalJson";
import type { Template, ToothSystem } from "../clinical/types";
import { Button } from "../components/Button";
import { isNoteLimitError } from "../services/api";
import { notesService, NoteTemplate } from "../services/notes";
import { useNavigation, useRoute, RouteProp } from "@react-navigation/native";
import * as Clipboard from "expo-clipboard";
import { ThemeColors, useAppTheme, useStyles } from "../theme";
import { MarkdownText } from "../components/MarkdownText";
import { HeaderTitle } from "../components/ScreenHeader";
import {
  ClinicalNote,
  historyCache,
  historyService,
  logPhiAccess,
  planItems,
  TreatmentPlan,
} from "../services/history";
import { SeverityBadge } from "./HistoryScreen";
import type { RootStackParamList } from "../navigation/AppNavigator";

type Section = "note" | "plan" | "chart" | "dictation";

const fmtDateTime = (iso: string) =>
  new Date(iso).toLocaleString(undefined, { month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit" });

export function NoteDetailScreen() {
  const styles = useStyles(stylesFactory);
  const { colors } = useAppTheme();
  const navigation = useNavigation();
  const { noteId } = useRoute<RouteProp<RootStackParamList, "NoteDetail">>().params;

  const [note, setNote] = useState<ClinicalNote | undefined>(historyCache.notes.get(noteId));
  const [plan, setPlan] = useState<TreatmentPlan | undefined>(historyCache.plansByNote.get(noteId));
  const [error, setError] = useState("");
  const [section, setSection] = useState<Section>("note");
  const [toothSystem, setToothSystem] = useState<ToothSystem | null>(null);
  const [saving, setSaving] = useState(false);
  const findings = useMemo(() => extractToothFindings(note?.clinical_json ?? null), [note]);

  // Background-visit drafts arrive with clinical_json only (formatted_note empty): build the text
  // on the phone, exactly as after process-transcription. That needs the user's tooth numbering.
  const needsFormatting = !!note && !note.formatted_note && !!note.clinical_json;
  useEffect(() => {
    if (!needsFormatting || toothSystem) return;
    notesService
      .loadPreferences()
      .then((p) => setToothSystem(p.toothSystem))
      .catch(() => setToothSystem("FDI"));
  }, [needsFormatting, toothSystem]);
  const noteText = useMemo(() => {
    if (!note) return "";
    if (note.formatted_note) return note.formatted_note;
    if (!note.clinical_json || !toothSystem) return "";
    try {
      return formatClinicalJsonToNote(note.clinical_json, note.template as Template, toothSystem);
    } catch {
      return "";
    }
  }, [note, toothSystem]);

  useEffect(() => {
    if (note) return;
    // Opened without the list in memory: fetch it.
    historyService
      .listNotes()
      .then((list) => {
        const found = list.find((n) => n.id === noteId);
        if (!found) setError("This note no longer exists.");
        setNote(found);
      })
      .catch((e) => setError(e?.message ?? "Couldn't load the note."));
    historyService
      .listTreatmentPlans()
      .then((all) => setPlan(all.find((p) => p.clinical_note_id === noteId)))
      .catch(() => undefined);
  }, [noteId, note]);

  useEffect(() => {
    if (note) void logPhiAccess("view", "clinical_note", [note.id]);
  }, [note?.id]);
  useEffect(() => {
    if (plan) void logPhiAccess("view", "treatment_plan", [plan.id]);
  }, [plan?.id]);

  const items = planItems(plan);
  const interactions = note?.drug_interaction_results?.interactions ?? [];
  const allergies = note?.drug_interaction_results?.allergyWarnings ?? [];

  const copy = async () => {
    if (!note) return;
    await Clipboard.setStringAsync(noteText || note.transcription);
    void logPhiAccess("export", "clinical_note", [note.id]);
    Alert.alert("Copied", "The note was copied to the clipboard.");
  };

  /** Review done: save-clinical-note with draft_id (counts toward the monthly note quota). */
  const saveDraft = async () => {
    if (!note || !noteText) return;
    setSaving(true);
    try {
      const id = await notesService.saveNote(
        {
          transcription: note.transcription,
          formattedNote: noteText,
          template: note.template as NoteTemplate,
          clinicalJson: note.clinical_json ?? null,
          patientId: note.patient?.id ?? note.patient_id ?? null,
        },
        null,
        note.id,
      );
      const saved: ClinicalNote = { ...note, id, status: "final", formatted_note: noteText };
      historyCache.notes.set(id, saved);
      setNote(saved);
      Alert.alert("Note saved", "The note was saved.");
    } catch (e: any) {
      Alert.alert(
        "Couldn't save",
        isNoteLimitError(e) ? "You've reached your monthly note limit." : e?.message ?? "The note couldn't be saved.",
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <SafeAreaView style={styles.container} edges={["top"]}>
      <View style={styles.header}>
        <Pressable onPress={() => navigation.goBack()} hitSlop={10} accessibilityRole="button" accessibilityLabel="Back">
          <Ionicons name="arrow-back" size={24} color={colors.text} />
        </Pressable>
        <View style={styles.headerText}>
          <HeaderTitle style={styles.title}>{note ? `${note.template} Note` : "Note"}</HeaderTitle>
          {note && (
            <Text style={styles.sub} numberOfLines={1}>
              {note.patient?.name ?? "No patient"} · {fmtDateTime(note.created_at)}
            </Text>
          )}
        </View>
        {note && (
          <Pressable onPress={copy} hitSlop={10} accessibilityRole="button" accessibilityLabel="Copy note">
            <Ionicons name="copy-outline" size={22} color={colors.textSecondary} />
          </Pressable>
        )}
      </View>

      {!note ? (
        <View style={styles.center}>
          {error ? <Text style={styles.empty}>{error}</Text> : <ActivityIndicator color={colors.primary} />}
        </View>
      ) : (
        <>
          <View style={styles.tabs}>
            {(
              [
                ["note", "AI Note"],
                ["plan", `Plan${items.length ? ` (${items.length})` : ""}`],
                ["chart", "Chart"],
                ["dictation", "Dictation"],
              ] as const
            ).map(([key, label]) => (
              <Pressable
                key={key}
                onPress={() => setSection(key)}
                style={[styles.tab, section === key && styles.tabActive]}
                accessibilityRole="tab"
                accessibilityState={{ selected: section === key }}
              >
                <Text style={[styles.tabText, section === key && styles.tabTextActive]} numberOfLines={1}>
                  {label}
                </Text>
              </Pressable>
            ))}
          </View>

          <ScrollView contentContainerStyle={styles.body}>
            {note.status === "draft" && (
              <View style={styles.draftBanner}>
                <Ionicons name="create-outline" size={18} color="#92400E" />
                <Text style={styles.draftText}>Draft: this note hasn't been finalized yet.</Text>
              </View>
            )}
            {note.status === "draft" && !!noteText && (
              <Button title="Save note" onPress={saveDraft} loading={saving} />
            )}

            {section === "note" && (
              <>
                {(interactions.length > 0 || allergies.length > 0) && (
                  <View style={styles.card}>
                    <Text style={styles.cardTitle}>Drug interactions</Text>
                    {interactions.map((i, idx) => (
                      <View key={`i${idx}`} style={styles.alert}>
                        <View style={styles.alertHead}>
                          <SeverityBadge severity={i.severity} />
                          <Text style={styles.alertTitle} numberOfLines={2}>
                            {i.dental_drug} + {i.patient_drug}
                          </Text>
                        </View>
                        <Text style={styles.alertBody}>{i.interaction_description}</Text>
                        {i.management_tip ? <Text style={styles.alertTip}>Tip: {i.management_tip}</Text> : null}
                      </View>
                    ))}
                    {allergies.map((a, idx) => (
                      <View key={`a${idx}`} style={styles.alert}>
                        <View style={styles.alertHead}>
                          <SeverityBadge severity={a.severity} />
                          <Text style={styles.alertTitle} numberOfLines={2}>
                            Allergy: {a.allergy} ({a.dentalDrug})
                          </Text>
                        </View>
                        <Text style={styles.alertBody}>{a.warning}</Text>
                      </View>
                    ))}
                  </View>
                )}
                <View style={styles.card}>
                  <View style={styles.cardHead}>
                    <Ionicons name="sparkles" size={16} color={colors.primary} />
                    <Text style={styles.cardTitle}>Nurvivo AI Note</Text>
                  </View>
                  {noteText ? (
                    <MarkdownText text={noteText} />
                  ) : needsFormatting && !toothSystem ? (
                    <ActivityIndicator color={colors.primary} />
                  ) : (
                    <Text style={styles.empty}>No formatted note yet. See the Dictation tab for the raw text.</Text>
                  )}
                </View>
              </>
            )}

            {section === "plan" && (
              <View style={styles.card}>
                <Text style={styles.cardTitle}>Treatment plan</Text>
                {items.length === 0 ? (
                  <Text style={styles.empty}>No treatment plan was generated for this note.</Text>
                ) : (
                  items.map((it, idx) => (
                    <View key={idx} style={[styles.planRow, idx > 0 && styles.planRowBorder]}>
                      <View style={styles.tooth}>
                        <Text style={styles.toothText}>{it.tooth}</Text>
                      </View>
                      <View style={styles.planMain}>
                        <Text style={styles.planProc}>{it.procedure}</Text>
                        <Text style={styles.planMeta}>
                          {[
                            it.category !== "—" ? `${it.category.charAt(0)}${it.category.slice(1).toLowerCase()}` : null,
                            it.code !== "—" ? it.code : null,
                          ]
                            .filter(Boolean)
                            .join(" · ") || "No code"}
                        </Text>
                      </View>
                      {it.confidence != null && (
                        <Text style={styles.conf}>{Math.round(it.confidence <= 1 ? it.confidence * 100 : it.confidence)}%</Text>
                      )}
                    </View>
                  ))
                )}
              </View>
            )}

            {section === "chart" && (
              <View style={styles.card}>
                {findings.length > 0 ? (
                  <ToothChart findings={findings} />
                ) : (
                  <Text style={styles.empty}>No tooth findings were recorded in this note.</Text>
                )}
              </View>
            )}

            {section === "dictation" && (
              <View style={styles.card}>
                <Text style={styles.cardTitle}>Raw dictation</Text>
                <Text style={styles.dictation}>{note.transcription || "No dictation recorded."}</Text>
              </View>
            )}
          </ScrollView>
        </>
      )}
    </SafeAreaView>
  );
}

const stylesFactory = (colors: ThemeColors, isDark: boolean) =>
  StyleSheet.create({
    container: { flex: 1, backgroundColor: colors.background },
    header: { flexDirection: "row", alignItems: "center", gap: 14, paddingHorizontal: 16, paddingVertical: 12 },
    headerText: { flex: 1 },
    title: { fontSize: 22, fontWeight: "700", color: colors.text },
    sub: { fontSize: 13, color: colors.textSecondary, marginTop: 2 },
    tabs: {
      flexDirection: "row",
      marginHorizontal: 16,
      backgroundColor: isDark ? colors.surface : colors.mint[100],
      borderRadius: 12,
      padding: 4,
      gap: 4,
    },
    tab: { flex: 1, alignItems: "center", paddingVertical: 9, borderRadius: 9 },
    tabActive: { backgroundColor: isDark ? colors.border : colors.surface },
    tabText: { fontSize: 13, color: colors.textSecondary, fontWeight: "500" },
    tabTextActive: { color: colors.text, fontWeight: "600" },
    body: { padding: 16, gap: 12, paddingBottom: 40 },
    card: { backgroundColor: colors.surface, borderRadius: 14, borderWidth: 1, borderColor: colors.border, padding: 16, gap: 10 },
    cardHead: { flexDirection: "row", alignItems: "center", gap: 6 },
    cardTitle: { fontSize: 15, fontWeight: "700", color: colors.text },
    empty: { fontSize: 14, color: colors.textSecondary },
    draftBanner: { flexDirection: "row", alignItems: "center", gap: 8, backgroundColor: "#FEF3C7", borderRadius: 10, padding: 12 },
    draftText: { color: "#92400E", fontSize: 14, flex: 1 },
    alert: { gap: 4, paddingTop: 4 },
    alertHead: { flexDirection: "row", alignItems: "center", gap: 8 },
    alertTitle: { flex: 1, fontSize: 14, fontWeight: "600", color: colors.text },
    alertBody: { fontSize: 14, lineHeight: 20, color: colors.textSecondary },
    alertTip: { fontSize: 13, lineHeight: 19, color: colors.text, fontStyle: "italic" },
    planRow: { flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 10 },
    planRowBorder: { borderTopWidth: 1, borderTopColor: colors.border },
    tooth: { minWidth: 44, paddingHorizontal: 6, height: 30, borderRadius: 8, alignItems: "center", justifyContent: "center", backgroundColor: isDark ? "rgba(14,124,107,0.2)" : colors.mint[100] },
    toothText: { fontSize: 13, fontWeight: "700", color: isDark ? colors.primaryScale[300] : colors.primary },
    planMain: { flex: 1, gap: 2 },
    planProc: { fontSize: 15, fontWeight: "600", color: colors.text },
    planMeta: { fontSize: 13, color: colors.textSecondary },
    conf: { fontSize: 13, color: colors.textSecondary, fontWeight: "600" },
    dictation: { fontSize: 15, lineHeight: 22, color: colors.text },
    center: { flex: 1, alignItems: "center", justifyContent: "center", padding: 24 },
  });
