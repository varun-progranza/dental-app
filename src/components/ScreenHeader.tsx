import React from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { ThemeColors, useAppTheme, useStyles } from "../theme";

interface ScreenHeaderProps {
  title: string;
  subtitle?: string;
  /** Shows a back arrow (stack screens). */
  onBack?: () => void;
  /** Optional trailing element, e.g. an icon button. */
  right?: React.ReactNode;
}

/** Page title used across the app: large title + muted subtitle on the page background (matches the web). */
export function ScreenHeader({ title, subtitle, onBack, right }: ScreenHeaderProps) {
  const styles = useStyles(stylesFactory);
  const { colors } = useAppTheme();
  return (
    <View style={styles.row}>
      {onBack ? (
        <Pressable onPress={onBack} hitSlop={10} style={styles.back} accessibilityRole="button" accessibilityLabel="Back">
          <Ionicons name="arrow-back" size={24} color={colors.text} />
        </Pressable>
      ) : null}
      <View style={styles.text}>
        <Text style={[styles.title, onBack && styles.titleCompact]} accessibilityRole="header" numberOfLines={1}>
          {title}
        </Text>
        {subtitle ? <Text style={styles.subtitle}>{subtitle}</Text> : null}
      </View>
      {right}
    </View>
  );
}

const stylesFactory = (colors: ThemeColors) =>
  StyleSheet.create({
    row: { flexDirection: "row", alignItems: "center", gap: 12, marginBottom: 16 },
    back: { alignSelf: "flex-start", paddingTop: 4 },
    text: { flex: 1 },
    title: { fontSize: 28, fontWeight: "700", color: colors.text },
    titleCompact: { fontSize: 24 },
    subtitle: { fontSize: 14, color: colors.textSecondary, marginTop: 2 },
  });
