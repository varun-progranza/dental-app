/**
 * Pictorial tooth chart: both arches in one view, patient's right on the viewer's left.
 * Ported from the mobile mockup (mockups/index.html, "Pictorial tooth chart"): each tooth is
 * drawn as its real occlusal outline (molars with cusps and fissures, two-cusp premolars,
 * pointed canines, blade-like incisors). Findings tint the tooth; tap a tooth for details.
 */
import React, { useId, useMemo, useState } from "react";
import { View, Text, StyleSheet, Pressable } from "react-native";
import Svg, { Defs, RadialGradient, Stop, G, Path, Ellipse, Text as SvgText, Line, Circle } from "react-native-svg";
import type { ThemeColors } from "../theme";
import { useStyles } from "../theme";
import type { ToothFinding, ToothSystem } from "../clinical/types";

type Kind = "none" | ToothFinding["type"];

const UPPER = ["18", "17", "16", "15", "14", "13", "12", "11", "21", "22", "23", "24", "25", "26", "27", "28"];
const LOWER = ["48", "47", "46", "45", "44", "43", "42", "41", "31", "32", "33", "34", "35", "36", "37", "38"];
const POS = ["", "central incisor", "lateral incisor", "canine", "first premolar", "second premolar", "first molar", "second molar", "third molar"];
const QUAD: Record<string, string> = { "1": "Upper right", "2": "Upper left", "3": "Lower left", "4": "Lower right" };
export const toothName = (f: string) => `${QUAD[f[0]] ?? ""} ${POS[+f[1]] ?? ""}`.trim();

const FDI_TO_UNIVERSAL: Record<string, number> = {
  "18": 1, "17": 2, "16": 3, "15": 4, "14": 5, "13": 6, "12": 7, "11": 8,
  "21": 9, "22": 10, "23": 11, "24": 12, "25": 13, "26": 14, "27": 15, "28": 16,
  "38": 17, "37": 18, "36": 19, "35": 20, "34": 21, "33": 22, "32": 23, "31": 24,
  "41": 25, "42": 26, "43": 27, "44": 28, "45": 29, "46": 30, "47": 31, "48": 32,
};
export const toothLabel = (fdi: string, system: ToothSystem = "FDI") =>
  system === "Universal" ? String(FDI_TO_UNIVERSAL[fdi] ?? fdi) : fdi;

// ---------- Geometry (positions follow the Figma "Dental Chart" frame) ----------
const UR: Record<string, [number, number]> = { "18": [233, 855], "17": [238, 733], "16": [248, 609], "15": [267, 490], "14": [301, 384], "13": [353, 298], "12": [432, 238], "11": [533, 207] };
const LR: Record<string, [number, number]> = { "48": [239, 1199], "47": [250, 1332], "46": [272, 1457], "45": [307, 1575], "44": [352, 1673], "43": [410, 1740], "42": [476, 1782], "41": [547, 1800] };
const MID = 585;
// Crown size [mesiodistal, buccolingual] in mm, by arch and tooth position.
const ANAT: Record<"U" | "L", number[][]> = {
  U: [[0, 0], [8.5, 7], [6.5, 6], [7.5, 8], [7, 9], [6.8, 9], [10, 11], [9, 11], [8.5, 10]],
  L: [[0, 0], [5, 6], [5.5, 6.2], [7, 7.5], [7, 7.5], [7, 8], [11, 10.5], [10.5, 10], [10, 9.5]],
};
const SC = 11; // px per mm

const center = (f: string): [number, number] => {
  const q = f[0], up = q === "1" || q === "2";
  const [cx, cy] = (up ? UR : LR)[(up ? "1" : "4") + f[1]];
  return q === "1" || q === "4" ? [cx, cy] : [2 * MID - cx, cy];
};

interface Geo { cx: number; cy: number; nx: number; ny: number; rot: number; md: number; bl: number; mirror: boolean }
const GEO: Record<string, Geo> = {};
[UPPER, LOWER].forEach((list, li) =>
  list.forEach((f, i) => {
    const p = center(f), a = center(list[Math.max(0, i - 1)]), b = center(list[Math.min(list.length - 1, i + 1)]);
    const tx = b[0] - a[0], ty = b[1] - a[1], n = Math.hypot(tx, ty);
    const nx = (li === 0 ? ty : -ty) / n, ny = (li === 0 ? -tx : tx) / n; // outward (buccal) normal
    const [md, bl] = ANAT[li === 0 ? "U" : "L"][+f[1]];
    GEO[f] = { cx: p[0], cy: p[1], nx, ny, rot: (Math.atan2(ny, nx) * 180) / Math.PI + 90, md: md * SC, bl: bl * SC, mirror: f[0] === "2" || f[0] === "4" };
  }),
);

// Shapes in a unit frame: x = mesial(+)/distal(−), y = buccal(−)/lingual(+).
type Pt = [number, number];
interface Shape { o: Pt[]; f: Pt[][]; c: [number, number, number, number][] }
const SHAPES: Record<string, Shape> = {
  UM: { o: [[-.8, -.95], [.15, -1], [.85, -.88], [1, -.25], [.96, .45], [.62, .95], [-.1, 1], [-.72, .86], [-1, .3], [-.98, -.5]],
        f: [[[.62, -.18], [.15, 0], [-.15, .12]], [[.1, -.05], [.02, -.82]], [[-.15, .12], [-.48, .22], [-.62, .8]], [[.62, -.18], [.82, -.1]]],
        c: [[.48, -.52, .34, .32], [-.46, -.56, .32, .3], [.32, .5, .42, .36], [-.52, .56, .26, .24]] },
  LM: { o: [[-.92, -.88], [0, -1], [.85, -.9], [1, -.3], [.98, .45], [.8, .92], [0, 1], [-.8, .92], [-1, .4], [-1, -.4]],
        f: [[[.78, .02], [.32, .06], [-.08, -.04], [-.45, .02], [-.78, .06]], [[.1, 0], [.16, -.88]], [[-.45, .02], [-.55, -.84]], [[.06, 0], [0, .9]]],
        c: [[.55, -.5, .3, .32], [-.12, -.55, .28, .3], [-.74, -.32, .18, .26], [.5, .5, .32, .32], [-.42, .5, .3, .32]] },
  PM: { o: [[-.72, -.95], [0, -1.02], [.72, -.95], [1, -.3], [.95, .4], [.6, .95], [0, 1], [-.6, .95], [-.95, .4], [-1, -.3]],
        f: [[[.62, .06], [.25, -.02], [-.25, -.02], [-.62, .06]]],
        c: [[0, -.48, .55, .36], [0, .52, .45, .3]] },
  C:  { o: [[0, -1.05], [.6, -.66], [.96, -.06], [.76, .6], [.22, 1], [-.22, 1], [-.76, .6], [-.96, -.06], [-.6, -.66]],
        f: [[[.86, -.12], [0, -.46], [-.86, -.12]], [[0, -.46], [0, .62]]],
        c: [[0, -.2, .42, .42]] },
  I:  { o: [[-1, -.72], [-.45, -1], [.45, -1], [1, -.72], [.9, -.1], [.62, .58], [.25, .95], [-.25, .95], [-.62, .58], [-.9, -.1]],
        f: [[[-.84, -.56], [0, -.66], [.84, -.56]], [[-.36, .5], [0, .32], [.36, .5]]],
        c: [[0, -.1, .5, .3]] },
};
const shapeKey = (f: string) => { const n = +f[1], up = f[0] === "1" || f[0] === "2"; return n >= 6 ? (up ? "UM" : "LM") : n >= 4 ? "PM" : n === 3 ? "C" : "I"; };
const r1 = (v: number) => Math.round(v * 10) / 10;
function spline(pts: Pt[], closed: boolean) {
  const n = pts.length, P = (i: number) => (closed ? pts[(i + n) % n] : pts[Math.max(0, Math.min(n - 1, i))]);
  let d = `M${r1(pts[0][0])} ${r1(pts[0][1])}`;
  for (let i = 0; i < (closed ? n : n - 1); i++) {
    const p0 = P(i - 1), p1 = P(i), p2 = P(i + 1), p3 = P(i + 2);
    d += `C${r1(p1[0] + (p2[0] - p0[0]) / 6)} ${r1(p1[1] + (p2[1] - p0[1]) / 6)} ${r1(p2[0] - (p3[0] - p1[0]) / 6)} ${r1(p2[1] - (p3[1] - p1[1]) / 6)} ${r1(p2[0])} ${r1(p2[1])}`;
  }
  return closed ? d + "Z" : d;
}

// Gradient stops [inner, mid, outer], outline stroke, fissure stroke, legend dot.
const PAINT: Record<Kind, { g: [string, string, string]; stroke: string; fiss: string; dot: string }> = {
  none:       { g: ["#FFFFFF", "#F8F2E4", "#E2D4B6"], stroke: "#B9A882", fiss: "#A8936A", dot: "#F8F2E4" },
  caries:     { g: ["#FFE4E4", "#F87171", "#C62828"], stroke: "#991B1B", fiss: "#7F1D1D", dot: "#EF4444" },
  condition:  { g: ["#FFF4D6", "#FBBF24", "#C2780A"], stroke: "#92400E", fiss: "#7C3A0A", dot: "#F59E0B" },
  procedure:  { g: ["#E6F0FF", "#60A5FA", "#1D4ED8"], stroke: "#1E3A8A", fiss: "#1E3A8A", dot: "#3B82F6" },
  crown:      { g: ["#F5EBFF", "#C084FC", "#7E22CE"], stroke: "#581C87", fiss: "#581C87", dot: "#A855F7" },
  extraction: { g: ["#F3F4F6", "#9CA3AF", "#374151"], stroke: "#111827", fiss: "#111827", dot: "#374151" },
  other:      { g: ["#E6F7F3", "#34D399", "#0E7C6B"], stroke: "#0A5C51", fiss: "#0A5C51", dot: "#0E7C6B" },
};
const LEGEND: { kind: Kind; label: string }[] = [
  { kind: "caries", label: "Caries" }, { kind: "procedure", label: "Procedure" }, { kind: "condition", label: "Condition" },
  { kind: "crown", label: "Crown" }, { kind: "extraction", label: "Extraction" }, { kind: "other", label: "Other" },
];
// When a tooth has several findings, the most clinically urgent one sets its colour.
const PRIORITY: Kind[] = ["caries", "extraction", "condition", "crown", "procedure", "other"];

const UPPER_GUM = spline(UPPER.map((f) => [GEO[f].cx, GEO[f].cy] as Pt), false);
const LOWER_GUM = spline(LOWER.map((f) => [GEO[f].cx, GEO[f].cy] as Pt), false);

interface Props {
  findings: ToothFinding[];
  toothSystem?: ToothSystem;
}

export function ToothChart({ findings, toothSystem = "FDI" }: Props) {
  const styles = useStyles(stylesFactory);
  const [sel, setSel] = useState<string | null>(null);
  const uid = useId().replace(/[^a-zA-Z0-9]/g, "");

  const byTooth = useMemo(() => {
    const m = new Map<string, ToothFinding[]>();
    for (const f of findings) {
      const k = String(f.tooth_fdi).replace(/[^0-9]/g, "");
      if (!GEO[k]) continue;
      m.set(k, [...(m.get(k) ?? []), f]);
    }
    return m;
  }, [findings]);
  const kindOf = (f: string): Kind => {
    const l = byTooth.get(f);
    if (!l) return "none";
    return PRIORITY.find((k) => l.some((x) => x.type === k)) ?? "other";
  };
  const usedKinds = new Set([...byTooth.keys()].map(kindOf));
  const legend = LEGEND.filter((l) => usedKinds.has(l.kind) || ["caries", "procedure", "condition"].includes(l.kind));

  const tooth = (f: string) => {
    const g = GEO[f], S = SHAPES[shapeKey(f)], ax = g.md / 2, by = g.bl / 2;
    const sc = (pts: Pt[]) => pts.map(([x, y]) => [x * ax, y * by] as Pt);
    const fd = byTooth.get(f), kind = kindOf(f), P = PAINT[kind];
    const outline = spline(sc(S.o), true);
    const d = g.bl / 2 + 44, lx = g.cx + g.nx * d, ly = g.cy + g.ny * d;
    const k = g.bl / 2 + 10, bx = g.cx - g.nx * k, byy = g.cy - g.ny * k - g.md * 0.32;
    return (
      <G key={f} onPress={() => setSel((s) => (s === f ? null : f))}>
        <G transform={`translate(${g.cx} ${g.cy}) rotate(${r1(g.rot)})${g.mirror ? " scale(-1 1)" : ""}`}>
          {sel === f && <Path d={outline} transform="scale(1.22)" fill="rgba(14,124,107,0.08)" stroke="#0E7C6B" strokeWidth={5} />}
          {/* soft drop shadow (SVG filters are not supported on native) */}
          <Path d={outline} transform="translate(0 6)" fill="#5B4A2A" opacity={0.14} />
          <Path d={outline} fill={`url(#${uid}-${kind})`} stroke={P.stroke} strokeWidth={3} />
          {S.c.map(([x, y, rx, ry], i) => (
            <Ellipse key={i} cx={r1(x * ax)} cy={r1(y * by)} rx={r1(rx * ax)} ry={r1(ry * by)} fill="#fff" opacity={kind === "none" ? 0.55 : 0.28} />
          ))}
          {S.f.map((line, i) => (
            <Path key={i} d={spline(sc(line), false)} fill="none" stroke={P.fiss} strokeWidth={3.2} strokeLinecap="round" opacity={0.8} />
          ))}
        </G>
        <SvgText x={r1(lx)} y={r1(ly) + 12} textAnchor="middle" fontSize={34} fontWeight={fd ? "700" : "500"} fill={fd ? P.stroke : "#6B7280"}>
          {toothLabel(f, toothSystem)}
        </SvgText>
        {fd && fd.length > 1 && (
          <>
            <Circle cx={r1(bx)} cy={r1(byy)} r={19} fill="#1F2937" stroke="#fff" strokeWidth={4} />
            <SvgText x={r1(bx)} y={r1(byy) + 8} textAnchor="middle" fontSize={22} fontWeight="700" fill="#fff">
              {fd.length}
            </SvgText>
          </>
        )}
      </G>
    );
  };

  const selFindings = sel ? byTooth.get(sel) : undefined;
  return (
    <View>
      <View style={styles.metaRow}>
        <Text style={styles.meta}>
          {byTooth.size} {byTooth.size === 1 ? "tooth" : "teeth"} with findings
        </Text>
        <Text style={styles.meta}>Tap a tooth for details</Text>
      </View>
      <View style={styles.chartBox}>
        <Svg viewBox="90 100 990 1820" width="100%" style={{ aspectRatio: 990 / 1820 }} accessibilityLabel="Tooth chart">
          <Defs>
            {(Object.keys(PAINT) as Kind[]).map((k) => (
              <RadialGradient key={k} id={`${uid}-${k}`} cx="42%" cy="38%" r="70%">
                <Stop offset="0" stopColor={PAINT[k].g[0]} />
                <Stop offset="0.55" stopColor={PAINT[k].g[1]} />
                <Stop offset="1" stopColor={PAINT[k].g[2]} />
              </RadialGradient>
            ))}
          </Defs>
          <Path d={UPPER_GUM} fill="none" stroke="#F6D5D2" strokeWidth={150} strokeLinecap="round" opacity={0.55} />
          <Path d={LOWER_GUM} fill="none" stroke="#F6D5D2" strokeWidth={140} strokeLinecap="round" opacity={0.55} />
          <Line x1={MID} y1={560} x2={MID} y2={1480} stroke="#D5DBE0" strokeWidth={3} strokeDasharray="10 12" />
          <Line x1={140} y1={1027} x2={1030} y2={1027} stroke="#D5DBE0" strokeWidth={3} />
          <SvgText x={MID} y={654} textAnchor="middle" fontSize={40} fontWeight="700" letterSpacing={6} fill="#9AA4B2">UPPER</SvgText>
          <SvgText x={MID} y={1434} textAnchor="middle" fontSize={40} fontWeight="700" letterSpacing={6} fill="#9AA4B2">LOWER</SvgText>
          <SvgText x={150} y={1012} fontSize={34} fontWeight="700" fill="#9AA4B2">R</SvgText>
          <SvgText x={1020} y={1012} textAnchor="end" fontSize={34} fontWeight="700" fill="#9AA4B2">L</SvgText>
          {[...UPPER, ...LOWER].map(tooth)}
        </Svg>
      </View>

      <View style={styles.legend}>
        {legend.map((l) => (
          <View key={l.kind} style={styles.legendItem}>
            <View style={[styles.dot, { backgroundColor: PAINT[l.kind].dot }]} />
            <Text style={styles.legendText}>{l.label}</Text>
          </View>
        ))}
        <View style={styles.legendItem}>
          <View style={[styles.dot, { backgroundColor: PAINT.none.dot, borderWidth: 1, borderColor: PAINT.none.stroke }]} />
          <Text style={styles.legendText}>No findings</Text>
        </View>
      </View>

      {sel && (
        <Pressable onPress={() => setSel(null)} style={styles.finding} accessibilityRole="button" accessibilityHint="Closes tooth details">
          <Text style={styles.findingTitle}>
            Tooth {toothLabel(sel, toothSystem)} · {toothName(sel)}
          </Text>
          {selFindings ? (
            selFindings.map((x, i) => (
              <View key={i} style={styles.findingRow}>
                <View style={[styles.dot, { backgroundColor: PAINT[x.type]?.dot ?? PAINT.other.dot, marginTop: 5 }]} />
                <Text style={styles.findingText}>
                  {x.finding}
                  {x.surface ? ` (${x.surface})` : ""}
                </Text>
              </View>
            ))
          ) : (
            <Text style={styles.meta}>No findings recorded</Text>
          )}
        </Pressable>
      )}
    </View>
  );
}

const stylesFactory = (colors: ThemeColors, isDark: boolean) =>
  StyleSheet.create({
    metaRow: { flexDirection: "row", justifyContent: "space-between", marginBottom: 6 },
    meta: { fontSize: 12, color: colors.textSecondary },
    chartBox: {
      borderRadius: 14,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: isDark ? "#F7F8F6" : "#FCFCFA",
      padding: 6,
    },
    legend: { flexDirection: "row", flexWrap: "wrap", gap: 12, marginTop: 10 },
    legendItem: { flexDirection: "row", alignItems: "center", gap: 5 },
    legendText: { fontSize: 12, color: colors.textSecondary },
    dot: { width: 9, height: 9, borderRadius: 5 },
    finding: {
      marginTop: 10,
      padding: 12,
      borderRadius: 12,
      backgroundColor: isDark ? "rgba(14,124,107,0.14)" : "#EEF6F4",
      borderWidth: 1,
      borderColor: colors.border,
      gap: 6,
    },
    findingTitle: { fontSize: 14, fontWeight: "700", color: colors.text },
    findingRow: { flexDirection: "row", gap: 8 },
    findingText: { flex: 1, fontSize: 13.5, color: colors.text, lineHeight: 19 },
  });
