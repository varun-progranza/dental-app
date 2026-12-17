import React from "react";
import { View, Text, StyleSheet, ScrollView } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { ScreenHeader } from "../components/ScreenHeader";
import { useNavigation } from "@react-navigation/native";
import { useStyles, BorderRadius, Spacing, ThemeColors } from "../theme";

export function PrescriptionScreen() {
  const navigation = useNavigation();
  const styles = useStyles(stylesFactory);
  return (
    <SafeAreaView style={styles.container} edges={["top"]}>
      <ScrollView
        style={styles.scrollView}
        contentContainerStyle={styles.scrollContent}
      >
        <ScreenHeader title="Prescription (Rx Help)" subtitle="Prescriptions and dosing assistance" onBack={() => navigation.goBack()} />
        <View style={styles.content}>
          <Text style={styles.placeholder}>
            Prescription content coming soon...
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
  scrollContent: {
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.lg,
  },
  scrollView: {
    flex: 1,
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
