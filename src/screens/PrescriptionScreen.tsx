import React from "react";
import { View, Text, StyleSheet, ScrollView, TouchableOpacity } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useNavigation } from "@react-navigation/native";
import { AppTheme, BorderRadius, Spacing } from "../theme";
import { TabBarIcon } from "../components/TabBarIcon";

export function PrescriptionScreen() {
  const navigation = useNavigation();
  return (
    <SafeAreaView style={styles.container} edges={["top"]}>
      <ScrollView
        style={styles.scrollView}
        contentContainerStyle={styles.scrollContent}
      >
        <View style={styles.header}>
          <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backButton}>
            <TabBarIcon name="arrow-back" color={AppTheme.colors.text} size={24} />
          </TouchableOpacity>
          <View>
            <Text style={styles.title}>Prescription (Rx Help)</Text>
            <Text style={styles.subtitle}>
              Prescription content coming soon...
            </Text>
          </View>
        </View>
        <View style={styles.content}>
          <Text style={styles.placeholder}>
            Prescription content coming soon...
          </Text>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: AppTheme.colors.background,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: AppTheme.colors.primary,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.lg,
    borderBottomWidth: 1,
    borderRadius: BorderRadius.md,
    borderBottomColor: AppTheme.colors.border,
  },
  backButton: {
    marginRight: Spacing.md,
  },
  scrollContent: {
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.lg,
  },
  scrollView: {
    flex: 1,
  },
  subtitle: {
    fontSize: 16,
    color: AppTheme.colors.textSecondary,
    marginTop: Spacing.xs,
  },
  title: {
    fontSize: 24,
    fontWeight: "bold",
    color: AppTheme.colors.text,
  },
  content: {
    marginTop: Spacing.md,
  },
  placeholder: {
    fontSize: 16,
    color: AppTheme.colors.textSecondary,
    textAlign: "center",
  },
});
