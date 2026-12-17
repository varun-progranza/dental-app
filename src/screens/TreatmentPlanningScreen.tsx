/**
 * Step 2 after a note is saved: Treatment Plan + Drug Interactions
 * (web: components/TreatmentPlanningScreen.tsx, TreatmentPlanDisplay.tsx, DrugInteractionsTab.tsx).
 */
import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import * as Clipboard from "expo-clipboard";
import { useNavigation } from "@react-navigation/native";
import { ThemeColors, useAppTheme, useStyles } from "../theme";
import { ScreenHeader } from "../components/ScreenHeader";
import { BottomSheet, OptionSheet } from "../components/BottomSheet";
import { MarkdownText } from "../components/MarkdownText";
import { ToothChart } from "../components/ToothChart";
import { extractToothFindings } from "../clinical/formatClinicalJson";
import { useWorkflow, workflow } from "../clinical/workflow";
import { logPhiAccess } from "../services/history";
import {
  CATEGORY_ORDER,
  normalizeTooth,
  severityRank,
  treatmentService,
  type DrugCheck,
  type TreatmentItem,
} from "../services/treatment";

type Tab = "plan" | "drugs";

export default function TreatmentPlanningScreen() {
  const navigation = useNavigation<any>();
  const styles = useStyles(stylesFactory);
  const { colors } = useAppTheme();
  const wf = useWorkflow();
  const [tab, setTab] = useState<Tab>("plan");
  const [noteOpen, setNoteOpen] = useState(false);
  const [chartOpen, setChartOpen] = useState(false);
  const [extracting, setExtracting] = useState(false);
  const [checking, setChecking] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [finishing, setFinishing] = useState(false);
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({});
  const [editing, setEditing] = useState<null | { id: string | null; tooth: string; procedure: string }>(null);
  const [altFor, setAltFor] = useState<TreatmentItem | null>(null);
  const started = useRef(false);

  const items = wf.treatmentItems;
  const setItems = (next: TreatmentItem[]) => workflow.set({ treatmentItems: next });
  const findings = useMemo(() => extractToothFindings(wf.clinicalJson), [wf.clinicalJson]);

  // ---------------------------------------------------------------- loaders
  const extractPlan = async () => {
    if (!wf.noteId) return;
    setExtracting(true);
    try {
      const next = await treatmentService.extractPlan(wf.clinicalJson, wf.formattedNote);
      workflow.set({ treatmentItems: next, codesGenerated: false });
      const planId = workflow.get().treatmentPlanId;
      try {
        if (planId) await treatmentService.updatePlan(planId, next);
        else workflow.set({ treatmentPlanId: await treatmentService.createPlan(wf.noteId, next) });
      } catch {
        Alert.alert("Treatment plan extracted", `Found ${next.length} procedure${next.length === 1 ? "" : "s"}, but it couldn't be saved. It will be saved again when you finish.`);
      }
    } catch (e: any) {
      Alert.alert("Couldn't extract the treatment plan", e?.message ?? "Please try again.");
    } finally {
      setExtracting(false);
    }
  };

  const checkDrugs = async (extra?: { patient?: string[]; dental?: string[] }) => {
    setChecking(true);
    try {
      const prev = workflow.get().drugs;
      const result = await treatmentService.checkDrugs(wf.noteId, wf.clinicalJson, wf.formattedNote, {
        patient: [...(prev?.patientMedications ?? []), ...(extra?.patient ?? [])],
        dental: [...(prev?.dentalDrugs ?? []), ...(extra?.dental ?? [])],
      });
      workflow.set({ drugs: result });
    } catch (e: any) {
      Alert.alert("Drug check issue", e?.message ?? "Could not complete the drug interaction check.");
    } finally {
      setChecking(false);
    }
  };

  // Like the web, run both on first arrival and keep the results when coming back.
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    if (!wf.noteId) return;
    if (items.length === 0 && !wf.treatmentPlanId) void extractPlan();
    if (!wf.drugs) void checkDrugs();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Save edits when leaving the plan tab (web does the same).
  const switchTab = (t: Tab) => {
    if (t === "drugs" && wf.treatmentPlanId && items.length) void treatmentService.updatePlan(wf.treatmentPlanId, items).catch(() => undefined);
    setTab(t);
  };

  // ---------------------------------------------------------------- plan edits
  const selectedCount = items.filter((i) => i.selected).length;
  const needCodes = items.filter((i) => i.selected && (i.needsRegeneration || !i.procedureCode) && !i.confirmed).length;
  const groups = useMemo(() => {
    const m = new Map<string, TreatmentItem[]>();
    for (const i of items) {
      const c = i.category || "Other";
      m.set(c, [...(m.get(c) ?? []), i]);
    }
    const idx = (c: string) => {
      const k = CATEGORY_ORDER.findIndex((o) => o.toLowerCase() === c.toLowerCase());
      return k === -1 ? 99 : k;
    };
    return [...m.entries()].sort(([a], [b]) => idx(a) - idx(b) || a.localeCompare(b));
  }, [items]);

  const toggle = (id: string) => setItems(items.map((i) => (i.id === id ? { ...i, selected: !i.selected } : i)));
  const toggleGroup = (list: TreatmentItem[]) => {
    const all = list.every((i) => i.selected);
    const ids = new Set(list.map((i) => i.id));
    setItems(items.map((i) => (ids.has(i.id) ? { ...i, selected: !all } : i)));
  };
  const toggleAll = () => {
    const all = selectedCount === items.length;
    setItems(items.map((i) => ({ ...i, selected: !all })));
  };
  const remove = (it: TreatmentItem) =>
    Alert.alert("Remove procedure?", `${it.toothNumber ? it.toothNumber + " " : ""}${it.procedure}`, [
      { text: "Cancel", style: "cancel" },
      { text: "Remove", style: "destructive", onPress: () => setItems(workflow.get().treatmentItems.filter((i) => i.id !== it.id)) },
    ]);
  const saveEdit = () => {
    if (!editing) return;
    const procedure = editing.procedure.trim();
    if (!procedure) return;
    const tooth = normalizeTooth(editing.tooth);
    const text = procedure.charAt(0).toUpperCase() + procedure.slice(1);
    if (editing.id) {
      setItems(
        items.map((i) => {
          if (i.id !== editing.id) return i;
          const changed = i.description !== text || i.toothNumber !== tooth;
          return { ...i, toothNumber: tooth, procedure: text, description: text, ...(changed && wf.codesGenerated ? { needsRegeneration: true, confirmed: false } : {}) };
        }),
      );
    } else {
      setItems([
        ...items,
        { id: `manual-${Date.now()}`, toothNumber: tooth, procedure: text, description: text, procedureCode: null, category: "Other", fee: null, confidence: 100, selected: true, needsRegeneration: wf.codesGenerated },
      ]);
    }
    setEditing(null);
  };

  const generate = async () => {
    setGenerating(true);
    try {
      const r = await treatmentService.generateCodes(wf.treatmentPlanId, items, !wf.codesGenerated);
      if (r.sent === 0) {
        Alert.alert("All codes confirmed", "All selected procedures already have codes.");
        return;
      }
      workflow.set({ treatmentItems: r.items, codesGenerated: true });
      if (r.matched === 0) Alert.alert("No codes found", "Couldn't match these procedures to ODA codes. Try re-extracting the plan or editing the procedure text.");
    } catch (e: any) {
      Alert.alert("Couldn't generate codes", e?.message ?? "Please try again.");
    } finally {
      setGenerating(false);
    }
  };

  const copySelected = async () => {
    const text = items
      .filter((i) => i.selected)
      .map((i) => `${i.toothNumber || "—"} - ${i.procedureCode || "N/A"} - ${i.description}${i.fee ? ` ($${Number(i.fee).toFixed(2)})` : ""}`)
      .join("\n");
    await Clipboard.setStringAsync(text);
    if (wf.treatmentPlanId) void logPhiAccess("export", "treatment_plan", [wf.treatmentPlanId]);
    Alert.alert("Copied", "Selected procedures copied to the clipboard.");
  };

  // ---------------------------------------------------------------- finish
  const finish = async () => {
    setFinishing(true);
    const s = workflow.get();
    let planOk = true;
    let drugsOk = true;
    if (s.treatmentPlanId && s.treatmentItems.length) {
      planOk = await treatmentService.updatePlan(s.treatmentPlanId, s.treatmentItems).then(() => true, () => false);
    } else if (!s.treatmentPlanId && s.treatmentItems.length && s.noteId) {
      planOk = await treatmentService.createPlan(s.noteId, s.treatmentItems).then((id) => (workflow.set({ treatmentPlanId: id }), true), () => false);
    }
    if (s.noteId && s.drugs) drugsOk = await treatmentService.saveDrugResults(s.noteId, s.drugs).then(() => true, () => false);
    setFinishing(false);
    if (!planOk || !drugsOk) {
      Alert.alert(
        "Save failed",
        !planOk && !drugsOk
          ? "Couldn't save the treatment plan or drug interactions. Please try again."
          : !planOk
            ? "Drug interactions saved, but the treatment plan didn't. Please try again."
            : "Treatment plan saved, but drug interactions didn't. Please try again.",
      );
      return;
    }
    const meds = (s.drugs?.patientMedications.length ?? 0) + (s.drugs?.dentalDrugs.length ?? 0);
    workflow.reset(true);
    navigation.navigate("MainTabs", { screen: "History", params: { nonce: Date.now() } });
    Alert.alert("Saved", `Treatment plan (${s.treatmentItems.length} procedures) and drug interactions (${meds} medications) saved.`);
  };

  // ---------------------------------------------------------------- render
  const drugBadge = drugSummary(wf.drugs);

  if (!wf.noteId) {
    return (
      <SafeAreaView style={styles.container} edges={["top"]}>
        <View style={styles.pad}>
          <ScreenHeader title="Treatment Planning" onBack={() => navigation.goBack()} />
          <Text style={styles.muted}>Format and save a note first.</Text>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container} edges={["top"]}>
      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <ScrollView contentContainerStyle={styles.pad} keyboardShouldPersistTaps="handled">
          <ScreenHeader title="Treatment Planning" subtitle="Review procedures, codes and drug interactions" onBack={() => navigation.goBack()} />

          {/* SOAP reference */}
          <Pressable onPress={() => setNoteOpen(!noteOpen)} style={styles.card} accessibilityRole="button" accessibilityState={{ expanded: noteOpen }}>
            <View style={styles.row}>
              <Ionicons name="document-text-outline" size={16} color={colors.primary} />
              <Text style={[styles.cardTitle, styles.flex]}>{wf.template} Note Reference</Text>
              <Ionicons name={noteOpen ? "chevron-up" : "chevron-down"} size={18} color={colors.textSecondary} />
            </View>
            {noteOpen ? (
              <View style={{ marginTop: 8 }}>
                <MarkdownText text={wf.formattedNote} />
              </View>
            ) : (
              <Text style={styles.preview} numberOfLines={1}>
                {wf.formattedNote.replace(/\*\*/g, "").replace(/\n+/g, " ")}
              </Text>
            )}
          </Pressable>

          {/* Tabs */}
          <View style={styles.seg} accessibilityRole="tablist">
            <Pressable onPress={() => switchTab("plan")} style={[styles.segBtn, tab === "plan" && styles.segOn]} accessibilityRole="tab" accessibilityState={{ selected: tab === "plan" }}>
              <Ionicons name="medkit-outline" size={15} color={tab === "plan" ? styles.segTextOn.color : colors.textSecondary} />
              <Text style={[styles.segText, tab === "plan" && styles.segTextOn]}>Treatment Plan</Text>
              {extracting ? <ActivityIndicator size="small" /> : items.length > 0 ? <Text style={styles.pill}>{items.length}</Text> : null}
            </Pressable>
            <Pressable onPress={() => switchTab("drugs")} style={[styles.segBtn, tab === "drugs" && styles.segOn]} accessibilityRole="tab" accessibilityState={{ selected: tab === "drugs" }}>
              <Ionicons name="flask-outline" size={15} color={tab === "drugs" ? styles.segTextOn.color : colors.textSecondary} />
              <Text style={[styles.segText, tab === "drugs" && styles.segTextOn]}>Drug Interactions</Text>
              {checking ? (
                <ActivityIndicator size="small" />
              ) : drugBadge ? (
                drugBadge.count === 0 ? (
                  <Ionicons name="checkmark-circle-outline" size={16} color={colors.success[600]} />
                ) : (
                  <Text style={[styles.pill, { backgroundColor: sevColor(drugBadge.severity, colors).bg, color: sevColor(drugBadge.severity, colors).fg }]}>{drugBadge.count}</Text>
                )
              ) : null}
            </Pressable>
          </View>

          {tab === "plan" ? (
            <View style={styles.card}>
              {findings.length > 0 && (
                <View style={{ marginBottom: 12 }}>
                  <Pressable onPress={() => setChartOpen(!chartOpen)} style={styles.disclose} accessibilityRole="button" accessibilityState={{ expanded: chartOpen }}>
                    <Ionicons name={chartOpen ? "chevron-up" : "chevron-down"} size={16} color={styles.discloseText.color} />
                    <Text style={styles.discloseText}>
                      {chartOpen ? "Hide" : "Show"} Tooth Chart ({findings.length} findings)
                    </Text>
                  </Pressable>
                  {chartOpen && <View style={{ marginTop: 8 }}><ToothChart findings={findings} toothSystem={wf.toothSystem} /></View>}
                </View>
              )}

              {extracting ? (
                <View style={styles.loading}>
                  <ActivityIndicator color={colors.primary} />
                  <Text style={styles.loadingTitle}>Extracting treatment plan…</Text>
                  <Text style={styles.muted}>Analyzing the clinical note for procedures</Text>
                </View>
              ) : (
                <>
                  <View style={styles.planHead}>
                    <View style={styles.flex}>
                      <Text style={styles.h2}>Treatment Plan</Text>
                      <Text style={styles.muted}>Select procedures, then generate ODA codes</Text>
                    </View>
                    <Pressable onPress={extractPlan} style={styles.outlineBtn} accessibilityRole="button" accessibilityLabel="Re-extract treatment plan">
                      <Ionicons name="refresh" size={14} color={colors.text} />
                      <Text style={styles.outlineText}>Re-extract</Text>
                    </Pressable>
                  </View>
                  {items.length > 0 && (
                    <View style={[styles.row, { marginBottom: 8 }]}>
                      <Text style={[styles.muted, styles.flex]}>
                        {selectedCount} of {items.length} selected
                      </Text>
                      <Pressable onPress={toggleAll} hitSlop={8} accessibilityRole="button">
                        <Text style={styles.link}>{selectedCount === items.length ? "Deselect All" : "Select All"}</Text>
                      </Pressable>
                    </View>
                  )}

                  {items.length === 0 && <Text style={[styles.muted, { marginVertical: 12 }]}>No procedures found. Add one below or re-extract.</Text>}

                  {groups.map(([cat, list]) => {
                    const sel = list.filter((i) => i.selected).length;
                    const isCollapsed = collapsed[cat];
                    return (
                      <View key={cat} style={styles.group}>
                        <View style={styles.groupHead}>
                          <Pressable onPress={() => setCollapsed({ ...collapsed, [cat]: !isCollapsed })} hitSlop={6} accessibilityRole="button" accessibilityState={{ expanded: !isCollapsed }}>
                            <Ionicons name={isCollapsed ? "chevron-forward" : "chevron-down"} size={16} color={colors.textSecondary} />
                          </Pressable>
                          <Check on={sel === list.length} partial={sel > 0 && sel < list.length} onPress={() => toggleGroup(list)} label={`Select all ${cat}`} />
                          <Text style={styles.groupTitle}>{cat}</Text>
                          <Text style={styles.groupCount}>
                            {sel}/{list.length}
                          </Text>
                        </View>
                        {!isCollapsed &&
                          list.map((it) => (
                            <View key={it.id} style={[styles.proc, !it.selected && { opacity: 0.55 }]}>
                              <Check on={it.selected} onPress={() => toggle(it.id)} label={`Select ${it.procedure}`} />
                              <View style={styles.flex}>
                                <View style={styles.procTitleRow}>
                                  {it.toothNumber ? <Text style={styles.toothChip}>{it.toothNumber}</Text> : null}
                                  <Text style={styles.procTitle}>{it.procedure}</Text>
                                </View>
                                <View style={styles.line2}>
                                  {it.procedureCode ? (
                                    <Pressable
                                      onPress={() => (it.alternatives?.length ? setAltFor(it) : undefined)}
                                      style={styles.codePill}
                                      accessibilityRole={it.alternatives?.length ? "button" : "text"}
                                      accessibilityLabel={`Code ${it.procedureCode}${it.alternatives?.length ? ", tap for alternatives" : ""}`}
                                    >
                                      <Text style={styles.codePillText}>{it.procedureCode}</Text>
                                      {it.alternatives?.length ? <Ionicons name="chevron-down" size={12} color="#FFFFFF" /> : null}
                                    </Pressable>
                                  ) : (
                                    <Text style={styles.noCode}>{it.needsRegeneration ? "Needs new code" : "No code yet"}</Text>
                                  )}
                                  <View style={styles.conf}>
                                    <Ionicons name={it.confidence >= 85 ? "checkmark-circle-outline" : it.confidence >= 60 ? "alert-circle-outline" : "warning-outline"} size={13} color={confColor(it.confidence, colors)} />
                                    <Text style={[styles.confText, { color: confColor(it.confidence, colors) }]}>{it.confidence}%</Text>
                                  </View>
                                  {it.fee ? <Text style={styles.muted}>${Number(it.fee).toFixed(2)}</Text> : null}
                                </View>
                                {it.codeDescription ? <Text style={styles.desc}>{it.codeDescription}</Text> : null}
                              </View>
                              <View style={styles.acts}>
                                <Pressable onPress={() => setEditing({ id: it.id, tooth: it.toothNumber.replace("#", ""), procedure: it.procedure })} hitSlop={8} accessibilityRole="button" accessibilityLabel="Edit procedure">
                                  <Ionicons name="pencil-outline" size={18} color={colors.textSecondary} />
                                </Pressable>
                                <Pressable onPress={() => remove(it)} hitSlop={8} accessibilityRole="button" accessibilityLabel="Remove procedure">
                                  <Ionicons name="trash-outline" size={18} color={colors.error[600]} />
                                </Pressable>
                              </View>
                            </View>
                          ))}
                      </View>
                    );
                  })}

                  <Pressable onPress={() => setEditing({ id: null, tooth: "", procedure: "" })} style={styles.addProc} accessibilityRole="button">
                    <Ionicons name="add" size={18} color={colors.textSecondary} />
                    <Text style={styles.muted}>Add Procedure</Text>
                  </Pressable>

                  <View style={styles.footRow}>
                    <Text style={[styles.muted, styles.flex]}>{selectedCount} procedures selected</Text>
                    {wf.codesGenerated && (
                      <Pressable onPress={copySelected} style={styles.outlineBtn} accessibilityRole="button">
                        <Ionicons name="copy-outline" size={14} color={colors.text} />
                        <Text style={styles.outlineText}>Copy Selected</Text>
                      </Pressable>
                    )}
                  </View>
                  {(!wf.codesGenerated || needCodes > 0) && (
                    <Pressable
                      onPress={generate}
                      disabled={generating || selectedCount === 0}
                      style={[styles.primaryBtn, (generating || selectedCount === 0) && styles.disabled]}
                      accessibilityRole="button"
                    >
                      {generating ? <ActivityIndicator color="#FFFFFF" size="small" /> : <Ionicons name="sparkles-outline" size={17} color="#FFFFFF" />}
                      <Text style={styles.primaryText}>
                        {generating ? "Generating codes…" : wf.codesGenerated ? `Regenerate ${needCodes} code${needCodes === 1 ? "" : "s"}` : `Generate ODA Codes (${selectedCount})`}
                      </Text>
                    </Pressable>
                  )}

                  {wf.codesGenerated && (
                    <View style={styles.legal}>
                      <Ionicons name="warning-outline" size={16} color={colors.error[600]} />
                      <Text style={styles.legalText}>
                        <Text style={{ fontWeight: "700" }}>Important legal notice: </Text>
                        These procedure codes are AI-generated suggestions for reference only and have not been verified against current fee guides or billing regulations. The treating dentist is solely responsible for verifying code accuracy and validity, clinical appropriateness, compliance with provincial and territorial billing requirements, and all final treatment and billing decisions. Always consult the official ODA Schedule of Fees before submitting claims.
                      </Text>
                    </View>
                  )}
                </>
              )}
            </View>
          ) : (
            <DrugsTab drugs={wf.drugs} checking={checking} onRecheck={checkDrugs} />
          )}
        </ScrollView>

        <View style={styles.bottomBar}>
          <Pressable onPress={() => navigation.goBack()} style={[styles.outlineBtn, styles.barBtn]} accessibilityRole="button">
            <Ionicons name="arrow-back" size={16} color={colors.text} />
            <Text style={styles.outlineText}>Back to Note</Text>
          </Pressable>
          <Pressable onPress={finish} disabled={finishing || extracting || checking} style={[styles.primaryBtn, styles.barBtn, { marginTop: 0 }, (finishing || extracting || checking) && styles.disabled]} accessibilityRole="button">
            {finishing ? <ActivityIndicator color="#FFFFFF" size="small" /> : <Ionicons name="save-outline" size={16} color="#FFFFFF" />}
            <Text style={styles.primaryText}>Save & Finish</Text>
          </Pressable>
        </View>
      </KeyboardAvoidingView>

      <BottomSheet visible={!!editing} title={editing?.id ? "Edit Procedure" : "Add Procedure"} onClose={() => setEditing(null)}>
        {editing && (
          <View style={{ gap: 12 }}>
            <View>
              <Text style={styles.label}>Tooth (optional)</Text>
              <TextInput
                value={editing.tooth}
                onChangeText={(t) => setEditing({ ...editing, tooth: t })}
                placeholder={wf.toothSystem === "Universal" ? "e.g. 19" : "e.g. 36"}
                placeholderTextColor={colors.muted}
                keyboardType="number-pad"
                style={styles.input}
              />
            </View>
            <View>
              <Text style={styles.label}>Procedure</Text>
              <TextInput
                value={editing.procedure}
                onChangeText={(t) => setEditing({ ...editing, procedure: t })}
                placeholder="e.g. Composite restoration"
                placeholderTextColor={colors.muted}
                style={styles.input}
                autoFocus
              />
            </View>
            <Pressable onPress={saveEdit} disabled={!editing.procedure.trim()} style={[styles.primaryBtn, !editing.procedure.trim() && styles.disabled]} accessibilityRole="button">
              <Text style={styles.primaryText}>{editing.id ? "Save" : "Add"}</Text>
            </Pressable>
          </View>
        )}
      </BottomSheet>

      <OptionSheet
        visible={!!altFor}
        title="Choose a code"
        selected={altFor?.procedureCode ?? undefined}
        options={
          altFor
            ? [
                { value: altFor.procedureCode ?? "", label: `${altFor.procedureCode}  ${altFor.codeDescription ?? ""}` },
                ...(altFor.alternatives ?? []).map((a) => ({ value: a.code, label: `${a.code}  ${a.description}` })),
              ]
            : []
        }
        onSelect={(code) => {
          if (!altFor) return;
          const alt = altFor.alternatives?.find((a) => a.code === code);
          if (alt) {
            setItems(
              items.map((i) =>
                i.id === altFor.id
                  ? {
                      ...i,
                      procedureCode: alt.code,
                      codeDescription: alt.description,
                      category: alt.category || i.category,
                      fee: alt.fee,
                      confirmed: true,
                      alternatives: [
                        { code: i.procedureCode ?? "", description: i.codeDescription ?? "", category: i.category ?? "", fee: i.fee },
                        ...(i.alternatives ?? []).filter((a) => a.code !== alt.code),
                      ],
                    }
                  : i,
              ),
            );
          }
        }}
        onClose={() => setAltFor(null)}
      />
    </SafeAreaView>
  );
}

// ------------------------------------------------------------------ drug tab

function DrugsTab({ drugs, checking, onRecheck }: { drugs: DrugCheck | null; checking: boolean; onRecheck: (extra?: { patient?: string[]; dental?: string[] }) => void }) {
  const styles = useStyles(stylesFactory);
  const { colors } = useAppTheme();
  const [addPatient, setAddPatient] = useState("");
  const [addDental, setAddDental] = useState("");

  if (checking && !drugs) {
    return (
      <View style={[styles.card, styles.loading]}>
        <ActivityIndicator color={colors.primary} />
        <Text style={styles.loadingTitle}>Checking drug interactions…</Text>
        <Text style={styles.muted}>Reading medications and allergies from the note</Text>
      </View>
    );
  }
  const interactions = [...(drugs?.interactions ?? [])].sort((a, b) => severityRank(b.severity) - severityRank(a.severity));
  const submit = (kind: "patient" | "dental") => {
    const v = (kind === "patient" ? addPatient : addDental).trim();
    if (!v) return;
    onRecheck(kind === "patient" ? { patient: [v] } : { dental: [v] });
    kind === "patient" ? setAddPatient("") : setAddDental("");
  };

  return (
    <View style={styles.card}>
      <View style={styles.planHead}>
        <View style={styles.flex}>
          <Text style={styles.h2}>Drug Interactions</Text>
          <Text style={styles.muted}>{drugs ? `Checked ${new Date(drugs.checkedAt).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}` : "Not checked yet"}</Text>
        </View>
        <Pressable onPress={() => onRecheck()} disabled={checking} style={styles.outlineBtn} accessibilityRole="button" accessibilityLabel="Re-check drug interactions">
          {checking ? <ActivityIndicator size="small" /> : <Ionicons name="refresh" size={14} color={colors.text} />}
          <Text style={styles.outlineText}>Re-check</Text>
        </Pressable>
      </View>

      {(drugs?.allergyWarnings ?? []).map((w, i) => (
        <View key={`a${i}`} style={[styles.alert, { backgroundColor: sevColor("major", colors).soft, borderColor: sevColor("major", colors).bg }]}>
          <Ionicons name="warning" size={18} color={colors.error[600]} />
          <View style={styles.flex}>
            <Text style={styles.alertTitle}>
              Allergy: {w.allergy} → Prescribed: {w.dentalDrug}
            </Text>
            <Text style={styles.alertBody}>{w.warning}</Text>
          </View>
        </View>
      ))}

      {interactions.map((x, i) => {
        const c = sevColor(x.severity, colors);
        return (
          <View key={`i${i}`} style={[styles.alert, { backgroundColor: c.soft, borderColor: c.bg }]}>
            <View style={styles.flex}>
              <View style={styles.row}>
                <Text style={[styles.alertTitle, styles.flex]}>
                  {x.dental_drug} + {x.patient_drug}
                </Text>
                <Text style={[styles.pill, { backgroundColor: c.bg, color: c.fg }]}>{cap(x.severity)}</Text>
              </View>
              <Text style={styles.alertBody}>{x.interaction_description}</Text>
              {x.management_tip ? <Text style={[styles.alertBody, { marginTop: 4 }]}>Management: {x.management_tip}</Text> : null}
            </View>
          </View>
        );
      })}

      {drugs && interactions.length === 0 && (drugs.allergyWarnings ?? []).length === 0 && (
        <View style={[styles.alert, { backgroundColor: sevColor("none", colors).soft, borderColor: sevColor("none", colors).bg }]}>
          <Ionicons name="checkmark-circle-outline" size={18} color={colors.success[600]} />
          <Text style={[styles.alertBody, styles.flex]}>
            <Text style={{ fontWeight: "700" }}>No known interactions found. </Text>
            Always verify with current drug references before prescribing.
          </Text>
        </View>
      )}

      {(drugs?.allergies ?? []).length > 0 && (
        <DrugList title="Patient Allergies" items={drugs!.allergies} tone="danger" />
      )}
      <DrugList title="Patient Medications" items={drugs?.patientMedications ?? []} empty="None found in the note" />
      <AddRow value={addPatient} onChange={setAddPatient} onSubmit={() => submit("patient")} placeholder="Add patient medication…" disabled={checking} />
      <DrugList title="Dental Prescriptions" items={drugs?.dentalDrugs ?? []} empty="None found in the note" />
      <AddRow value={addDental} onChange={setAddDental} onSubmit={() => submit("dental")} placeholder="Add prescription…" disabled={checking} />
    </View>
  );
}

function DrugList({ title, items, empty, tone }: { title: string; items: string[]; empty?: string; tone?: "danger" }) {
  const styles = useStyles(stylesFactory);
  return (
    <View style={{ marginTop: 14 }}>
      <Text style={[styles.sectionLabel, tone === "danger" && { color: styles.dangerText.color }]}>{title}</Text>
      {items.length === 0 ? (
        <Text style={styles.muted}>{empty}</Text>
      ) : (
        <View style={styles.chips}>
          {items.map((d) => (
            <Text key={d} style={[styles.chip, tone === "danger" && styles.chipDanger]}>
              {d}
            </Text>
          ))}
        </View>
      )}
    </View>
  );
}

function AddRow({ value, onChange, onSubmit, placeholder, disabled }: { value: string; onChange: (v: string) => void; onSubmit: () => void; placeholder: string; disabled: boolean }) {
  const styles = useStyles(stylesFactory);
  const { colors } = useAppTheme();
  return (
    <View style={[styles.row, { marginTop: 8 }]}>
      <TextInput value={value} onChangeText={onChange} onSubmitEditing={onSubmit} placeholder={placeholder} placeholderTextColor={colors.muted} returnKeyType="done" style={[styles.input, styles.flex]} />
      <Pressable onPress={onSubmit} disabled={disabled || !value.trim()} style={[styles.addBtn, (disabled || !value.trim()) && styles.disabled]} accessibilityRole="button" accessibilityLabel="Add and re-check">
        <Ionicons name="add" size={20} color="#FFFFFF" />
      </Pressable>
    </View>
  );
}

function Check({ on, partial, onPress, label }: { on: boolean; partial?: boolean; onPress: () => void; label: string }) {
  const { colors } = useAppTheme();
  return (
    <Pressable onPress={onPress} hitSlop={8} accessibilityRole="checkbox" accessibilityState={{ checked: partial ? "mixed" : on }} accessibilityLabel={label}>
      <Ionicons name={on ? "checkmark-circle" : partial ? "remove-circle" : "ellipse-outline"} size={22} color={on || partial ? colors.primary : colors.muted} />
    </Pressable>
  );
}

// ------------------------------------------------------------------ helpers

const cap = (s: string) => (s ? s.charAt(0).toUpperCase() + s.slice(1).toLowerCase() : s);

function drugSummary(d: DrugCheck | null) {
  if (!d) return null;
  const count = d.interactions.length + d.allergyWarnings.length;
  const top = d.allergyWarnings.length ? 3 : Math.max(0, ...d.interactions.map((i) => severityRank(i.severity)));
  return { count, severity: top >= 3 ? "major" : top === 2 ? "moderate" : "minor" };
}
function sevColor(s: string, colors: ThemeColors) {
  const r = severityRank(s);
  if (r >= 3) return { bg: colors.error[600], fg: "#FFFFFF", soft: "rgba(220,38,38,0.08)" };
  if (r === 2) return { bg: colors.warning[500], fg: "#FFFFFF", soft: "rgba(245,158,11,0.10)" };
  if (r === 1) return { bg: colors.success[600], fg: "#FFFFFF", soft: "rgba(22,163,74,0.08)" };
  return { bg: colors.success[600], fg: "#FFFFFF", soft: "rgba(22,163,74,0.08)" };
}
const confColor = (c: number, colors: ThemeColors) => (c >= 85 ? colors.success[600] : c >= 60 ? colors.warning[600] : colors.error[600]);

const stylesFactory = (colors: ThemeColors, isDark: boolean) => {
  const field = isDark ? "rgba(255,255,255,0.06)" : "#F4F8F7";
  const accent = isDark ? colors.primaryScale[300] : colors.primary;
  return StyleSheet.create({
    container: { flex: 1, backgroundColor: colors.background },
    flex: { flex: 1 },
    pad: { padding: 16, paddingBottom: 32 },
    row: { flexDirection: "row", alignItems: "center", gap: 8 },
    muted: { fontSize: 13, color: colors.textSecondary },
    card: { backgroundColor: colors.surface, borderRadius: 18, borderWidth: 1, borderColor: colors.border, padding: 14, marginBottom: 14 },
    cardTitle: { fontSize: 14.5, fontWeight: "600", color: colors.text },
    preview: { fontSize: 12.5, color: colors.textSecondary, marginTop: 4 },
    seg: { flexDirection: "row", backgroundColor: isDark ? "rgba(255,255,255,0.06)" : "#E3EFEC", borderRadius: 14, padding: 4, marginBottom: 14 },
    segBtn: { flex: 1, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, paddingVertical: 10, borderRadius: 11 },
    segOn: { backgroundColor: colors.surface, shadowColor: "#000", shadowOpacity: 0.06, shadowRadius: 4, shadowOffset: { width: 0, height: 1 } },
    segText: { fontSize: 13.5, fontWeight: "600", color: colors.textSecondary },
    segTextOn: { color: accent },
    pill: { fontSize: 11.5, fontWeight: "700", color: colors.text, backgroundColor: isDark ? "rgba(255,255,255,0.1)" : "#DCEAE6", paddingHorizontal: 7, paddingVertical: 2, borderRadius: 8, overflow: "hidden" },
    disclose: { flexDirection: "row", alignItems: "center", gap: 6, alignSelf: "flex-start", borderWidth: 1, borderColor: colors.border, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 8 },
    discloseText: { fontSize: 13.5, fontWeight: "600", color: accent },
    loading: { alignItems: "center", paddingVertical: 32, gap: 6 },
    loadingTitle: { fontSize: 14.5, fontWeight: "600", color: colors.text, marginTop: 6 },
    planHead: { flexDirection: "row", alignItems: "center", gap: 10, marginBottom: 10 },
    h2: { fontSize: 18, fontWeight: "700", color: colors.text },
    link: { fontSize: 13, fontWeight: "600", color: accent },
    outlineBtn: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, borderWidth: 1, borderColor: colors.border, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 8, backgroundColor: colors.surface },
    outlineText: { fontSize: 13, fontWeight: "600", color: colors.text },
    group: { borderWidth: 1, borderColor: colors.border, borderRadius: 14, marginBottom: 10, overflow: "hidden" },
    groupHead: { flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 10, paddingVertical: 10, backgroundColor: field },
    groupTitle: { fontSize: 14.5, fontWeight: "600", color: colors.text },
    groupCount: { fontSize: 12, color: colors.textSecondary, fontWeight: "600" },
    proc: { flexDirection: "row", alignItems: "flex-start", gap: 10, padding: 12, borderTopWidth: 1, borderTopColor: colors.border },
    procTitleRow: { flexDirection: "row", alignItems: "center", flexWrap: "wrap", gap: 6 },
    toothChip: { fontSize: 12, fontWeight: "700", color: colors.text, backgroundColor: isDark ? "rgba(255,255,255,0.1)" : "#E6EFEC", paddingHorizontal: 7, paddingVertical: 2, borderRadius: 7, overflow: "hidden" },
    procTitle: { fontSize: 14.5, fontWeight: "500", color: colors.text, flexShrink: 1 },
    line2: { flexDirection: "row", alignItems: "center", flexWrap: "wrap", gap: 10, marginTop: 6 },
    codePill: { flexDirection: "row", alignItems: "center", gap: 3, backgroundColor: colors.primary, borderRadius: 8, paddingHorizontal: 8, paddingVertical: 3 },
    codePillText: { fontSize: 12.5, fontWeight: "700", color: "#FFFFFF", fontVariant: ["tabular-nums"] },
    noCode: { fontSize: 12.5, color: colors.textSecondary, fontStyle: "italic" },
    conf: { flexDirection: "row", alignItems: "center", gap: 3 },
    confText: { fontSize: 12.5, fontWeight: "600" },
    desc: { fontSize: 12.5, color: colors.textSecondary, marginTop: 4, lineHeight: 17 },
    acts: { gap: 14, paddingTop: 2 },
    addProc: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, borderWidth: 1, borderStyle: "dashed", borderColor: colors.border, borderRadius: 12, paddingVertical: 14, marginTop: 2 },
    footRow: { flexDirection: "row", alignItems: "center", gap: 10, marginTop: 14 },
    primaryBtn: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, backgroundColor: colors.primary, borderRadius: 12, paddingVertical: 13, paddingHorizontal: 14, marginTop: 12 },
    primaryText: { fontSize: 14.5, fontWeight: "700", color: "#FFFFFF" },
    disabled: { opacity: 0.5 },
    legal: { flexDirection: "row", gap: 8, marginTop: 14, padding: 12, borderRadius: 12, borderWidth: 1, borderColor: isDark ? "rgba(220,38,38,0.4)" : "#FCA5A5", backgroundColor: isDark ? "rgba(220,38,38,0.1)" : "#FEF2F2" },
    legalText: { flex: 1, fontSize: 11.5, lineHeight: 16, color: colors.error[600] },
    bottomBar: { flexDirection: "row", gap: 10, paddingHorizontal: 16, paddingTop: 10, paddingBottom: 14, borderTopWidth: 1, borderTopColor: colors.border, backgroundColor: colors.background },
    barBtn: { flex: 1, paddingVertical: 13 },
    alert: { flexDirection: "row", gap: 10, padding: 12, borderRadius: 12, borderWidth: 1, marginBottom: 8 },
    alertTitle: { fontSize: 14, fontWeight: "700", color: colors.text },
    alertBody: { fontSize: 13, color: colors.text, lineHeight: 18, marginTop: 2 },
    sectionLabel: { fontSize: 12, fontWeight: "700", letterSpacing: 0.5, textTransform: "uppercase", color: colors.textSecondary, marginBottom: 6 },
    dangerText: { color: colors.error[600] },
    chips: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
    chip: { fontSize: 13, color: colors.text, backgroundColor: field, borderWidth: 1, borderColor: colors.border, paddingHorizontal: 10, paddingVertical: 5, borderRadius: 10, overflow: "hidden" },
    chipDanger: { color: colors.error[600], borderColor: isDark ? "rgba(220,38,38,0.4)" : "#FCA5A5", backgroundColor: isDark ? "rgba(220,38,38,0.1)" : "#FEF2F2" },
    label: { fontSize: 13.5, fontWeight: "600", color: colors.text, marginBottom: 6 },
    input: { borderWidth: 1, borderColor: colors.border, backgroundColor: field, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 11, fontSize: 15, color: colors.text },
    addBtn: { width: 44, height: 44, borderRadius: 12, backgroundColor: colors.primary, alignItems: "center", justifyContent: "center" },
  });
};
