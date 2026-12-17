import React, { useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Keyboard,
  KeyboardAvoidingView,
  Linking,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { ThemeColors, useAppTheme, useStyles } from "../theme";
import { ScreenHeader } from "../components/ScreenHeader";
import { OptionSheet } from "../components/BottomSheet";
import { MarkdownText } from "../components/MarkdownText";
import * as Clipboard from "expo-clipboard";
import { formatClinicalJsonToNote } from "../clinical/formatClinicalJson";
import type { ClinicalJson, ToothSystem } from "../clinical/types";
import { logPhiAccess } from "../services/history";
import { useFocusEffect, useNavigation } from "@react-navigation/native";
import { PatientSheet } from "../components/PatientSheet";
import { ToothChart } from "../components/ToothChart";
import { CdtCodesPanel } from "../components/CdtCodesPanel";
import { extractToothFindings } from "../clinical/formatClinicalJson";
import { useWorkflow, workflow } from "../clinical/workflow";
import { atNoteLimit, dashboardService, type Patient, type UsageStatus } from "../services/dashboard";
import { isNoteLimitError } from "../services/api";
import { ENV } from "../config/env";
import {
  DEFAULT_GUIDES,
  GuidePanelState,
  NOTE_TEMPLATES,
  NoteTemplate,
  notesService,
  RecordingGuide,
} from "../services/notes";

const NONE = "__none__";

export function NotesScreen() {
  const styles = useStyles(stylesFactory);
  const { colors } = useAppTheme();
  const navigation = useNavigation<any>();
  const wf = useWorkflow();
  const [chartOpen, setChartOpen] = useState(false);

  const [patients, setPatients] = useState<Patient[] | null>(null);
  const [patientsError, setPatientsError] = useState("");
  const [patientId, setPatientId] = useState<string | null>(null);
  const [template, setTemplate] = useState<NoteTemplate>("SOAP");
  const [guides, setGuides] = useState<RecordingGuide[]>(DEFAULT_GUIDES);
  const [guideId, setGuideId] = useState<string | null>(null);
  const [panel, setPanel] = useState<GuidePanelState>("open");
  const [ambient, setAmbient] = useState(false);
  const [text, setText] = useState("");
  const [sheet, setSheet] = useState<null | "patient" | "template" | "guide">(
    null,
  );
  const [tab, setTab] = useState<"dictation" | "ai">("dictation");
  const [toothSystem, setToothSystem] = useState<ToothSystem>("FDI");
  /** Generated note; the AI Note tab unlocks only once it has also been saved (noteId set). */
  const [formattedNote, setFormattedNote] = useState<string | null>(null);
  const [clinicalJson, setClinicalJson] = useState<ClinicalJson | null>(null);
  const [noteId, setNoteId] = useState<string | null>(null);
  /** Dictation / template / patient that produced the current note, to detect "needs re-format". */
  const [formattedFrom, setFormattedFrom] = useState<string | null>(null);
  const [busy, setBusy] = useState<null | "formatting" | "saving">(null);
  const [saveError, setSaveError] = useState("");
  const [lockHint, setLockHint] = useState(false);
  const aiLocked = !noteId || !formattedNote;
  useEffect(() => {
    if (!lockHint) return;
    const t = setTimeout(() => setLockHint(false), 4000);
    return () => clearTimeout(t);
  }, [lockHint]);

  const [patientsLoading, setPatientsLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  /** Keeps the current list on a failed refresh; only an empty first load shows the error. */
  const loadPatients = () => {
    setPatientsError("");
    setPatientsLoading(true);
    return notesService
      .listPatients()
      .then(setPatients)
      .catch((e) => {
        setPatients((prev) => prev ?? []);
        setPatientsError(e?.message ?? "Couldn't load patients");
      })
      .finally(() => setPatientsLoading(false));
  };
  const addPatient = (p: Patient) =>
    setPatients((prev) => [...(prev ?? []).filter((x) => x.id !== p.id), p].sort((a, b) => a.name.localeCompare(b.name)));

  // Pull to refresh: patients (e.g. added on the web) and profile preferences.
  const onRefresh = async () => {
    setRefreshing(true);
    await Promise.all([
      loadPatients(),
      notesService
        .loadPreferences()
        .then((prefs) => {
          setGuides(prefs.guides);
          setToothSystem(prefs.toothSystem);
        })
        .catch(() => undefined),
    ]);
    setRefreshing(false);
  };

  // Note quota: check before dictating (API answers 3.5); save-clinical-note refuses at the limit.
  const [usage, setUsage] = useState<UsageStatus | null>(null);
  const loadUsage = () => dashboardService.usage().then(setUsage).catch(() => undefined);
  const limitReached = atNoteLimit(usage);
  const openBuyMore = () => Linking.openURL(`${ENV.webAppUrl}/dashboard`);
  const showLimitAlert = () =>
    Alert.alert(
      "Monthly note limit reached",
      "You've used all the notes in your plan this month. You can buy more on dental.nurvivo.ai.",
      [
        { text: "Not now", style: "cancel" },
        { text: "Buy More", onPress: openBuyMore },
      ],
    );

  // Refetch patients and usage whenever the Notes tab comes back into view.
  useFocusEffect(
    React.useCallback(() => {
      void loadPatients();
      void loadUsage();
    }, []),
  );

  // Draft auto-save while dictating (every ~30 s), so the work survives and the final save is retry-safe.
  const [draftId, setDraftId] = useState<string | null>(null);
  const draftRef = React.useRef({
    id: null as string | null,
    key: "",
    timer: null as ReturnType<typeof setTimeout> | null,
    latest: { dictation: "", template: "SOAP" as NoteTemplate, patientId: null as string | null, noteId: null as string | null },
  });
  draftRef.current.id = draftId;
  draftRef.current.latest = { dictation: text.trim(), template, patientId, noteId };

  useEffect(() => {
    notesService
      .getGuidePanel()
      .then(setPanel)
      .catch(() => undefined);
    Promise.all([
      notesService
        .loadPreferences()
        .catch(() => ({ guides: DEFAULT_GUIDES, toothSystem: "FDI" as ToothSystem })),
      notesService.getSelectedGuideId().catch(() => null),
    ]).then(([prefs, saved]) => {
      const list = prefs.guides;
      setGuides(list);
      setToothSystem(prefs.toothSystem);
      // Keep a saved choice if it still exists; otherwise default to the SOAP guide.
      const fallback = list.find((g) => /soap/i.test(g.name))?.id ?? null;
      setGuideId(
        saved && list.some((g) => g.id === saved)
          ? saved
          : saved === NONE
            ? null
            : fallback,
      );
    });
  }, []);

  const patient = useMemo(
    () => patients?.find((p) => p.id === patientId) ?? null,
    [patients, patientId],
  );
  const guide = guides.find((g) => g.id === guideId) ?? null;
  const templateLabel = NOTE_TEMPLATES.find((t) => t.value === template)!.label;
  const hasText = text.trim().length > 0;

  const changePanel = (s: GuidePanelState) => {
    setPanel(s);
    void notesService.setGuidePanel(s);
  };
  const chooseGuide = (id: string) => {
    const next = id === NONE ? null : id;
    setGuideId(next);
    void notesService.setSelectedGuideId(next ?? NONE);
  };

  const sourceKey = `${template}|${text.trim()}`;
  const needsReformat = !!formattedNote && formattedFrom !== sourceKey;

  /** Saves (create, then update in place) and unlocks the AI Note tab. */
  const persist = async (note: string, json: ClinicalJson | null, existingId: string | null) => {
    setBusy("saving");
    setSaveError("");
    try {
      const id = await notesService.saveNote(
        { transcription: text.trim(), formattedNote: note, template, clinicalJson: json, patientId },
        existingId,
        draftRef.current.id,
      );
      setNoteId(id);
      setDraftId(null);
      setTab("ai");
      if (!existingId) void loadUsage();
    } catch (e: any) {
      if (isNoteLimitError(e)) {
        setSaveError("Monthly note limit reached. Buy more notes to save this one.");
        void loadUsage();
        showLimitAlert();
        return;
      }
      setSaveError(e?.message ?? "The note couldn't be saved.");
    } finally {
      setBusy(null);
    }
  };

  const format = async () => {
    if (!hasText || busy) return;
    if (!noteId && limitReached) return showLimitAlert();
    if (signed) return Alert.alert("Note is signed", "Signed notes can't be re-formatted. Start a new note instead.");
    Keyboard.dismiss();
    setBusy("formatting");
    setSaveError("");
    try {
      const r = await notesService.formatNote(text.trim(), template, toothSystem);
      setFormattedNote(r.formattedNote);
      setClinicalJson(r.clinicalJson);
      setFormattedFrom(sourceKey);
      await persist(r.formattedNote, r.clinicalJson, noteId);
    } catch (e: any) {
      setBusy(null);
      Alert.alert("Couldn't format the note", e?.message ?? "Please try again.");
    }
  };

  /** Switching template after formatting re-renders locally from the clinical JSON (no API call), like the web. */
  const changeTemplate = (t: NoteTemplate) => {
    if (signed) return;
    setTemplate(t);
    if (formattedNote && clinicalJson && noteId && !needsReformat) {
      const note = formatClinicalJsonToNote(clinicalJson, t, toothSystem);
      setFormattedNote(note);
      setFormattedFrom(`${t}|${text.trim()}`);
      setBusy("saving");
      notesService
        .saveNote({ transcription: text.trim(), formattedNote: note, template: t, clinicalJson, patientId }, noteId)
        .catch((e) => setSaveError(e?.message ?? "The note couldn't be saved."))
        .finally(() => setBusy(null));
    }
  };

  const clearNote = () => {
    setText("");
    setPatientId(null);
    setFormattedNote(null);
    setClinicalJson(null);
    setNoteId(null);
    setFormattedFrom(null);
    setDraftId(null);
    setSigned(null);
    setSaveError("");
    setChartOpen(false);
    setTab("dictation");
  };

  // Share the saved note with Treatment Planning (web keeps both steps in one page's state).
  useEffect(() => {
    if (noteId && formattedNote) {
      workflow.startNote({ noteId, formattedNote, clinicalJson, template, toothSystem });
    }
  }, [noteId, formattedNote, clinicalJson, template, toothSystem]);

  // Save & Finish on Treatment Planning clears this screen for the next patient.
  const finishedSeen = React.useRef(wf.finishedNonce);
  useEffect(() => {
    if (wf.finishedNonce !== finishedSeen.current) {
      finishedSeen.current = wf.finishedNonce;
      clearNote();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [wf.finishedNonce]);

  useEffect(() => {
    const d = draftRef.current;
    const dictation = text.trim();
    if (noteId || !dictation) return; // finalised notes are updated in place, not as drafts
    const key = JSON.stringify([dictation, template, patientId]);
    if (key === d.key || d.timer) return;
    d.timer = setTimeout(() => {
      d.timer = null;
      const l = d.latest; // whatever is on screen now, not when the timer started
      if (l.noteId || !l.dictation) return;
      d.key = JSON.stringify([l.dictation, l.template, l.patientId]);
      notesService
        .saveDraft({ id: d.id, transcription: l.dictation, template: l.template, patientId: l.patientId })
        .then((id) => setDraftId(id))
        .catch(() => (d.key = "")); // try again on the next change
    }, 30_000);
  }, [text, template, patientId, noteId]);
  useEffect(() => () => {
    if (draftRef.current.timer) clearTimeout(draftRef.current.timer);
  }, []);

  const findings = useMemo(() => extractToothFindings(clinicalJson), [clinicalJson]);

  const startNew = () => {
    const reset = () => {
      clearNote();
      workflow.reset();
    };
    Alert.alert("Start a new note?", "This note is saved in History. The screen will be cleared for a new one.", [
      { text: "Cancel", style: "cancel" },
      { text: "New Note", onPress: reset },
    ]);
  };

  // Signed notes aren't locked on the server yet, so the app locks editing itself (API answers 3.7).
  const [signed, setSigned] = useState<{ at: string; by: string } | null>(null);
  const [signing, setSigning] = useState(false);
  const signNote = () => {
    if (!noteId || signed) return;
    Alert.alert("Sign this note?", "Signing confirms the note is complete. You won't be able to re-format or change it in the app afterwards.", [
      { text: "Cancel", style: "cancel" },
      {
        text: "Sign Note",
        onPress: async () => {
          setSigning(true);
          try {
            const r = await notesService.signNote(noteId);
            setSigned({ at: r.signedAt, by: r.signedByName });
          } catch (e: any) {
            Alert.alert("Couldn't sign the note", e?.message ?? "Please try again.");
          } finally {
            setSigning(false);
          }
        },
      },
    ]);
  };

  const copyNote = async () => {
    if (!formattedNote) return;
    await Clipboard.setStringAsync(formattedNote);
    if (noteId) void logPhiAccess("export", "clinical_note", [noteId]);
    Alert.alert("Copied", "The note was copied to the clipboard.");
  };

  // Recording (transcribe-audio) is wired next.
  const notYet = (what: string) =>
    Alert.alert(
      what,
      "This step is being connected to the Nurvivo API in the next update.",
    );

  return (
    <SafeAreaView style={styles.container} edges={["top"]}>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <ScrollView
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.primary} />}
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="interactive"
        >
          <ScreenHeader
            title="Notes"
            subtitle="Dictate, format and save clinical notes"
          />

          <View style={styles.seg} accessibilityRole="tablist">
            {(
              [
                ["dictation", "Dictation", "mic-outline"],
                ["ai", "AI Note", "sparkles-outline"],
              ] as const
            ).map(([key, label, icon]) => {
              const on = tab === key;
              const locked = key === "ai" && aiLocked;
              return (
                <Pressable
                  key={key}
                  onPress={() => {
                    if (locked) {
                      setLockHint(true);
                      return;
                    }
                    setLockHint(false);
                    setTab(key);
                  }}
                  style={[styles.segBtn, on && styles.segOn, locked && styles.segLocked]}
                  accessibilityRole="tab"
                  accessibilityState={{ selected: on, disabled: locked }}
                  accessibilityHint={locked ? "Available after your note is formatted and saved" : undefined}
                >
                  <Ionicons
                    name={locked ? "lock-closed-outline" : icon}
                    size={16}
                    color={on ? styles.segTextOn.color : colors.textSecondary}
                  />
                  <Text style={[styles.segText, on && styles.segTextOn]}>
                    {label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
          {limitReached && !noteId ? (
            <Pressable onPress={openBuyMore} style={styles.limitBanner} accessibilityRole="link">
              <Ionicons name="alert-circle-outline" size={18} color={colors.warning[600]} />
              <Text style={styles.limitText}>
                You've reached your monthly note limit. Notes can't be saved until you buy more on dental.nurvivo.ai.
              </Text>
              <Ionicons name="open-outline" size={16} color={colors.textSecondary} />
            </Pressable>
          ) : null}
          {lockHint && aiLocked ? (
            <View style={styles.lockHint} accessibilityLiveRegion="polite">
              <Ionicons name="lock-closed-outline" size={14} color={colors.textSecondary} />
              <Text style={styles.lockHintText}>
                The AI Note unlocks once your dictation is formatted to {template} and saved.
              </Text>
            </View>
          ) : null}

          {/* ---------------- Raw Dictation */}
          {tab === "dictation" && (
            <View style={styles.card}>
              <View style={styles.cardHead}>
                <View style={styles.cardIcon}>
                  <Ionicons
                    name="mic-outline"
                    size={18}
                    color={colors.primary}
                  />
                </View>
                <View style={styles.flex}>
                  <Text style={styles.cardTitle}>Raw Dictation</Text>
                  <Text style={styles.cardSub}>
                    Select a patient or start recording
                  </Text>
                </View>
              </View>

              <Text style={styles.label}>
                Patient <Text style={styles.optional}>(Optional)</Text>
              </Text>
              <Select
                onPress={() => setSheet("patient")}
                placeholder={
                  patients === null
                    ? "Loading patients…"
                    : "No patient selected"
                }
                value={patient?.name}
                leading={
                  patient ? (
                    <View style={styles.initial}>
                      <Text style={styles.initialText}>
                        {patient.name.charAt(0).toUpperCase()}
                      </Text>
                    </View>
                  ) : null
                }
              />
              {patientsError ? (
                <Pressable onPress={loadPatients} accessibilityRole="button">
                  <Text style={styles.errorText}>
                    {patientsError}. Tap to retry.
                  </Text>
                </Pressable>
              ) : null}

              <Text style={styles.label}>Note Template</Text>
              <Select
                onPress={() => (signed ? undefined : setSheet("template"))}
                value={templateLabel}
              />

              {/* ---------------- Recording guide */}
              {panel === "dismissed" ? (
                <Pressable
                  onPress={() => changePanel("open")}
                  style={styles.showGuide}
                  accessibilityRole="button"
                >
                  <Ionicons name="bulb-outline" size={16} color={colors.text} />
                  <Text style={styles.showGuideText}>Show Recording Guide</Text>
                </Pressable>
              ) : (
                <View style={styles.guide}>
                  <View style={styles.guideHead}>
                    <Pressable
                      onPress={() =>
                        changePanel(panel === "open" ? "collapsed" : "open")
                      }
                      style={styles.guideToggle}
                      accessibilityRole="button"
                      accessibilityState={{ expanded: panel === "open" }}
                    >
                      <Ionicons
                        name="bulb-outline"
                        size={17}
                        color={colors.primary}
                      />
                      <Text style={styles.guideTitle}>Recording Guide</Text>
                      <Ionicons
                        name={panel === "open" ? "chevron-up" : "chevron-down"}
                        size={16}
                        color={colors.textSecondary}
                      />
                    </Pressable>
                    <Pressable
                      onPress={() => changePanel("dismissed")}
                      hitSlop={10}
                      accessibilityRole="button"
                      accessibilityLabel="Hide recording guide"
                    >
                      <Ionicons
                        name="close"
                        size={20}
                        color={colors.textSecondary}
                      />
                    </Pressable>
                  </View>
                  {panel === "open" && (
                    <>
                      <Text style={styles.guideHint}>
                        Select a recording guide template to display prompts for
                        your clinical notes:
                      </Text>
                      <Select
                        onPress={() => setSheet("guide")}
                        value={guide?.name}
                        placeholder="No template selected"
                        compact
                      />
                      {guide ? (
                        <View style={styles.guideBody}>
                          <Text style={styles.guideName}>{guide.name}</Text>
                          <Text style={styles.guideText}>
                            {guide.guidelines}
                          </Text>
                        </View>
                      ) : null}
                    </>
                  )}
                </View>
              )}

              <Pressable
                onPress={() => setAmbient((a) => !a)}
                style={styles.checkRow}
                accessibilityRole="checkbox"
                accessibilityState={{ checked: ambient }}
              >
                <Ionicons
                  name={ambient ? "checkbox" : "square-outline"}
                  size={22}
                  color={ambient ? colors.primary : colors.textSecondary}
                />
                <Text style={styles.checkText}>
                  Ambient Mode{" "}
                  <Text style={styles.optional}>
                    (continuous — tap End Appointment to finish)
                  </Text>
                </Text>
              </Pressable>

              <Text style={styles.label}>Clinical Notes</Text>
              <TextInput
                value={text}
                onChangeText={setText}
                multiline
                placeholder="Type, paste, or use the microphone to record your clinical notes..."
                placeholderTextColor={colors.muted}
                style={styles.textarea}
                textAlignVertical="top"
                accessibilityLabel="Clinical notes"
              />

              <View style={styles.actions}>
                <Pressable
                  onPress={() => notYet("Recording")}
                  style={({ pressed }) => [
                    styles.actionBtn,
                    pressed && styles.pressed,
                  ]}
                  accessibilityRole="button"
                >
                  <Ionicons name="mic-outline" size={18} color={colors.text} />
                  <Text style={styles.actionText}>Start Recording</Text>
                </Pressable>
                <Pressable
                  onPress={format}
                  disabled={!hasText || !!busy}
                  style={({ pressed }) => [
                    styles.actionBtn,
                    hasText && styles.actionPrimary,
                    (!hasText || !!busy) && styles.disabled,
                    pressed && styles.pressed,
                  ]}
                  accessibilityRole="button"
                  accessibilityState={{ disabled: !hasText || !!busy, busy: !!busy }}
                >
                  {busy ? (
                    <ActivityIndicator color="#FFFFFF" size="small" />
                  ) : (
                    <Ionicons
                      name={formattedNote ? "refresh" : "document-text-outline"}
                      size={18}
                      color={hasText ? "#FFFFFF" : colors.muted}
                    />
                  )}
                  <Text
                    style={[styles.actionText, hasText ? styles.actionPrimaryText : styles.disabledText]}
                    numberOfLines={1}
                  >
                    {busy === "formatting"
                      ? "Formatting…"
                      : busy === "saving"
                        ? "Saving…"
                        : formattedNote
                          ? `Re-format to ${template}`
                          : `Format to ${template}`}
                  </Text>
                </Pressable>
              </View>
              {busy === "formatting" ? (
                <Text style={styles.status}>Extracting clinical data and generating your {template} note…</Text>
              ) : saveError ? (
                <Pressable
                  onPress={() => formattedNote && persist(formattedNote, clinicalJson, noteId)}
                  style={styles.errorBox}
                  accessibilityRole="button"
                >
                  <Ionicons name="alert-circle-outline" size={18} color={colors.error[600]} />
                  <Text style={styles.errorBoxText}>{saveError} Tap to retry saving.</Text>
                </Pressable>
              ) : needsReformat ? (
                <Text style={styles.status}>Dictation or template changed. Re-format to update the saved note.</Text>
              ) : null}
            </View>
          )}

          {/* ---------------- AI note */}
          {tab === "ai" && (
            <View style={styles.card}>
              <View style={styles.cardHead}>
                <View style={styles.cardIcon}>
                  <Ionicons
                    name="sparkles-outline"
                    size={18}
                    color={colors.primary}
                  />
                </View>
                <View style={styles.flex}>
                  <Text style={styles.cardTitle}>Nurvivo AI Note</Text>
                  <Text style={styles.cardSub}>Powered by Progranza</Text>
                </View>
              </View>
              <View style={styles.noteMeta}>
                <Pressable
                  onPress={() => setSheet("template")}
                  disabled={!!signed}
                  style={styles.tplChip}
                  accessibilityRole="button"
                  accessibilityLabel={`Template ${templateLabel}. Change template`}
                >
                  <Text style={styles.tplChipText}>{templateLabel}</Text>
                  <Ionicons name="chevron-down" size={14} color={styles.tplChipText.color} />
                </Pressable>
                {patient ? <Text style={styles.metaText} numberOfLines={1}>{patient.name}</Text> : null}
                <View style={styles.flex} />
                {busy === "saving" ? (
                  <View style={styles.savedChip}>
                    <ActivityIndicator size="small" color={colors.textSecondary} />
                    <Text style={styles.metaText}>Saving</Text>
                  </View>
                ) : noteId && !saveError ? (
                  <View style={styles.savedChip} accessibilityLabel="Saved to History">
                    <Ionicons name="checkmark-circle" size={15} color={colors.success[600]} />
                    <Text style={[styles.metaText, { color: colors.success[600] }]}>Saved</Text>
                  </View>
                ) : null}
              </View>
              {saveError ? (
                <Pressable
                  onPress={() => formattedNote && persist(formattedNote, clinicalJson, noteId)}
                  style={styles.errorBox}
                  accessibilityRole="button"
                >
                  <Ionicons name="alert-circle-outline" size={18} color={colors.error[600]} />
                  <Text style={styles.errorBoxText}>{saveError} Tap to retry saving.</Text>
                </Pressable>
              ) : null}
              {signed ? (
                <Text style={styles.signedLine}>
                  Signed{signed.by ? ` by ${signed.by}` : ""} · {new Date(signed.at).toLocaleDateString()}
                </Text>
              ) : null}
              <View style={styles.noteBody}>
                <MarkdownText text={formattedNote ?? ""} />
              </View>

              {findings.length > 0 && (
                <View style={{ marginTop: 12 }}>
                  <Pressable
                    onPress={() => setChartOpen(!chartOpen)}
                    style={styles.disclose}
                    accessibilityRole="button"
                    accessibilityState={{ expanded: chartOpen }}
                  >
                    <Ionicons name={chartOpen ? "chevron-up" : "chevron-down"} size={16} color={styles.tplChipText.color} />
                    <Text style={styles.discloseText}>
                      {chartOpen ? "Hide" : "Show"} Tooth Chart ({findings.length} findings)
                    </Text>
                  </Pressable>
                  {chartOpen && (
                    <View style={{ marginTop: 8 }}>
                      <ToothChart findings={findings} toothSystem={toothSystem} />
                    </View>
                  )}
                </View>
              )}

              <View style={styles.perio}>
                <View style={styles.flex}>
                  <Text style={styles.perioTitle}>Voice Perio Entry</Text>
                  <Text style={styles.perioSub}>Say: "Tooth 21, 3-4-3, 2-3-2" for each tooth</Text>
                </View>
                <Pressable
                  onPress={() => notYet("Record Perio")}
                  style={({ pressed }) => [styles.smallBtn, pressed && styles.pressed]}
                  accessibilityRole="button"
                >
                  <Ionicons name="mic-outline" size={15} color={colors.text} />
                  <Text style={styles.smallBtnText}>Record Perio</Text>
                </Pressable>
              </View>

              <CdtCodesPanel
                clinicalJson={clinicalJson}
                noteId={noteId}
                codes={wf.noteId === noteId ? wf.suggestedCodes : []}
                onCodesChange={(c) => workflow.set({ suggestedCodes: c })}
              />

              <View style={styles.actions}>
                <Pressable onPress={copyNote} style={({ pressed }) => [styles.actionBtn, pressed && styles.pressed]} accessibilityRole="button">
                  <Ionicons name="copy-outline" size={18} color={colors.text} />
                  <Text style={styles.actionText}>Copy</Text>
                </Pressable>
                <Pressable
                  onPress={signNote}
                  disabled={!!signed || signing || !!busy || needsReformat}
                  style={({ pressed }) => [styles.actionBtn, !signed && styles.actionPrimary, (signing || !!busy || needsReformat) && styles.disabled, pressed && styles.pressed]}
                  accessibilityRole="button"
                  accessibilityState={{ disabled: !!signed, busy: signing }}
                >
                  {signing ? (
                    <ActivityIndicator size="small" color="#FFFFFF" />
                  ) : (
                    <Ionicons name={signed ? "checkmark-done" : "create-outline"} size={18} color={signed ? colors.success[600] : "#FFFFFF"} />
                  )}
                  <Text style={[styles.actionText, !signed && styles.actionPrimaryText]} numberOfLines={1}>
                    {signed ? "Signed" : "Sign Note"}
                  </Text>
                </Pressable>
                <Pressable onPress={startNew} style={({ pressed }) => [styles.actionBtn, pressed && styles.pressed]} accessibilityRole="button">
                  <Ionicons name="add" size={18} color={colors.text} />
                  <Text style={styles.actionText}>New Note</Text>
                </Pressable>
              </View>
              <Pressable
                onPress={() => navigation.navigate("TreatmentPlanning")}
                disabled={!!busy || needsReformat}
                style={({ pressed }) => [styles.continueBtn, (!!busy || needsReformat) && styles.disabled, pressed && styles.pressed]}
                accessibilityRole="button"
                accessibilityHint="Opens the treatment plan and drug interaction check for this note"
              >
                <Text style={styles.continueText}>Continue to Treatment Planning & Drug Interactions</Text>
                <Ionicons name="arrow-forward" size={17} color="#FFFFFF" />
              </Pressable>
            </View>
          )}
        </ScrollView>
      </KeyboardAvoidingView>

      <PatientSheet
        visible={sheet === "patient"}
        patients={patients}
        selectedId={patientId}
        loading={patientsLoading}
        onSelect={setPatientId}
        onAdded={addPatient}
        onRefresh={() => void loadPatients()}
        onClose={() => setSheet(null)}
      />
      <OptionSheet
        visible={sheet === "template"}
        title="Note Template"
        selected={template}
        options={NOTE_TEMPLATES}
        onSelect={(v) => changeTemplate(v as NoteTemplate)}
        onClose={() => setSheet(null)}
      />
      <OptionSheet
        visible={sheet === "guide"}
        title="Recording Guide"
        selected={guideId ?? NONE}
        options={[
          { value: NONE, label: "No template selected" },
          ...guides.map((g) => ({ value: g.id, label: g.name })),
        ]}
        onSelect={chooseGuide}
        onClose={() => setSheet(null)}
      />
    </SafeAreaView>
  );
}

function Select({
  value,
  placeholder,
  onPress,
  leading,
  compact,
}: {
  value?: string;
  placeholder?: string;
  onPress: () => void;
  leading?: React.ReactNode;
  compact?: boolean;
}) {
  const styles = useStyles(stylesFactory);
  const { colors } = useAppTheme();
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [
        styles.select,
        compact && styles.selectCompact,
        pressed && styles.pressed,
      ]}
      accessibilityRole="button"
      accessibilityValue={{ text: value ?? placeholder }}
    >
      {leading}
      <Text
        style={[styles.selectText, !value && styles.selectPlaceholder]}
        numberOfLines={1}
      >
        {value ?? placeholder}
      </Text>
      <Ionicons name="chevron-down" size={18} color={colors.textSecondary} />
    </Pressable>
  );
}

const stylesFactory = (colors: ThemeColors, isDark: boolean) => {
  const field = isDark ? colors.surface : colors.mint[50];
  const fieldBorder = isDark ? colors.border : colors.mint[200];
  const tint = isDark ? "rgba(14,124,107,0.2)" : colors.mint[100];
  return StyleSheet.create({
    flex: { flex: 1 },
    container: { flex: 1, backgroundColor: colors.background },
    content: { padding: 16, paddingBottom: 40, gap: 14 },
    seg: {
      flexDirection: "row",
      borderRadius: 12,
      padding: 3,
      backgroundColor: isDark ? colors.surface : colors.mint[100],
    },
    segBtn: {
      flex: 1,
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      gap: 6,
      paddingVertical: 9,
      borderRadius: 10,
    },
    segOn: {
      backgroundColor: isDark ? colors.border : "#FFFFFF",
      shadowColor: "#102822",
      shadowOpacity: 0.12,
      shadowRadius: 3,
      shadowOffset: { width: 0, height: 1 },
      elevation: 1,
    },
    segText: { fontSize: 14, fontWeight: "600", color: colors.textSecondary },
    segLocked: { opacity: 0.55 },
    lockHint: { flexDirection: "row", alignItems: "center", gap: 6, marginTop: -6, paddingHorizontal: 4 },
    lockHintText: { flex: 1, fontSize: 13, color: colors.textSecondary },
    segTextOn: { color: isDark ? colors.primaryScale[300] : colors.primary },
    card: {
      backgroundColor: isDark ? colors.card : colors.surface,
      borderRadius: 18,
      borderWidth: 1,
      borderColor: colors.border,
      padding: 16,
    },
    cardHead: {
      flexDirection: "row",
      alignItems: "center",
      gap: 10,
      marginBottom: 6,
    },
    cardIcon: {
      width: 34,
      height: 34,
      borderRadius: 17,
      alignItems: "center",
      justifyContent: "center",
      backgroundColor: tint,
    },
    cardTitle: { fontSize: 17, fontWeight: "600", color: colors.text },
    cardSub: { fontSize: 12, color: colors.textSecondary, marginTop: 1 },
    label: {
      fontSize: 15,
      fontWeight: "500",
      color: colors.text,
      marginTop: 16,
      marginBottom: 8,
    },
    optional: { fontWeight: "400", color: colors.textSecondary, fontSize: 13 },
    select: {
      flexDirection: "row",
      alignItems: "center",
      gap: 10,
      height: 48,
      paddingHorizontal: 14,
      borderRadius: 12,
      borderWidth: 1,
      borderColor: fieldBorder,
      backgroundColor: field,
    },
    selectCompact: {
      height: 44,
      backgroundColor: isDark ? colors.background : colors.surface,
    },
    selectText: { flex: 1, fontSize: 16, color: colors.text },
    selectPlaceholder: { color: colors.textSecondary },
    initial: {
      width: 22,
      height: 22,
      borderRadius: 11,
      alignItems: "center",
      justifyContent: "center",
      backgroundColor: tint,
    },
    initialText: {
      fontSize: 11,
      fontWeight: "700",
      color: isDark ? colors.primaryScale[300] : colors.primary,
    },
    errorText: { color: colors.error[600], fontSize: 13, marginTop: 6 },
    showGuide: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      gap: 6,
      height: 42,
      marginTop: 14,
      borderRadius: 12,
      backgroundColor: isDark ? colors.surface : colors.mint[100],
    },
    showGuideText: { fontSize: 14, fontWeight: "600", color: colors.text },
    guide: {
      marginTop: 14,
      borderRadius: 14,
      borderWidth: 1,
      borderColor: fieldBorder,
      backgroundColor: field,
      padding: 14,
      gap: 10,
    },
    guideHead: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
    },
    guideToggle: { flexDirection: "row", alignItems: "center", gap: 6 },
    guideTitle: { fontSize: 16, fontWeight: "600", color: colors.text },
    guideHint: { fontSize: 13, color: colors.textSecondary },
    guideBody: {
      borderRadius: 12,
      padding: 12,
      gap: 6,
      backgroundColor: isDark ? colors.background : colors.surface,
      borderWidth: 1,
      borderColor: colors.border,
    },
    guideName: { fontSize: 14, fontWeight: "600", color: colors.text },
    guideText: { fontSize: 13, lineHeight: 20, color: colors.textSecondary },
    checkRow: {
      flexDirection: "row",
      alignItems: "center",
      gap: 10,
      marginTop: 16,
    },
    checkText: { flex: 1, fontSize: 15, color: colors.text },
    textarea: {
      minHeight: 180,
      borderRadius: 12,
      borderWidth: 1,
      borderColor: fieldBorder,
      backgroundColor: field,
      padding: 14,
      paddingTop: 14,
      fontSize: 16,
      lineHeight: 22,
      color: colors.text,
    },
    actions: { flexDirection: "row", gap: 10, marginTop: 16 },
    actionBtn: {
      flex: 1,
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      gap: 6,
      height: 48,
      borderRadius: 12,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: isDark ? colors.surface : colors.surface,
    },
    actionText: { fontSize: 15, fontWeight: "600", color: colors.text },
    actionPrimary: {
      backgroundColor: colors.primary,
      borderColor: colors.primary,
    },
    actionPrimaryText: { color: "#FFFFFF" },
    disabled: { opacity: 0.6 },
    disabledText: { color: colors.muted },
    pressed: { opacity: 0.8 },
    signedLine: { fontSize: 12.5, color: colors.success[600], fontWeight: "600", marginTop: 4 },
    limitBanner: {
      flexDirection: "row",
      alignItems: "center",
      gap: 8,
      padding: 12,
      borderRadius: 12,
      marginBottom: 12,
      borderWidth: 1,
      borderColor: isDark ? "rgba(245,158,11,0.4)" : "#FCD34D",
      backgroundColor: isDark ? "rgba(245,158,11,0.12)" : "#FFFBEB",
    },
    limitText: { flex: 1, fontSize: 13, lineHeight: 18, color: colors.text },
    disclose: { flexDirection: "row", alignItems: "center", gap: 6, alignSelf: "flex-start", paddingVertical: 6 },
    discloseText: { fontSize: 14, fontWeight: "600", color: isDark ? colors.primaryScale[300] : colors.primary },
    perio: {
      flexDirection: "row",
      alignItems: "center",
      gap: 10,
      marginTop: 12,
      padding: 12,
      borderRadius: 14,
      borderWidth: 1,
      borderColor: fieldBorder,
    },
    perioTitle: { fontSize: 14.5, fontWeight: "600", color: colors.text },
    perioSub: { fontSize: 12, color: colors.textSecondary, marginTop: 2 },
    smallBtn: {
      flexDirection: "row",
      alignItems: "center",
      gap: 5,
      borderWidth: 1,
      borderColor: fieldBorder,
      borderRadius: 10,
      paddingHorizontal: 10,
      paddingVertical: 7,
    },
    smallBtnText: { fontSize: 13, fontWeight: "600", color: colors.text },
    continueBtn: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      gap: 8,
      marginTop: 12,
      paddingVertical: 14,
      paddingHorizontal: 14,
      borderRadius: 14,
      backgroundColor: colors.primary,
    },
    continueText: { fontSize: 14.5, fontWeight: "700", color: "#FFFFFF", textAlign: "center", flexShrink: 1 },
    status: { fontSize: 13, color: colors.textSecondary, marginTop: 10, textAlign: "center" },
    errorBox: {
      flexDirection: "row",
      alignItems: "center",
      gap: 8,
      marginTop: 10,
      padding: 12,
      borderRadius: 12,
      backgroundColor: isDark ? "rgba(220,38,38,0.15)" : colors.error[50],
    },
    errorBoxText: { flex: 1, fontSize: 13, color: colors.error[600] },
    noteMeta: { flexDirection: "row", alignItems: "center", gap: 8, marginTop: 8, marginBottom: 4 },
    tplChip: {
      flexDirection: "row",
      alignItems: "center",
      gap: 4,
      paddingHorizontal: 10,
      paddingVertical: 5,
      borderRadius: 8,
      borderWidth: 1,
      borderColor: fieldBorder,
      backgroundColor: field,
    },
    tplChipText: { fontSize: 13, fontWeight: "700", color: isDark ? colors.primaryScale[300] : colors.primary },
    metaText: { fontSize: 13, color: colors.textSecondary, flexShrink: 1 },
    savedChip: { flexDirection: "row", alignItems: "center", gap: 4 },
    noteBody: { marginTop: 8, padding: 14, borderRadius: 12, backgroundColor: field, borderWidth: 1, borderColor: fieldBorder },
    empty: { alignItems: "center", paddingVertical: 36, gap: 8 },
    emptyIcon: {
      width: 60,
      height: 60,
      borderRadius: 16,
      alignItems: "center",
      justifyContent: "center",
      backgroundColor: isDark ? colors.background : colors.mint[50],
      marginBottom: 6,
    },
    emptyTitle: { fontSize: 16, color: colors.textSecondary },
    emptySub: { fontSize: 13, color: colors.muted },
  });
};
