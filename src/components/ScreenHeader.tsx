import React from "react";
import { Pressable, StyleProp, StyleSheet, Text, TextStyle, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { ThemeColors, useAppTheme, useStyles } from "../theme";
import { NurvivoLogo } from "./NurvivoLogo";

interface ScreenHeaderProps {
  title: string;
  subtitle?: string;
  /** Shows a back arrow (stack screens). */
  onBack?: () => void;
  /** Optional trailing element, e.g. an icon button. */
  right?: React.ReactNode;
}

/** Nurvivo Dental logo on its own line above a title (used on Home). */
export function HeaderLogo() {
  return (
    <View style={logoStyles.wrap}>
      <NurvivoLogo width={128} />
    </View>
  );
}

/** A screen title with the Nurvivo Dental logo on the same line, at the right. */
export function HeaderTitle({ children, style }: { children: React.ReactNode; style?: StyleProp<TextStyle> }) {
  return (
    <View style={logoStyles.titleRow}>
      <Text style={[style, logoStyles.titleText]} accessibilityRole="header" numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75}>
        {children}
      </Text>
      <NurvivoLogo width={96} />
    </View>
  );
}

const logoStyles = StyleSheet.create({
  wrap: { alignSelf: "flex-start", marginBottom: 10 },
  titleRow: { flexDirection: "row", alignItems: "center", gap: 10 },
  titleText: { flex: 1 },
});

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
        <HeaderTitle style={[styles.title, onBack && styles.titleCompact]}>{title}</HeaderTitle>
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
