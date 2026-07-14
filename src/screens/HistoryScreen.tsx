import React from "react";
import { View, Text, StyleSheet, ScrollView } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useStyles, BorderRadius, Spacing, ThemeColors } from "../theme";

export function HistoryScreen() {
  const styles = useStyles(stylesFactory);
  return (
    <SafeAreaView style={styles.container} edges={["top"]}>
      <ScrollView
        style={styles.scrollView}
        contentContainerStyle={styles.scrollContent}
      >
        <View style={styles.header}>
          <Text style={styles.title}>History</Text>
          <Text style={styles.subtitle}>History content coming soon ...</Text>
        </View>
        <View style={styles.content}>
          <Text style={styles.placeholder}>
            History content coming soon...
          </Text>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const stylesFactory = (colors: ThemeColors) => StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  header: {
    backgroundColor: colors.primary,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.lg,
    borderBottomWidth: 1,
    borderRadius: BorderRadius.md,
    borderBottomColor: colors.border,
  },
  scrollContent: {
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.lg,
  },
  subtitle: {
    fontSize: 16,
    color: colors.textSecondary,
    marginTop: Spacing.xs,
  },
  scrollView: {
    flex: 1,
  },
  title: {
    fontSize: 24,
    fontWeight: "bold",
    color: colors.text,
  },
  content: {
    marginTop: Spacing.md,
  },
  placeholder: {
    fontSize: 16,
    color: colors.textSecondary,
    textAlign: "center",
  },
});
