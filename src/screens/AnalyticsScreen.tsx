/**
 * Practice analytics from get-practice-analytics (GET; API answers 3.12). Over GET the server
 * uses its default range (start of the month two months ago until today), shown under the title.
 */
import React, { useCallback, useEffect, useMemo, useState } from "react";
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { useNavigation } from "@react-navigation/native";
import { ScreenHeader } from "../components/ScreenHeader";
import { Button } from "../components/Button";
import { ThemeColors, useAppTheme, useStyles } from "../theme";
import { api } from "../services/api";

interface Analytics {
  totalNotes: number;
  notesThisMonth: number;
  notesThisWeek: number;
  averageNotesPerDay: number;
  dailyCounts: { date: string; count: number }[];
  topProcedures: { procedure_name: string; count: number }[];
  dateRange?: { start?: string; end?: string; from?: string; to?: string } | null;
}

const DAY_MS = 86_400_000;
/** Zero-filled last 30 days, UTC dates to match the server's grouping (web: buildDailyActivitySeries). */
function last30(daily: Analytics["dailyCounts"]) {
  const by = new Map(daily.map((d) => [d.date.slice(0, 10), d.count]));
  const now = Date.now();
  return Array.from({ length: 30 }, (_, i) => {
    const date = new Date(now - (29 - i) * DAY_MS).toISOString().slice(0, 10);
    return { date, count: by.get(date) ?? 0 };
  });
}
const fmtDay = (iso: string) => new Date(`${iso}T00:00:00Z`).toLocaleDateString(undefined, { day: "numeric", month: "short", timeZone: "UTC" });

export function AnalyticsScreen() {
  const navigation = useNavigation();
  const styles = useStyles(stylesFactory);
  const { colors } = useAppTheme();
  const [data, setData] = useState<Analytics | null>(null);
  const [error, setError] = useState("");
  const [refreshing, setRefreshing] = useState(false);
  const [sel, setSel] = useState<number | null>(null);

  const load = useCallback(async () => {
    setError("");
    try {
      setData(await api.get<Analytics>("get-practice-analytics"));
    } catch (e: any) {
      setError(e?.message ?? "Couldn't load analytics.");
    }
  }, []);
  useEffect(() => {
    void load();
  }, [load]);
  const refresh = async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  };

  const series = useMemo(() => (data ? last30(data.dailyCounts ?? []) : []), [data]);
  const max = Math.max(1, ...series.map((d) => d.count));
  const total30 = series.reduce((n, d) => n + d.count, 0);
  const busiest = series.reduce((b, d) => (d.count > b.count ? d : b), { date: "", count: 0 });
  const range = data?.dateRange;
  const rangeStart = range?.start ?? range?.from;
  const rangeEnd = range?.end ?? range?.to;
  const shown = sel !== null ? series[sel] : null;

  return (
    <SafeAreaView style={styles.container} edges={["top"]}>
      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={colors.primary} />}
      >
        <ScreenHeader title="Analytics" subtitle="Practice insights and statistics" onBack={() => navigation.goBack()} />

        {!data ? (
          error ? (
            <View style={styles.card}>
              <Text style={styles.muted}>{error}</Text>
              <Button title="Try Again" variant="outline" onPress={load} />
            </View>
          ) : (
            <ActivityIndicator color={colors.primary} style={{ marginTop: 32 }} />
          )
        ) : (
          <>
            <View style={styles.grid}>
              <Stat icon="document-text-outline" value={data.totalNotes} label="Total notes" />
              <Stat icon="calendar-outline" value={data.notesThisMonth} label="This month" />
              <Stat icon="trending-up-outline" value={data.notesThisWeek} label="This week" />
              <Stat icon="speedometer-outline" value={Number(data.averageNotesPerDay ?? 0).toFixed(1)} label="Avg per day" />
            </View>

            <View style={styles.card}>
              <Text style={styles.cardTitle}>Daily activity</Text>
              <Text style={styles.muted}>
                {shown
                  ? `${fmtDay(shown.date)}: ${shown.count} note${shown.count === 1 ? "" : "s"}`
                  : `${total30} notes in the last 30 days${busiest.count ? ` · busiest ${fmtDay(busiest.date)} (${busiest.count})` : ""}`}
              </Text>
              <View
                style={styles.chart}
                accessible
                accessibilityRole="image"
                accessibilityLabel={`Notes per day, last 30 days. ${total30} in total${busiest.count ? `, most on ${fmtDay(busiest.date)} with ${busiest.count}` : ""}.`}
              >
                {series.map((d, i) => (
                  <Pressable
                    key={d.date}
                    onPress={() => setSel(sel === i ? null : i)}
                    style={styles.barSlot}
                    hitSlop={{ top: 8, bottom: 8 }}
                    accessibilityLabel={`${fmtDay(d.date)}, ${d.count} notes`}
                  >
                    <View
                      style={[
                        styles.bar,
                        {
                          height: d.count ? Math.max(4, (d.count / max) * 120) : 2,
                          backgroundColor: d.count ? colors.primary : colors.border,
                          opacity: sel === null || sel === i ? 1 : 0.35,
                        },
                      ]}
                    />
                  </Pressable>
                ))}
              </View>
              <View style={styles.axis}>
                <Text style={styles.axisText}>{series[0] ? fmtDay(series[0].date) : ""}</Text>
                <Text style={styles.axisText}>Today</Text>
              </View>
            </View>

            <View style={styles.card}>
              <Text style={styles.cardTitle}>Top procedures</Text>
              {data.topProcedures?.length ? (
                data.topProcedures.map((p, i) => (
                  <View key={p.procedure_name} style={{ gap: 6 }}>
                    <View style={styles.procRow}>
                      <Text style={styles.rank}>{i + 1}.</Text>
                      <Text style={styles.procName} numberOfLines={2}>
                        {p.procedure_name}
                      </Text>
                      <Text style={styles.procCount}>{p.count}</Text>
                    </View>
                    <View style={styles.track}>
                      <View style={[styles.fill, { width: `${(p.count / data.topProcedures[0].count) * 100}%` }]} />
                    </View>
                  </View>
                ))
              ) : (
                <Text style={styles.muted}>No procedures recorded yet.</Text>
              )}
            </View>

            {rangeStart || rangeEnd ? (
              <Text style={[styles.muted, { textAlign: "center" }]}>
                Data from {rangeStart ? new Date(rangeStart).toLocaleDateString() : "…"} to {rangeEnd ? new Date(rangeEnd).toLocaleDateString() : "today"}
              </Text>
            ) : null}
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

function Stat({ icon, value, label }: { icon: keyof typeof Ionicons.glyphMap; value: number | string; label: string }) {
  const styles = useStyles(stylesFactory);
  const { colors } = useAppTheme();
  return (
    <View style={styles.stat}>
      <View style={styles.statIcon}>
        <Ionicons name={icon} size={18} color={colors.primary} />
      </View>
      <Text style={styles.statValue}>{value}</Text>
      <Text style={styles.muted}>{label}</Text>
    </View>
  );
}

const stylesFactory = (colors: ThemeColors, isDark: boolean) =>
  StyleSheet.create({
    container: { flex: 1, backgroundColor: colors.background },
    content: { padding: 16, paddingBottom: 32, gap: 14 },
    muted: { fontSize: 13, color: colors.textSecondary },
    grid: { flexDirection: "row", flexWrap: "wrap", gap: 12 },
    stat: { flexBasis: "47%", flexGrow: 1, backgroundColor: colors.surface, borderRadius: 16, borderWidth: 1, borderColor: colors.border, padding: 14, gap: 4 },
    statIcon: { width: 34, height: 34, borderRadius: 10, alignItems: "center", justifyContent: "center", backgroundColor: isDark ? "rgba(14,124,107,0.2)" : "#E3F1EE", marginBottom: 4 },
    statValue: { fontSize: 24, fontWeight: "700", color: colors.text, fontVariant: ["tabular-nums"] },
    card: { backgroundColor: colors.surface, borderRadius: 18, borderWidth: 1, borderColor: colors.border, padding: 16, gap: 10 },
    cardTitle: { fontSize: 16, fontWeight: "700", color: colors.text },
    chart: { flexDirection: "row", alignItems: "flex-end", height: 128, gap: 2, borderBottomWidth: 1, borderBottomColor: colors.border, marginTop: 6 },
    barSlot: { flex: 1, height: "100%", justifyContent: "flex-end" },
    bar: { width: "100%", borderTopLeftRadius: 4, borderTopRightRadius: 4 },
    axis: { flexDirection: "row", justifyContent: "space-between" },
    axisText: { fontSize: 11.5, color: colors.textSecondary },
    procRow: { flexDirection: "row", alignItems: "center", gap: 8, marginTop: 4 },
    rank: { width: 20, textAlign: "right", fontSize: 12.5, color: colors.textSecondary },
    procName: { flex: 1, fontSize: 14, fontWeight: "500", color: colors.text },
    procCount: { fontSize: 14, color: colors.textSecondary, fontVariant: ["tabular-nums"] },
    track: { height: 6, borderRadius: 3, backgroundColor: isDark ? "rgba(255,255,255,0.08)" : "#E6EFEC", overflow: "hidden", marginLeft: 28 },
    fill: { height: "100%", borderRadius: 3, backgroundColor: colors.primary },
  });
