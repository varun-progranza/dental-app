import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  FlatList,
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
import { Ionicons, MaterialCommunityIcons } from "@expo/vector-icons";
import { RouteProp, useNavigation, useRoute } from "@react-navigation/native";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";
import DateTimePicker, { DateTimePickerAndroid } from "@react-native-community/datetimepicker";
import * as Clipboard from "expo-clipboard";
import { ThemeColors, useAppTheme, useStyles } from "../theme";
import { BottomSheet, OptionSheet } from "../components/BottomSheet";
import {
  ClearanceRequest,
  ClinicalNote,
  hasPerioData,
  historyCache,
  historyService,
  logPhiAccess,
  maxDrugSeverity,
  Prescription,
  Severity,
  stripMarkdown,
  TreatmentPlan,
} from "../services/history";
import type { MainTabParamList, RootStackParamList } from "../navigation/AppNavigator";

type Tab = "notes" | "prescriptions" | "advice";
type StatusFilter = "all" | "final" | "draft";
const TEMPLATES = ["SOAP", "DARE", "APIE", "HPI", "COLDSP"];

const fmtDate = (iso: string) =>
  new Date(iso).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
const fmtShort = (d: Date) => d.toLocaleDateString(undefined, { month: "short", day: "numeric" });
const endOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate(), 23, 59, 59, 999);
const inRange = (iso: string, from?: Date, to?: Date) => {
  const t = new Date(iso);
  return (!from || t >= from) && (!to || t <= endOfDay(to));
};

interface LoadState<T> {
  data: T[];
  loading: boolean;
  loaded: boolean;
  error: string;
}
const initial = <T,>(): LoadState<T> => ({ data: [], loading: false, loaded: false, error: "" });

export function HistoryScreen() {
  const styles = useStyles(stylesFactory);
  const { colors } = useAppTheme();
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const params = useRoute<RouteProp<MainTabParamList, "History">>().params;

  const [tab, setTab] = useState<Tab>("notes");
  const [search, setSearch] = useState("");
  const [patient, setPatient] = useState<string>("all");
  const [template, setTemplate] = useState<string>("all");
  const [status, setStatus] = useState<StatusFilter>("all");
  const [from, setFrom] = useState<Date | undefined>();
  const [to, setTo] = useState<Date | undefined>();
  const [sheet, setSheet] = useState<null | "patient" | "template" | "from" | "to">(null);
  const [menuNote, setMenuNote] = useState<ClinicalNote | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const [notes, setNotes] = useState<LoadState<ClinicalNote>>(initial);
  const [plans, setPlans] = useState<Record<string, TreatmentPlan>>({});
  const [rx, setRx] = useState<LoadState<Prescription>>(initial);
  const [advice, setAdvice] = useState<LoadState<ClearanceRequest>>(initial);

  const loadNotes = useCallback(async () => {
    setNotes((s) => ({ ...s, loading: true, error: "" }));
    try {
      const list = await historyService.listNotes();
      historyCache.notes = new Map(list.map((n) => [n.id, n]));
      setNotes({ data: list, loading: false, loaded: true, error: "" });
      void logPhiAccess("view", "clinical_note", list.map((n) => n.id));
      if (list.length) {
        // Plans only decorate the list (🦷 icon, detail tab), so a failure here is non-fatal, as on web.
        historyService
          .listTreatmentPlans()
          .then((all) => {
            const map: Record<string, TreatmentPlan> = {};
            all.forEach((p) => p.clinical_note_id && (map[p.clinical_note_id] = p));
            historyCache.plansByNote = new Map(Object.entries(map));
            setPlans(map);
          })
          .catch((e) => console.warn("Failed to load treatment plans", e));
      }
    } catch (e: any) {
      setNotes((s) => ({ ...s, loading: false, loaded: true, error: e?.message ?? "Failed to load history" }));
    }
  }, []);

  const loadRx = useCallback(async () => {
    setRx((s) => ({ ...s, loading: true, error: "" }));
    try {
      setRx({ data: await historyService.listPrescriptions(), loading: false, loaded: true, error: "" });
    } catch (e: any) {
      setRx((s) => ({ ...s, loading: false, loaded: true, error: e?.message ?? "Failed to load prescriptions" }));
    }
  }, []);

  const loadAdvice = useCallback(async () => {
    setAdvice((s) => ({ ...s, loading: true, error: "" }));
    try {
      const list = await historyService.listClearanceRequests();
      setAdvice({ data: list, loading: false, loaded: true, error: "" });
    } catch (e: any) {
      setAdvice((s) => ({ ...s, loading: false, loaded: true, error: e?.message ?? "Failed to load medical advice" }));
    }
  }, []);

  useEffect(() => {
    void loadNotes();
  }, [loadNotes]);

  // Opened from Dashboard → Recent Patients: show that patient's notes.
  useEffect(() => {
    if (!params?.patientName) return;
    setTab("notes");
    setSearch("");
    setStatus("all");
    setTemplate("all");
    setFrom(undefined);
    setTo(undefined);
    setPatient(params.patientName);
  }, [params?.patientName, params?.nonce]);

  // Other tabs load lazily the first time they are opened, like the web page.
  useEffect(() => {
    if (tab === "prescriptions" && !rx.loaded && !rx.loading) void loadRx();
    if (tab === "advice" && !advice.loaded && !advice.loading) void loadAdvice();
  }, [tab, rx.loaded, rx.loading, advice.loaded, advice.loading, loadRx, loadAdvice]);

  const onRefresh = async () => {
    setRefreshing(true);
    await (tab === "notes" ? loadNotes() : tab === "prescriptions" ? loadRx() : loadAdvice());
    setRefreshing(false);
  };

  // ------------------------------------------------------------ filtering

  const q = search.trim().toLowerCase();
  const draftCount = useMemo(() => notes.data.filter((n) => n.status === "draft").length, [notes.data]);

  const patientNames = useMemo(() => {
    const names =
      tab === "notes"
        ? notes.data.map((n) => n.patient?.name)
        : tab === "prescriptions"
          ? rx.data.map((p) => p.patient?.name)
          : advice.data.map((a) => a.patient_name);
    return Array.from(new Set(names.filter((n): n is string => !!n))).sort((a, b) => a.localeCompare(b));
  }, [tab, notes.data, rx.data, advice.data]);

  const filteredNotes = useMemo(
    () =>
      notes.data.filter(
        (n) =>
          (status === "all" || n.status === status) &&
          (template === "all" || n.template === template) &&
          (patient === "all" || n.patient?.name === patient) &&
          inRange(n.created_at, from, to) &&
          (!q ||
            n.transcription.toLowerCase().includes(q) ||
            !!n.formatted_note?.toLowerCase().includes(q) ||
            !!n.patient?.name?.toLowerCase().includes(q)),
      ),
    [notes.data, status, template, patient, from, to, q],
  );

  const filteredRx = useMemo(
    () =>
      rx.data.filter(
        (p) =>
          (patient === "all" || p.patient?.name === patient) &&
          inRange(p.created_at, from, to) &&
          (!q || p.drug_name.toLowerCase().includes(q) || !!p.patient?.name?.toLowerCase().includes(q)),
      ),
    [rx.data, patient, from, to, q],
  );

  const filteredAdvice = useMemo(
    () =>
      advice.data.filter(
        (a) =>
          (patient === "all" || a.patient_name === patient) &&
          inRange(a.created_at, from, to) &&
          (!q || !!a.patient_name?.toLowerCase().includes(q) || !!a.physician_name?.toLowerCase().includes(q)),
      ),
    [advice.data, patient, from, to, q],
  );

  const filtersActive = patient !== "all" || template !== "all" || status !== "all" || !!from || !!to || !!q;
  const clearFilters = () => {
    setPatient("all");
    setTemplate("all");
    setStatus("all");
    setFrom(undefined);
    setTo(undefined);
    setSearch("");
  };

  const switchTab = (t: Tab) => {
    setTab(t);
    setPatient("all");
  };

  // ------------------------------------------------------------ actions

  const openNote = (n: ClinicalNote) => navigation.navigate("NoteDetail", { noteId: n.id });

  const copyNote = async (n: ClinicalNote) => {
    await Clipboard.setStringAsync(n.formatted_note || n.transcription);
    void logPhiAccess("export", "clinical_note", [n.id]);
    Alert.alert("Copied", "The note was copied to the clipboard.");
  };

  const confirmDelete = (n: ClinicalNote) => {
    Alert.alert(
      n.status === "draft" ? "Delete draft?" : "Delete note?",
      `This permanently deletes the ${n.template} note from ${fmtDate(n.created_at)}${
        n.patient?.name ? ` for ${n.patient.name}` : ""
      }, along with its treatment plan. Linked prescriptions, letters and the recording are kept but unlinked. This can't be undone.`,
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Delete",
          style: "destructive",
          onPress: async () => {
            try {
              await historyService.deleteNote(n.id);
              setNotes((s) => ({ ...s, data: s.data.filter((x) => x.id !== n.id) }));
            } catch (e: any) {
              Alert.alert("Couldn't delete", e?.message ?? "Please try again.");
            }
          },
        },
      ],
    );
  };

  const pickDate = (which: "from" | "to") => {
    const value = (which === "from" ? from : to) ?? new Date();
    const apply = which === "from" ? setFrom : setTo;
    if (Platform.OS === "android") {
      DateTimePickerAndroid.open({
        value,
        mode: "date",
        maximumDate: new Date(),
        onChange: (e, d) => e.type === "set" && d && apply(d),
      });
    } else {
      setSheet(which);
    }
  };

  // ------------------------------------------------------------ render

  const current = tab === "notes" ? notes : tab === "prescriptions" ? rx : advice;
  const rows: any[] = tab === "notes" ? filteredNotes : tab === "prescriptions" ? filteredRx : filteredAdvice;

  const header = (
    <View>
      <Text style={styles.title} accessibilityRole="header">
        History
      </Text>
      <Text style={styles.subtitle}>View and manage your clinical records</Text>

      <View style={styles.tabs}>
        {(
          [
            ["notes", "Notes", "document-text-outline"],
            ["prescriptions", "Prescriptions", "medkit-outline"],
            ["advice", "Medical Advice", "mail-outline"],
          ] as const
        ).map(([key, label, icon]) => {
          const active = tab === key;
          return (
            <Pressable
              key={key}
              onPress={() => switchTab(key)}
              style={[styles.tab, active && styles.tabActive]}
              accessibilityRole="tab"
              accessibilityState={{ selected: active }}
            >
              <Ionicons name={icon} size={15} color={active ? colors.text : colors.textSecondary} />
              <Text style={[styles.tabText, active && styles.tabTextActive]} numberOfLines={1}>
                {label}
              </Text>
            </Pressable>
          );
        })}
      </View>

      <View style={styles.search}>
        <Ionicons name="search" size={18} color={colors.muted} />
        <TextInput
          value={search}
          onChangeText={setSearch}
          placeholder={tab === "notes" ? "Search notes..." : tab === "prescriptions" ? "Search prescriptions..." : "Search letters..."}
          placeholderTextColor={colors.muted}
          style={styles.searchInput}
          autoCorrect={false}
          returnKeyType="search"
          clearButtonMode="while-editing"
        />
      </View>

      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
        <Chip
          label={patient === "all" ? "All Patients" : patient}
          active={patient !== "all"}
          onPress={() => setSheet("patient")}
          trailing="chevron-down"
        />
        {tab === "notes" && (
          <Chip
            label={template === "all" ? "All Templates" : template}
            active={template !== "all"}
            onPress={() => setSheet("template")}
            trailing="chevron-down"
          />
        )}
        <Chip label={from ? `From ${fmtShort(from)}` : "From"} icon="calendar-outline" active={!!from} onPress={() => pickDate("from")} />
        <Chip label={to ? `To ${fmtShort(to)}` : "To"} icon="calendar-outline" active={!!to} onPress={() => pickDate("to")} />
        {filtersActive && <Chip label="Clear" icon="close" onPress={clearFilters} />}
      </ScrollView>

      {tab === "notes" && (
        <View style={styles.segment}>
          {(
            [
              ["all", "All"],
              ["final", "Saved"],
              ["draft", `Drafts (${draftCount})`],
            ] as const
          ).map(([key, label]) => (
            <Pressable
              key={key}
              onPress={() => setStatus(key)}
              style={[styles.segBtn, status === key && styles.segBtnActive]}
              accessibilityRole="button"
              accessibilityState={{ selected: status === key }}
            >
              <Text style={[styles.segText, status === key && styles.segTextActive]}>{label}</Text>
            </Pressable>
          ))}
        </View>
      )}

      {current.loaded && !current.error && (
        <Text style={styles.count}>
          {rows.length} {rows.length === 1 ? "record" : "records"}
          {filtersActive ? (rows.length === 1 ? " matches your filters" : " match your filters") : ""}
        </Text>
      )}
    </View>
  );

  const empty = current.loading && !current.loaded ? (
    <View style={styles.center}>
      <ActivityIndicator color={colors.primary} />
    </View>
  ) : current.error ? (
    <View style={styles.center}>
      <Ionicons name="cloud-offline-outline" size={36} color={colors.muted} />
      <Text style={styles.emptyTitle}>Couldn't load your records</Text>
      <Text style={styles.emptyText}>{current.error}</Text>
      <Pressable onPress={onRefresh} style={styles.retry} accessibilityRole="button">
        <Text style={styles.retryText}>Try again</Text>
      </Pressable>
    </View>
  ) : (
    <View style={styles.center}>
      <Ionicons name={filtersActive ? "search-outline" : "folder-open-outline"} size={36} color={colors.muted} />
      <Text style={styles.emptyTitle}>{filtersActive ? "No matching records" : "Nothing here yet"}</Text>
      <Text style={styles.emptyText}>
        {filtersActive
          ? "Try a different search or clear the filters."
          : tab === "notes"
            ? "Notes you create will appear here."
            : tab === "prescriptions"
              ? "Prescriptions you write will appear here."
              : "Medical advice letters you generate will appear here."}
      </Text>
    </View>
  );

  return (
    <SafeAreaView style={styles.container} edges={["top"]}>
      <FlatList
        data={rows}
        keyExtractor={(r) => r.id}
        ListHeaderComponent={header}
        ListEmptyComponent={empty}
        contentContainerStyle={styles.list}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.primary} />}
        ItemSeparatorComponent={() => <View style={styles.sep} />}
        renderItem={({ item }) =>
          tab === "notes" ? (
            <NoteRow note={item} hasPlan={!!plans[item.id]} onOpen={() => openNote(item)} onMenu={() => setMenuNote(item)} />
          ) : tab === "prescriptions" ? (
            <RxRow rx={item} />
          ) : (
            <AdviceRow req={item} />
          )
        }
      />

      <OptionSheet
        visible={sheet === "patient"}
        title="Patient"
        selected={patient}
        options={[{ value: "all", label: "All Patients" }, ...patientNames.map((n) => ({ value: n, label: n }))]}
        onSelect={setPatient}
        onClose={() => setSheet(null)}
      />
      <OptionSheet
        visible={sheet === "template"}
        title="Template"
        selected={template}
        options={[{ value: "all", label: "All Templates" }, ...TEMPLATES.map((t) => ({ value: t, label: t }))]}
        onSelect={setTemplate}
        onClose={() => setSheet(null)}
      />
      <OptionSheet
        visible={!!menuNote}
        title={menuNote ? `${menuNote.template} note · ${fmtDate(menuNote.created_at)}` : undefined}
        options={[
          { value: "view", label: "View note", icon: "eye-outline" },
          { value: "copy", label: "Copy note", icon: "copy-outline" },
          { value: "delete", label: "Delete note", icon: "trash-outline", destructive: true },
        ]}
        onSelect={(v) => {
          const n = menuNote!;
          if (v === "view") openNote(n);
          if (v === "copy") void copyNote(n);
          if (v === "delete") setTimeout(() => confirmDelete(n), 350); // let the sheet close before the alert
        }}
        onClose={() => setMenuNote(null)}
      />
      {Platform.OS === "ios" && (
        <BottomSheet visible={sheet === "from" || sheet === "to"} title={sheet === "from" ? "From date" : "To date"} onClose={() => setSheet(null)}>
          <DateTimePicker
            value={(sheet === "from" ? from : to) ?? new Date()}
            mode="date"
            display="inline"
            maximumDate={new Date()}
            minimumDate={sheet === "to" ? from : undefined}
            accentColor={colors.primary}
            onChange={(_, d) => d && (sheet === "from" ? setFrom(d) : setTo(d))}
          />
          <View style={styles.sheetActions}>
            <Pressable
              onPress={() => {
                sheet === "from" ? setFrom(undefined) : setTo(undefined);
                setSheet(null);
              }}
              style={styles.sheetBtn}
              accessibilityRole="button"
            >
              <Text style={styles.sheetBtnText}>Clear</Text>
            </Pressable>
            <Pressable onPress={() => setSheet(null)} style={[styles.sheetBtn, styles.sheetBtnPrimary]} accessibilityRole="button">
              <Text style={[styles.sheetBtnText, styles.sheetBtnPrimaryText]}>Done</Text>
            </Pressable>
          </View>
        </BottomSheet>
      )}
    </SafeAreaView>
  );
}

// ---------------------------------------------------------------- rows

function Chip({
  label,
  onPress,
  active,
  icon,
  trailing,
}: {
  label: string;
  onPress: () => void;
  active?: boolean;
  icon?: keyof typeof Ionicons.glyphMap;
  trailing?: keyof typeof Ionicons.glyphMap;
}) {
  const styles = useStyles(stylesFactory);
  const { colors } = useAppTheme();
  const tint = active ? colors.primary : colors.textSecondary;
  return (
    <Pressable onPress={onPress} style={[styles.chip, active && styles.chipActive]} accessibilityRole="button">
      {icon ? <Ionicons name={icon} size={15} color={tint} /> : null}
      <Text style={[styles.chipText, active && styles.chipTextActive]} numberOfLines={1}>
        {label}
      </Text>
      {trailing ? <Ionicons name={trailing} size={14} color={tint} /> : null}
    </Pressable>
  );
}

const SEVERITY: Record<Severity, { label: string; bg: string; fg: string }> = {
  Major: { label: "⚠ Major", bg: "#FEE2E2", fg: "#B91C1C" },
  Moderate: { label: "⚡ Moderate", bg: "#FEF3C7", fg: "#B45309" },
  Minor: { label: "ℹ Minor", bg: "#DBEAFE", fg: "#1D4ED8" },
};

export function SeverityBadge({ severity }: { severity: Severity }) {
  const styles = useStyles(stylesFactory);
  const s = SEVERITY[severity];
  return (
    <View style={[styles.badge, { backgroundColor: s.bg }]}>
      <Text style={[styles.badgeText, { color: s.fg }]}>{s.label}</Text>
    </View>
  );
}

function NoteRow({ note, hasPlan, onOpen, onMenu }: { note: ClinicalNote; hasPlan: boolean; onOpen: () => void; onMenu: () => void }) {
  const styles = useStyles(stylesFactory);
  const { colors } = useAppTheme();
  const isDraft = note.status === "draft";
  const severity = maxDrugSeverity(note);
  const perio = hasPerioData(note);
  const preview = stripMarkdown(note.formatted_note || note.transcription || "") || "Empty note";
  const label = `${note.template} note, ${note.patient?.name ?? "no patient"}, ${fmtDate(note.created_at)}${isDraft ? ", draft" : ""}`;

  return (
    <Pressable onPress={onOpen} style={({ pressed }) => [styles.row, pressed && styles.rowPressed]} accessibilityRole="button" accessibilityLabel={label}>
      <View style={styles.rowTop}>
        <View style={styles.template}>
          <Text style={styles.templateText}>{note.template}</Text>
        </View>
        <Text style={[styles.patient, !note.patient && styles.patientNone]} numberOfLines={1}>
          {note.patient?.name ?? "—"}
        </Text>
        <Text style={styles.date}>{fmtDate(note.created_at)}</Text>
      </View>
      <Text style={styles.preview} numberOfLines={2}>
        {preview}
      </Text>
      <View style={styles.rowBottom}>
        <View style={styles.status}>
          {isDraft ? (
            <View style={[styles.badge, styles.draft]}>
              <Text style={[styles.badgeText, styles.draftText]}>Draft</Text>
            </View>
          ) : (
            <>
              {hasPlan && (
                <View style={styles.iconTag} accessibilityLabel="Treatment plan generated">
                  <MaterialCommunityIcons name="tooth-outline" size={15} color={colors.primary} />
                  <Text style={styles.iconTagText}>Plan</Text>
                </View>
              )}
              {perio && (
                <View style={styles.iconTag} accessibilityLabel="Periodontal chart">
                  <Ionicons name="pulse" size={14} color="#16A34A" />
                  <Text style={styles.iconTagText}>Perio</Text>
                </View>
              )}
              {severity && <SeverityBadge severity={severity} />}
            </>
          )}
        </View>
        <Pressable onPress={onOpen} hitSlop={8} style={styles.action} accessibilityLabel="View note" accessibilityRole="button">
          <Ionicons name="eye-outline" size={20} color={colors.textSecondary} />
        </Pressable>
        <Pressable onPress={onMenu} hitSlop={8} style={styles.action} accessibilityLabel="More actions" accessibilityRole="button">
          <Ionicons name="ellipsis-horizontal" size={20} color={colors.textSecondary} />
        </Pressable>
      </View>
    </Pressable>
  );
}

function RxRow({ rx }: { rx: Prescription }) {
  const styles = useStyles(stylesFactory);
  return (
    <View style={styles.row}>
      <View style={styles.rowTop}>
        <Text style={[styles.patient, styles.drug]} numberOfLines={1}>
          {rx.drug_name}
        </Text>
        <Text style={styles.date}>{fmtDate(rx.created_at)}</Text>
      </View>
      <Text style={styles.meta}>
        {[rx.formulation_display, rx.dose_display, rx.quantity_display].filter(Boolean).join(" · ")}
      </Text>
      {rx.sig_text ? (
        <Text style={styles.preview} numberOfLines={2}>
          Sig: {rx.sig_text}
        </Text>
      ) : null}
      <Text style={styles.meta}>{rx.patient?.name ?? "No patient"}</Text>
    </View>
  );
}

function AdviceRow({ req }: { req: ClearanceRequest }) {
  const styles = useStyles(stylesFactory);
  const statusLabel = req.status ? req.status.charAt(0).toUpperCase() + req.status.slice(1) : "Draft";
  return (
    <View style={styles.row}>
      <View style={styles.rowTop}>
        <Text style={[styles.patient, styles.drug]} numberOfLines={1}>
          {req.patient_name ?? "—"}
        </Text>
        <Text style={styles.date}>{fmtDate(req.created_at)}</Text>
      </View>
      <Text style={styles.meta}>
        {req.physician_name ? `To ${req.physician_name}` : "No physician"}
        {req.physician_email ? ` · ${req.physician_email}` : ""}
      </Text>
      {req.planned_treatments?.length ? (
        <Text style={styles.preview} numberOfLines={2}>
          {req.planned_treatments.join(", ")}
        </Text>
      ) : null}
      <View style={styles.rowBottom}>
        <View style={[styles.badge, req.status === "sent" ? styles.sent : styles.draft]}>
          <Text style={[styles.badgeText, req.status === "sent" ? styles.sentText : styles.draftText]}>{statusLabel}</Text>
        </View>
      </View>
    </View>
  );
}

const stylesFactory = (colors: ThemeColors, isDark: boolean) =>
  StyleSheet.create({
    container: { flex: 1, backgroundColor: colors.background },
    list: { paddingHorizontal: 16, paddingTop: 12, paddingBottom: 32, flexGrow: 1 },
    title: { fontSize: 28, fontWeight: "700", color: colors.text },
    subtitle: { fontSize: 14, color: colors.textSecondary, marginTop: 2 },
    tabs: {
      flexDirection: "row",
      backgroundColor: isDark ? colors.surface : colors.mint[100],
      borderRadius: 12,
      padding: 4,
      marginTop: 16,
      gap: 4,
    },
    tab: { flex: 1, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 5, paddingVertical: 9, borderRadius: 9 },
    tabActive: { backgroundColor: isDark ? colors.border : colors.surface, shadowColor: "#000", shadowOpacity: 0.06, shadowRadius: 3, shadowOffset: { width: 0, height: 1 }, elevation: 1 },
    tabText: { fontSize: 13, color: colors.textSecondary, fontWeight: "500", flexShrink: 1 },
    tabTextActive: { color: colors.text, fontWeight: "600" },
    search: {
      flexDirection: "row",
      alignItems: "center",
      gap: 8,
      marginTop: 14,
      paddingHorizontal: 14,
      height: 46,
      borderRadius: 12,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.surface,
    },
    searchInput: { flex: 1, fontSize: 15, color: colors.text, height: "100%" },
    chips: { gap: 8, paddingVertical: 12 },
    chip: {
      flexDirection: "row",
      alignItems: "center",
      gap: 6,
      height: 36,
      paddingHorizontal: 12,
      borderRadius: 18,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.surface,
      maxWidth: 200,
    },
    chipActive: { borderColor: colors.primary, backgroundColor: isDark ? "rgba(14,124,107,0.15)" : colors.mint[50] },
    chipText: { fontSize: 14, color: colors.textSecondary, flexShrink: 1 },
    chipTextActive: { color: isDark ? colors.primaryScale[300] : colors.primary, fontWeight: "600" },
    segment: { flexDirection: "row", alignSelf: "flex-start", borderRadius: 10, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface, padding: 3, gap: 2 },
    segBtn: { paddingHorizontal: 14, paddingVertical: 7, borderRadius: 8 },
    segBtnActive: { backgroundColor: colors.primary },
    segText: { fontSize: 14, color: colors.textSecondary },
    segTextActive: { color: "#FFFFFF", fontWeight: "600" },
    count: { fontSize: 12, color: colors.muted, marginTop: 14, marginBottom: 8, textTransform: "uppercase", letterSpacing: 0.5 },
    sep: { height: 10 },
    row: { backgroundColor: colors.surface, borderRadius: 14, borderWidth: 1, borderColor: colors.border, padding: 14, gap: 8 },
    rowPressed: { opacity: 0.85 },
    rowTop: { flexDirection: "row", alignItems: "center", gap: 10 },
    template: { borderWidth: 1, borderColor: colors.border, borderRadius: 8, paddingHorizontal: 8, paddingVertical: 3, backgroundColor: colors.background },
    templateText: { fontSize: 12, fontWeight: "700", color: colors.text, letterSpacing: 0.3 },
    patient: { flex: 1, fontSize: 15, fontWeight: "600", color: colors.text },
    patientNone: { color: colors.muted, fontWeight: "400" },
    drug: { fontSize: 16 },
    date: { fontSize: 13, color: colors.textSecondary },
    preview: { fontSize: 14, lineHeight: 20, color: colors.textSecondary },
    meta: { fontSize: 13, color: colors.textSecondary },
    rowBottom: { flexDirection: "row", alignItems: "center", gap: 4 },
    status: { flex: 1, flexDirection: "row", alignItems: "center", flexWrap: "wrap", gap: 6 },
    iconTag: { flexDirection: "row", alignItems: "center", gap: 3 },
    iconTagText: { fontSize: 12, color: colors.textSecondary },
    action: { padding: 6 },
    badge: { borderRadius: 6, paddingHorizontal: 7, paddingVertical: 2, alignSelf: "flex-start" },
    badgeText: { fontSize: 11, fontWeight: "700" },
    draft: { backgroundColor: "#FEF3C7" },
    draftText: { color: "#92400E" },
    sent: { backgroundColor: "#D1FAE5" },
    sentText: { color: "#065F46" },
    center: { alignItems: "center", paddingVertical: 48, paddingHorizontal: 24, gap: 8 },
    emptyTitle: { fontSize: 16, fontWeight: "600", color: colors.text },
    emptyText: { fontSize: 14, color: colors.textSecondary, textAlign: "center" },
    retry: { marginTop: 8, paddingHorizontal: 18, paddingVertical: 10, borderRadius: 10, backgroundColor: colors.primary },
    retryText: { color: "#FFFFFF", fontWeight: "600" },
    sheetActions: { flexDirection: "row", gap: 10, marginTop: 8 },
    sheetBtn: { flex: 1, height: 46, borderRadius: 12, alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: colors.border },
    sheetBtnPrimary: { backgroundColor: colors.primary, borderColor: colors.primary },
    sheetBtnText: { fontSize: 15, fontWeight: "600", color: colors.text },
    sheetBtnPrimaryText: { color: "#FFFFFF" },
  });
