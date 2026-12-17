import React, { useCallback, useRef, useState } from "react";
import { ActivityIndicator, Linking, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { HeaderLogo } from "../components/ScreenHeader";
import { Ionicons, MaterialCommunityIcons } from "@expo/vector-icons";
import { useFocusEffect, useNavigation } from "@react-navigation/native";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";
import { ThemeColors, useAppTheme, useStyles } from "../theme";
import { useAuth } from "../context/AuthContext";
import { DashboardData, dashboardService, UsageStatus } from "../services/dashboard";
import { logPhiAccess, stripMarkdown } from "../services/history";
import { ENV } from "../config/env";
import type { RootStackParamList } from "../navigation/AppNavigator";

const greeting = () => {
  const h = new Date().getHours();
  return h < 12 ? "Good morning" : h < 18 ? "Good afternoon" : "Good evening";
};
const shortDate = (iso: string) => new Date(iso).toLocaleDateString(undefined, { month: "short", day: "numeric" });

/** "Dr. Varun": first name from the Cognito profile name, else the email prefix (as on web). */
function displayName(name?: string, email?: string) {
  const first = (name ?? "").replace(/^dr\.?\s+/i, "").trim().split(/\s+/)[0];
  const base = first || (email ?? "").split("@")[0];
  return base ? base.charAt(0).toUpperCase() + base.slice(1) : "";
}

const RELOAD_AFTER_MS = 30_000;

export function DashboardScreen() {
  const styles = useStyles(stylesFactory);
  const { colors, isDark } = useAppTheme();
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const { user } = useAuth();

  const [data, setData] = useState<DashboardData | null>(null);
  const [usage, setUsage] = useState<UsageStatus | null>(null);
  const [usageLoading, setUsageLoading] = useState(true);
  const [error, setError] = useState("");
  const [refreshing, setRefreshing] = useState(false);
  const lastLoad = useRef(0);

  const load = useCallback(async () => {
    lastLoad.current = Date.now();
    setError("");
    const usageReq = dashboardService
      .usage()
      .then(setUsage)
      .catch((e) => console.warn("Failed to load usage status", e)) // web hides the card on failure
      .finally(() => setUsageLoading(false));
    try {
      const d = await dashboardService.load();
      setData(d);
      void logPhiAccess("view", "clinical_note", d.recentNotes.map((n) => n.id));
    } catch (e: any) {
      setError(e?.message ?? "Couldn't load your dashboard.");
    }
    await usageReq;
  }, []);

  // Refresh when the tab comes back into view (e.g. after a note is saved), at most every 30 s.
  useFocusEffect(
    useCallback(() => {
      if (Date.now() - lastLoad.current > RELOAD_AFTER_MS) void load();
    }, [load]),
  );

  const onRefresh = async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  };

  const goTab = (name: "Notes" | "History", params?: object) =>
    (navigation as any).navigate("MainTabs", { screen: name, params });

  const today = new Date().toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric", year: "numeric" });
  const name = displayName(user?.name, user?.email);
  const v = (n?: number) => (data ? String(n) : "—");

  const stats = [
    { label: "Notes Today", value: v(data?.notesToday), icon: "calendar-outline" as const, tint: colors.primary, bg: isDark ? "rgba(14,124,107,0.2)" : colors.mint[100] },
    { label: "Total Notes", value: v(data?.totalNotes), icon: "document-text-outline" as const, tint: "#3B82F6", bg: isDark ? "rgba(59,130,246,0.18)" : "#EFF6FF" },
    { label: "Patients", value: v(data?.patientCount), icon: "people-outline" as const, tint: "#8B5CF6", bg: isDark ? "rgba(139,92,246,0.18)" : "#F5F3FF" },
    { label: "This Week", value: v(data?.thisWeek), icon: "trending-up" as const, tint: "#059669", bg: isDark ? "rgba(5,150,105,0.18)" : "#ECFDF5" },
  ];

  return (
    <SafeAreaView style={styles.container} edges={["top"]}>
      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.primary} />}
      >
        <View style={styles.headerRow}>
          <View style={styles.headerText}>
            <HeaderLogo />
            <Text style={styles.greeting} accessibilityRole="header">
              {greeting()}
              {name ? `, Dr. ${name}` : ""}{" "}
              <MaterialCommunityIcons name="hand-wave" size={22} color="#F59E0B" />
            </Text>
            <Text style={styles.date}>{today}</Text>
          </View>
        </View>
        <Pressable
          onPress={() => goTab("Notes")}
          style={({ pressed }) => [styles.newNote, pressed && styles.pressed]}
          accessibilityRole="button"
        >
          <Ionicons name="add" size={20} color="#FFFFFF" />
          <Text style={styles.newNoteText}>New Note</Text>
        </Pressable>

        {error ? (
          <Pressable onPress={onRefresh} style={styles.errorBanner} accessibilityRole="button">
            <Ionicons name="cloud-offline-outline" size={18} color={colors.error[600]} />
            <Text style={styles.errorText}>{error} Tap to retry.</Text>
          </Pressable>
        ) : null}

        <View style={styles.grid}>
          {stats.map((s) => (
            <View key={s.label} style={styles.stat} accessible accessibilityLabel={`${s.label}: ${s.value}`}>
              <View style={[styles.statIcon, { backgroundColor: s.bg }]}>
                <Ionicons name={s.icon} size={20} color={s.tint} />
              </View>
              <View>
                <Text style={styles.statValue}>{s.value}</Text>
                <Text style={styles.statLabel}>{s.label}</Text>
              </View>
            </View>
          ))}
        </View>

        <UsageCard usage={usage} loading={usageLoading} />

        {/* Recent Notes */}
        <View style={styles.card}>
          <View style={styles.cardHead}>
            <Ionicons name="pulse-outline" size={18} color={colors.primary} />
            <Text style={styles.cardTitle}>Recent Notes</Text>
            <Pressable onPress={() => goTab("History")} hitSlop={8} style={styles.cardLink} accessibilityRole="button">
              <Text style={styles.cardLinkText}>View all</Text>
              <Ionicons name="arrow-forward" size={15} color={colors.text} />
            </Pressable>
          </View>
          {!data ? (
            <ActivityIndicator color={colors.primary} style={styles.spinner} />
          ) : data.recentNotes.length === 0 ? (
            <View style={styles.empty}>
              <Text style={styles.emptyText}>No notes yet</Text>
              <Pressable onPress={() => goTab("Notes")} style={styles.smallBtn} accessibilityRole="button">
                <Text style={styles.smallBtnText}>Create your first note</Text>
              </Pressable>
            </View>
          ) : (
            data.recentNotes.map((n) => (
              <Pressable
                key={n.id}
                onPress={() => navigation.navigate("NoteDetail", { noteId: n.id })}
                style={({ pressed }) => [styles.noteRow, pressed && styles.rowPressed]}
                accessibilityRole="button"
                accessibilityLabel={`${n.template} note, ${n.patient?.name ?? "no patient"}, ${shortDate(n.created_at)}`}
              >
                <View style={styles.template}>
                  <Text style={styles.templateText}>{n.template}</Text>
                </View>
                <View style={styles.noteMain}>
                  <View style={styles.noteTop}>
                    <Text style={styles.notePatient} numberOfLines={1}>
                      {n.patient?.name ?? "No patient"}
                    </Text>
                    <Ionicons name="time-outline" size={12} color={colors.muted} />
                    <Text style={styles.noteDate}>{shortDate(n.created_at)}</Text>
                  </View>
                  <Text style={styles.notePreview} numberOfLines={1}>
                    {stripMarkdown(n.formatted_note || n.transcription || "")}
                  </Text>
                </View>
              </Pressable>
            ))
          )}
        </View>

        {/* Recent Patients */}
        <View style={styles.card}>
          <View style={styles.cardHead}>
            <Ionicons name="people-outline" size={18} color={colors.primary} />
            <Text style={styles.cardTitle}>Recent Patients</Text>
            <Pressable onPress={() => goTab("History")} hitSlop={8} style={styles.cardLink} accessibilityRole="button">
              <Text style={styles.cardLinkText}>All history</Text>
              <Ionicons name="arrow-forward" size={15} color={colors.text} />
            </Pressable>
          </View>
          {!data ? (
            <ActivityIndicator color={colors.primary} style={styles.spinner} />
          ) : data.recentPatients.length === 0 ? (
            <Text style={[styles.emptyText, styles.emptyPad]}>No patients yet</Text>
          ) : (
            data.recentPatients.map((p) => (
              <Pressable
                key={p.id}
                onPress={() => goTab("History", { patientName: p.name, nonce: Date.now() })}
                style={({ pressed }) => [styles.patientRow, pressed && styles.rowPressed]}
                accessibilityRole="button"
                accessibilityHint="Shows this patient's notes in History"
              >
                <View style={styles.avatar}>
                  <Text style={styles.avatarText}>{p.name.charAt(0).toUpperCase()}</Text>
                </View>
                <View style={styles.noteMain}>
                  <Text style={styles.notePatient} numberOfLines={1}>
                    {p.name}
                  </Text>
                  <Text style={styles.noteDate}>
                    {p.lastVisit
                      ? `Last visit: ${shortDate(p.lastVisit)} · ${p.noteCount} ${p.noteCount === 1 ? "note" : "notes"}`
                      : "No visits yet"}
                  </Text>
                </View>
                <Ionicons name="chevron-forward" size={18} color={colors.muted} />
              </Pressable>
            ))
          )}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

function UsageCard({ usage, loading }: { usage: UsageStatus | null; loading: boolean }) {
  const styles = useStyles(stylesFactory);
  const { colors } = useAppTheme();
  if (loading) return <View style={[styles.card, styles.usageSkeleton]} />;
  if (!usage) return null;

  if (usage.isUnlimited) {
    return (
      <View style={[styles.card, styles.usageRow]}>
        <Ionicons name="flash-outline" size={20} color={colors.primary} />
        <View>
          <Text style={styles.usageText}>Unlimited notes this month</Text>
          <Text style={styles.noteDate}>Your plan has no monthly note limit</Text>
        </View>
      </View>
    );
  }

  const { notesUsed, notesLimit, remaining } = usage;
  const pct = notesLimit ? Math.min(100, Math.round((notesUsed / notesLimit) * 100)) : 0;
  const atLimit = remaining !== null && remaining <= 0;
  const warning = remaining !== null && remaining > 0 && remaining <= 5;
  const low = remaining !== null && remaining <= 10;
  const barColor = atLimit ? colors.error[500] : warning ? colors.warning[500] : colors.primary;

  return (
    <View style={styles.card}>
      <View style={styles.cardHead}>
        <Ionicons name="speedometer-outline" size={17} color={colors.primary} />
        <Text style={styles.cardTitleSmall}>Note Usage</Text>
        {atLimit && (
          <View style={styles.limitBadge}>
            <Text style={styles.limitBadgeText}>Limit reached</Text>
          </View>
        )}
      </View>
      <View style={styles.usageLine}>
        <Text style={[styles.usageText, atLimit && { color: colors.error[600] }, warning && { color: colors.warning[600] }]}>
          {notesUsed} / {notesLimit} notes this month
        </Text>
        {low && (
          // Top-ups are bought through Stripe on the web app.
          <Pressable onPress={() => Linking.openURL(`${ENV.webAppUrl}/dashboard`)} style={styles.smallBtnOutline} accessibilityRole="link">
            <Text style={styles.smallBtnOutlineText}>Buy More Notes</Text>
          </Pressable>
        )}
      </View>
      <View style={styles.track} accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: 100, now: pct }}>
        <View style={[styles.bar, { width: `${Math.max(pct, notesUsed > 0 ? 2 : 0)}%`, backgroundColor: barColor }]} />
      </View>
    </View>
  );
}

const stylesFactory = (colors: ThemeColors, isDark: boolean) =>
  StyleSheet.create({
    container: { flex: 1, backgroundColor: colors.background },
    content: { padding: 16, paddingBottom: 32, gap: 14 },
    headerRow: { flexDirection: "row", alignItems: "center" },
    headerText: { flex: 1 },
    greeting: { fontSize: 24, fontWeight: "700", color: colors.text },
    date: { fontSize: 14, color: colors.textSecondary, marginTop: 4 },
    newNote: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      gap: 6,
      height: 48,
      borderRadius: 12,
      backgroundColor: colors.primary,
    },
    newNoteText: { color: "#FFFFFF", fontSize: 16, fontWeight: "600" },
    pressed: { opacity: 0.85 },
    errorBanner: { flexDirection: "row", alignItems: "center", gap: 8, padding: 12, borderRadius: 12, backgroundColor: isDark ? "rgba(220,38,38,0.15)" : colors.error[50] },
    errorText: { flex: 1, color: colors.error[600], fontSize: 14 },
    grid: { flexDirection: "row", flexWrap: "wrap", gap: 12 },
    stat: {
      flexGrow: 1,
      flexBasis: "46%",
      flexDirection: "row",
      alignItems: "center",
      gap: 12,
      padding: 14,
      borderRadius: 16,
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.border,
    },
    statIcon: { width: 40, height: 40, borderRadius: 12, alignItems: "center", justifyContent: "center" },
    statValue: { fontSize: 22, fontWeight: "700", color: colors.text },
    statLabel: { fontSize: 12, color: colors.textSecondary, marginTop: 1 },
    card: { backgroundColor: colors.surface, borderRadius: 16, borderWidth: 1, borderColor: colors.border, padding: 16, gap: 6 },
    cardHead: { flexDirection: "row", alignItems: "center", gap: 8, marginBottom: 4 },
    cardTitle: { flex: 1, fontSize: 17, fontWeight: "600", color: colors.text },
    cardTitleSmall: { flex: 1, fontSize: 15, fontWeight: "600", color: colors.text },
    cardLink: { flexDirection: "row", alignItems: "center", gap: 4 },
    cardLinkText: { fontSize: 13, fontWeight: "500", color: colors.text },
    spinner: { paddingVertical: 24 },
    empty: { alignItems: "center", gap: 10, paddingVertical: 20 },
    emptyText: { fontSize: 14, color: colors.textSecondary, textAlign: "center" },
    emptyPad: { paddingVertical: 20 },
    smallBtn: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 10, backgroundColor: colors.primary },
    smallBtnText: { color: "#FFFFFF", fontWeight: "600", fontSize: 14 },
    smallBtnOutline: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 10, borderWidth: 1, borderColor: colors.border },
    smallBtnOutlineText: { color: colors.text, fontWeight: "600", fontSize: 13 },
    noteRow: { flexDirection: "row", alignItems: "flex-start", gap: 12, paddingVertical: 10, borderRadius: 10 },
    rowPressed: { backgroundColor: isDark ? colors.border : colors.mint[50] },
    template: { borderWidth: 1, borderColor: colors.border, borderRadius: 8, paddingHorizontal: 7, paddingVertical: 3, marginTop: 1, backgroundColor: colors.background },
    templateText: { fontSize: 11, fontWeight: "700", color: colors.text, letterSpacing: 0.3 },
    noteMain: { flex: 1, gap: 2 },
    noteTop: { flexDirection: "row", alignItems: "center", gap: 4 },
    notePatient: { flex: 1, fontSize: 15, fontWeight: "500", color: colors.text },
    noteDate: { fontSize: 12, color: colors.textSecondary },
    notePreview: { fontSize: 13, color: colors.textSecondary },
    patientRow: { flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 10, borderRadius: 10 },
    avatar: { width: 38, height: 38, borderRadius: 19, alignItems: "center", justifyContent: "center", backgroundColor: isDark ? "rgba(14,124,107,0.2)" : colors.mint[100] },
    avatarText: { fontSize: 15, fontWeight: "700", color: isDark ? colors.primaryScale[300] : colors.primary },
    usageSkeleton: { height: 86, opacity: 0.6 },
    usageRow: { flexDirection: "row", alignItems: "center", gap: 12 },
    usageLine: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
    usageText: { fontSize: 15, fontWeight: "500", color: colors.text },
    track: { height: 8, borderRadius: 4, backgroundColor: isDark ? colors.border : "#E8EEEC", overflow: "hidden", marginTop: 6 },
    bar: { height: 8, borderRadius: 4 },
    limitBadge: { backgroundColor: colors.error[500], borderRadius: 6, paddingHorizontal: 6, paddingVertical: 2 },
    limitBadgeText: { color: "#FFFFFF", fontSize: 10, fontWeight: "700" },
  });
