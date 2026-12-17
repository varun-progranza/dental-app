import React from "react";
import { StyleSheet, Text, View } from "react-native";
import { ThemeColors, useStyles } from "../theme";

/**
 * Renders the subset of markdown the AI note formatter produces: headings,
 * **bold**, bullet / numbered lists and paragraphs.
 */
export function MarkdownText({ text }: { text: string }) {
  const styles = useStyles(stylesFactory);
  const lines = text.replace(/\r/g, "").split("\n");

  const inline = (s: string, key: string) =>
    s.split(/(\*\*[^*]+\*\*)/g).map((part, i) =>
      part.startsWith("**") && part.endsWith("**") ? (
        <Text key={`${key}-${i}`} style={styles.bold}>
          {part.slice(2, -2)}
        </Text>
      ) : (
        part.replace(/(^|\s)[*_]([^*_]+)[*_]/g, "$1$2")
      ),
    );

  return (
    <View>
      {lines.map((raw, i) => {
        const line = raw.trimEnd();
        const key = String(i);
        if (!line.trim()) return <View key={key} style={styles.gap} />;
        const h = line.match(/^(#{1,6})\s+(.*)$/);
        if (h) return <Text key={key} style={h[1].length <= 2 ? styles.h1 : styles.h2}>{inline(h[2], key)}</Text>;
        const b = line.match(/^\s*[-*•]\s+(.*)$/);
        if (b)
          return (
            <View key={key} style={styles.row}>
              <Text style={styles.bullet}>•</Text>
              <Text style={styles.body}>{inline(b[1], key)}</Text>
            </View>
          );
        const n = line.match(/^\s*(\d+)[.)]\s+(.*)$/);
        if (n)
          return (
            <View key={key} style={styles.row}>
              <Text style={styles.bullet}>{n[1]}.</Text>
              <Text style={styles.body}>{inline(n[2], key)}</Text>
            </View>
          );
        return <Text key={key} style={styles.body}>{inline(line, key)}</Text>;
      })}
    </View>
  );
}

const stylesFactory = (colors: ThemeColors) =>
  StyleSheet.create({
    h1: { fontSize: 17, fontWeight: "700", color: colors.text, marginTop: 8, marginBottom: 4 },
    h2: { fontSize: 15, fontWeight: "700", color: colors.text, marginTop: 6, marginBottom: 2 },
    body: { flex: 1, fontSize: 15, lineHeight: 22, color: colors.text },
    bold: { fontWeight: "700" },
    row: { flexDirection: "row", gap: 8, paddingLeft: 4 },
    bullet: { fontSize: 15, lineHeight: 22, color: colors.textSecondary, minWidth: 12 },
    gap: { height: 8 },
  });
