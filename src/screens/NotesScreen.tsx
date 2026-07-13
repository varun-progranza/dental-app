import React, { useState } from "react";
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Switch,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { AppTheme, Spacing, BorderRadius } from "../theme";
import { Card } from "../components/Card";
import { Button } from "../components/Button";
import { TextInput } from "../components/TextInput";
import {
  MOCK_PATIENTS,
  MOCK_TEMPLATES,
  MOCK_SPECIALTIES,
  RECORDING_GUIDE,
  MOCK_CLINICAL_ADVISOR,
} from "../constants/mockData";

export function NotesScreen() {
  const [selectedPatient, setSelectedPatient] = useState<string>("");
  const [selectedTemplate, setSelectedTemplate] = useState<string>("");
  const [selectedSpecialty, setSelectedSpecialty] = useState<string>("");
  const [hipaaConsent, setHipaaConsent] = useState<boolean>(false);
  const [dictationText, setDictationText] = useState<string>("");
  const [isRecording, setIsRecording] = useState<boolean>(false);

  return (
    <SafeAreaView style={styles.container} edges={["top"]}>
      {/* Fixed Header */}

      <ScrollView
        style={styles.scrollView}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.header}>
          <Text style={styles.headerTitle}>Nurvivo AI Note</Text>
          <Text style={styles.headerSubtitle}>Recording for Varun</Text>
        </View>

        {/* Recording Section */}
        <Card style={styles.card} variant="elevated">
          <Text style={styles.sectionTitle}>Recording Details</Text>

          {/* Patient Selection */}
          <View style={styles.fieldContainer}>
            <Text style={styles.label}>Patient</Text>
            <View style={styles.dropdownContainer}>
              <TouchableOpacity style={styles.dropdown}>
                <Text style={styles.dropdownText}>
                  {selectedPatient || "Select Patient"}
                </Text>
              </TouchableOpacity>
            </View>
          </View>

          {/* HIPAA Consent */}
          <View style={styles.switchContainer}>
            <Text style={styles.switchLabel}>HIPAA Consent</Text>
            <Switch
              value={hipaaConsent}
              onValueChange={setHipaaConsent}
              trackColor={{
                false: AppTheme.colors.muted,
                true: AppTheme.colors.primaryScale[300],
              }}
              thumbColor={
                hipaaConsent
                  ? AppTheme.colors.primaryScale[600]
                  : AppTheme.colors.surface
              }
            />
          </View>

          {/* Note Template */}
          <View style={styles.fieldContainer}>
            <Text style={styles.label}>Note Template</Text>
            <View style={styles.dropdownContainer}>
              <TouchableOpacity style={styles.dropdown}>
                <Text style={styles.dropdownText}>
                  {selectedTemplate || "Select Template"}
                </Text>
              </TouchableOpacity>
            </View>
          </View>

          {/* Specialty */}
          <View style={styles.fieldContainer}>
            <Text style={styles.label}>Specialty</Text>
            <View style={styles.dropdownContainer}>
              <TouchableOpacity style={styles.dropdown}>
                <Text style={styles.dropdownText}>
                  {selectedSpecialty || "Select Specialty"}
                </Text>
              </TouchableOpacity>
            </View>
          </View>

          {/* Recording Guide */}
          <View style={styles.guideContainer}>
            <Text style={styles.guideTitle}>{RECORDING_GUIDE.title}</Text>
            {RECORDING_GUIDE.items.map((item, index) => (
              <View key={index} style={styles.guideItem}>
                <Text style={styles.guideBullet}>•</Text>
                <Text style={styles.guideItemText}>{item}</Text>
              </View>
            ))}
          </View>

          {/* Dictation Area */}
          <TextInput
            label="Dictation"
            placeholder="Start dictating your note..."
            value={dictationText}
            onChangeText={setDictationText}
            multiline
            numberOfLines={6}
            style={styles.textInput}
          />

          {/* Action Buttons */}
          <View style={styles.buttonContainer}>
            <Button
              title={isRecording ? "Stop Recording" : "Start Recording"}
              onPress={() => setIsRecording(!isRecording)}
              variant={isRecording ? "secondary" : "primary"}
              style={styles.button}
            />
            <Button
              title="Re-format Note"
              onPress={() => {}}
              variant="outline"
              style={styles.button}
            />
          </View>
        </Card>

        {/* AI Note Section */}
        <Card style={styles.card} variant="elevated">
          <Text style={styles.sectionTitle}>AI Note</Text>

          {/* Subjective */}
          <View style={styles.soapSection}>
            <View style={styles.soapHeader}>
              <View
                style={[
                  styles.soapBadge,
                  { backgroundColor: AppTheme.colors.primaryScale[100] },
                ]}
              >
                <Text style={styles.soapBadgeText}>S</Text>
              </View>
              <Text style={styles.soapTitle}>Subjective</Text>
            </View>
            <Text style={styles.soapContent}>
              Patient presents with tooth pain in the lower right quadrant for
              the past 3 days. Reports sensitivity to hot and cold. No swelling
              noted.
            </Text>
          </View>

          {/* Objective */}
          <View style={styles.soapSection}>
            <View style={styles.soapHeader}>
              <View
                style={[
                  styles.soapBadge,
                  { backgroundColor: AppTheme.colors.success[100] },
                ]}
              >
                <Text style={styles.soapBadgeText}>O</Text>
              </View>
              <Text style={styles.soapTitle}>Objective</Text>
            </View>
            <Text style={styles.soapContent}>
              Clinical examination reveals deep caries on tooth #30. Percussion
              test positive. No mobility observed. Periodontal pockets within
              normal limits.
            </Text>
          </View>

          {/* Assessment */}
          <View style={styles.soapSection}>
            <View style={styles.soapHeader}>
              <View
                style={[
                  styles.soapBadge,
                  { backgroundColor: AppTheme.colors.warning[100] },
                ]}
              >
                <Text style={styles.soapBadgeText}>A</Text>
              </View>
              <Text style={styles.soapTitle}>Assessment</Text>
            </View>
            <Text style={styles.soapContent}>
              Symptomatic irreversible pulpitis tooth #30. Recommended root
              canal therapy.
            </Text>
          </View>
        </Card>

        {/* AI Clinical Advisor Section */}
        <Card style={styles.card} variant="elevated">
          <Text style={styles.sectionTitle}>AI Clinical Advisor</Text>

          <View style={styles.advisorItem}>
            <Text style={styles.advisorLabel}>Incident-to Billing</Text>
            <View style={styles.advisorStatusContainer}>
              <View style={styles.statusDot} />
              <Text style={styles.advisorValue}>
                {MOCK_CLINICAL_ADVISOR.incidentToBilling}
              </Text>
            </View>
          </View>

          <View style={styles.advisorItem}>
            <Text style={styles.advisorLabel}>Revenue Impact</Text>
            <Text style={styles.advisorValue}>
              {MOCK_CLINICAL_ADVISOR.revenueImpact}
            </Text>
          </View>
        </Card>

        {/* Complete Button */}
        <View style={styles.completeButtonContainer}>
          <Button
            title="Complete & Start New Visit"
            onPress={() => {}}
            variant="primary"
            style={styles.completeButton}
          />
        </View>

        <View style={styles.bottomSpacing} />
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: AppTheme.colors.background,
  },
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.lg,
  },
  header: {
    backgroundColor: AppTheme.colors.primary,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.lg,
    borderBottomWidth: 1,
    borderRadius: BorderRadius.md,
    borderBottomColor: AppTheme.colors.border,
  },
  headerTitle: {
    fontSize: 24,
    fontWeight: "bold",
    color: AppTheme.colors.text,
  },
  headerSubtitle: {
    fontSize: 16,
    color: AppTheme.colors.textSecondary,
    marginTop: Spacing.xs,
  },
  card: {
    marginTop: Spacing.md,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: "bold",
    color: AppTheme.colors.text,
    marginBottom: Spacing.md,
  },
  fieldContainer: {
    marginBottom: Spacing.md,
  },
  label: {
    fontSize: 14,
    fontWeight: "600",
    color: AppTheme.colors.text,
    marginBottom: Spacing.sm,
  },
  dropdownContainer: {
    marginBottom: Spacing.sm,
  },
  dropdown: {
    backgroundColor: AppTheme.colors.surface,
    borderWidth: 1,
    borderColor: AppTheme.colors.border,
    borderRadius: BorderRadius.md,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.md,
    minHeight: 48,
    justifyContent: "center",
  },
  dropdownText: {
    fontSize: 16,
    color: AppTheme.colors.text,
  },
  switchContainer: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: Spacing.md,
    paddingVertical: Spacing.sm,
  },
  switchLabel: {
    fontSize: 14,
    fontWeight: "600",
    color: AppTheme.colors.text,
  },
  guideContainer: {
    backgroundColor: AppTheme.colors.primaryScale[800],
    borderRadius: BorderRadius.md,
    padding: Spacing.md,
    marginBottom: Spacing.md,
  },
  guideTitle: {
    fontSize: 14,
    fontWeight: "bold",
    color: AppTheme.colors.text,
    marginBottom: Spacing.sm,
  },
  guideItem: {
    flexDirection: "row",
    marginBottom: Spacing.xs,
  },
  guideBullet: {
    fontSize: 16,
    color: AppTheme.colors.primary,
    marginRight: Spacing.sm,
  },
  guideItemText: {
    fontSize: 14,
    color: AppTheme.colors.textSecondary,
    flex: 1,
  },
  textInput: {
    marginBottom: Spacing.md,
  },
  buttonContainer: {
    gap: Spacing.sm,
  },
  button: {
    width: "100%",
  },
  soapSection: {
    marginBottom: Spacing.lg,
  },
  soapHeader: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: Spacing.sm,
  },
  soapBadge: {
    width: 32,
    height: 32,
    borderRadius: 16,
    justifyContent: "center",
    alignItems: "center",
    marginRight: Spacing.sm,
  },
  soapBadgeText: {
    fontSize: 14,
    fontWeight: "bold",
    color: AppTheme.colors.primaryScale[700],
  },
  soapTitle: {
    fontSize: 16,
    fontWeight: "600",
    color: AppTheme.colors.text,
  },
  soapContent: {
    fontSize: 14,
    color: AppTheme.colors.textSecondary,
    lineHeight: 20,
    paddingLeft: Spacing.xl,
  },
  advisorItem: {
    marginBottom: Spacing.md,
    paddingBottom: Spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: AppTheme.colors.border,
  },
  advisorLabel: {
    fontSize: 14,
    fontWeight: "600",
    color: AppTheme.colors.text,
    marginBottom: Spacing.xs,
  },
  advisorValue: {
    fontSize: 14,
    color: AppTheme.colors.textSecondary,
  },
  advisorStatusContainer: {
    flexDirection: "row",
    alignItems: "center",
  },
  statusDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: AppTheme.colors.success[500],
    marginRight: Spacing.sm,
  },
  completeButtonContainer: {
    margin: Spacing.md,
  },
  completeButton: {
    width: "100%",
  },
  bottomSpacing: {
    height: Spacing.xl,
  },
});
