import React, { useState } from "react";
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Switch,
  Modal,
  FlatList,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { MaterialIcons } from "@expo/vector-icons";
import {
  useStyles,
  useAppTheme,
  Spacing,
  BorderRadius,
  ThemeColors,
} from "../theme";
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
  const { colors, isDark } = useAppTheme();
  const styles = useStyles(stylesFactory);
  const [selectedPatient, setSelectedPatient] = useState<string>("");
  const [patients, setPatients] = useState(MOCK_PATIENTS);
  const [isPatientModalVisible, setIsPatientModalVisible] = useState(false);
  const [isAddingNewPatient, setIsAddingNewPatient] = useState(false);
  const [newPatientName, setNewPatientName] = useState("");
  const [newPatientAge, setNewPatientAge] = useState("");
  const [newPatientGender, setNewPatientGender] = useState<
    "Male" | "Female" | "Other"
  >("Male");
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
              <TouchableOpacity
                style={styles.dropdown}
                onPress={() => setIsPatientModalVisible(true)}
              >
                <Text style={styles.dropdownText}>
                  {selectedPatient || "Select Patient"}
                </Text>
              </TouchableOpacity>
            </View>
          </View>

          {/* HIPAA Consent */}
          <TouchableOpacity
            style={styles.hipaaContainer}
            onPress={() => setHipaaConsent(!hipaaConsent)}
            activeOpacity={0.8}
          >
            <MaterialIcons
              name={hipaaConsent ? "check-box" : "check-box-outline-blank"}
              size={22}
              color={colors.warning[600]}
              style={styles.hipaaCheckbox}
            />
            <Text style={styles.hipaaText}>
              <Text style={styles.hipaaLabel}>HIPAA Consent: </Text>
              Patient has given verbal consent for AI-assisted recording and
              transcription of this visit.
            </Text>
          </TouchableOpacity>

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
                  { backgroundColor: colors.primaryScale[100] },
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
                  { backgroundColor: colors.success[100] },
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
                  { backgroundColor: colors.warning[100] },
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

      {/* Patient Selection Modal */}
      <Modal
        visible={isPatientModalVisible}
        animationType="slide"
        transparent={true}
        onRequestClose={() => setIsPatientModalVisible(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>
                {isAddingNewPatient ? "Add New Patient" : "Select Patient"}
              </Text>
              <TouchableOpacity
                onPress={() => {
                  setIsPatientModalVisible(false);
                  setIsAddingNewPatient(false);
                  setNewPatientName("");
                  setNewPatientAge("");
                  setNewPatientGender("Male");
                }}
              >
                <Text style={styles.closeButton}>Close</Text>
              </TouchableOpacity>
            </View>

            {isAddingNewPatient ? (
              <View style={styles.addPatientForm}>
                <TextInput
                  label="Patient Name"
                  placeholder="Enter patient name"
                  value={newPatientName}
                  onChangeText={setNewPatientName}
                />

                <View style={styles.formRow}>
                  <View style={styles.formCol}>
                    <TextInput
                      label="Age"
                      placeholder="e.g. 35"
                      value={newPatientAge}
                      onChangeText={setNewPatientAge}
                      keyboardType="number-pad"
                    />
                  </View>
                  <View style={styles.formCol}>
                    <Text style={styles.label}>Gender</Text>
                    <View style={styles.genderContainer}>
                      {["Male", "Female"].map((gender) => (
                        <TouchableOpacity
                          key={gender}
                          style={[
                            styles.genderOption,
                            newPatientGender === gender &&
                              styles.genderOptionSelected,
                          ]}
                          onPress={() => setNewPatientGender(gender as any)}
                        >
                          <Text
                            style={[
                              styles.genderOptionText,
                              newPatientGender === gender &&
                                styles.genderOptionTextSelected,
                            ]}
                          >
                            {gender}
                          </Text>
                        </TouchableOpacity>
                      ))}
                    </View>
                  </View>
                </View>

                <Button
                  title="Add Patient"
                  onPress={() => {
                    if (newPatientName.trim()) {
                      const newPatient = {
                        id: String(Date.now()),
                        name: newPatientName,
                        age: parseInt(newPatientAge) || 0,
                        gender: newPatientGender,
                      } as any;
                      setPatients([...patients, newPatient]);
                      setSelectedPatient(newPatientName);
                      setIsPatientModalVisible(false);
                      setIsAddingNewPatient(false);
                      setNewPatientName("");
                      setNewPatientAge("");
                      setNewPatientGender("Male");
                    }
                  }}
                  variant="primary"
                  style={{ marginTop: Spacing.md }}
                />
                <Button
                  title="Back to List"
                  onPress={() => setIsAddingNewPatient(false)}
                  variant="outline"
                  style={{ marginTop: Spacing.sm }}
                />
              </View>
            ) : (
              <FlatList
                data={patients}
                keyExtractor={(item) => item.id}
                renderItem={({ item }) => (
                  <TouchableOpacity
                    style={styles.patientListItem}
                    onPress={() => {
                      setSelectedPatient(item.name);
                      setIsPatientModalVisible(false);
                    }}
                  >
                    <Text style={styles.patientName}>{item.name}</Text>
                    <Text style={styles.patientDetails}>
                      {item.age} yrs • {item.gender}
                    </Text>
                  </TouchableOpacity>
                )}
                ListFooterComponent={
                  <TouchableOpacity
                    style={styles.addPatientButton}
                    onPress={() => setIsAddingNewPatient(true)}
                  >
                    <Text style={styles.addPatientButtonText}>
                      + Add New Patient
                    </Text>
                  </TouchableOpacity>
                }
              />
            )}
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const stylesFactory = (colors: ThemeColors, isDark: boolean) =>
  StyleSheet.create({
    container: {
      flex: 1,
      backgroundColor: colors.background,
    },
    scrollView: {
      flex: 1,
    },
    scrollContent: {
      paddingHorizontal: Spacing.md,
      paddingVertical: Spacing.lg,
    },
    header: {
      backgroundColor: colors.primary,
      paddingHorizontal: Spacing.md,
      paddingVertical: Spacing.lg,
      borderBottomWidth: 1,
      borderRadius: BorderRadius.md,
      borderBottomColor: colors.border,
    },
    headerTitle: {
      fontSize: 24,
      fontWeight: "bold",
      color: colors.text,
    },
    headerSubtitle: {
      fontSize: 16,
      color: colors.textSecondary,
      marginTop: Spacing.xs,
    },
    card: {
      marginTop: Spacing.md,
    },
    sectionTitle: {
      fontSize: 18,
      fontWeight: "bold",
      color: colors.text,
      marginBottom: Spacing.md,
    },
    fieldContainer: {
      marginBottom: Spacing.md,
    },
    label: {
      fontSize: 14,
      fontWeight: "600",
      color: colors.text,
      marginBottom: Spacing.sm,
    },
    dropdownContainer: {
      marginBottom: Spacing.sm,
    },
    dropdown: {
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: BorderRadius.md,
      paddingHorizontal: Spacing.md,
      paddingVertical: Spacing.md,
      minHeight: 48,
      justifyContent: "center",
    },
    dropdownText: {
      fontSize: 16,
      color: colors.text,
    },
    hipaaContainer: {
      flexDirection: "row",
      alignItems: "flex-start",
      marginBottom: Spacing.md,
      backgroundColor: colors.warning[50],
      padding: Spacing.md,
      borderRadius: BorderRadius.md,
      borderWidth: 1,
      borderColor: colors.warning[100],
    },
    hipaaCheckbox: {
      marginRight: Spacing.sm,
      marginTop: -2,
    },
    hipaaText: {
      flex: 1,
      fontSize: 14,
      color: colors.warning[600],
      lineHeight: 20,
    },
    hipaaLabel: {
      fontWeight: "bold",
    },
    guideContainer: {
      backgroundColor: isDark ? colors.primaryScale[800] : colors.primaryScale[50],
      borderRadius: BorderRadius.md,
      padding: Spacing.md,
      marginBottom: Spacing.md,
    },
    guideTitle: {
      fontSize: 14,
      fontWeight: "bold",
      color: colors.text,
      marginBottom: Spacing.sm,
    },
    guideItem: {
      flexDirection: "row",
      marginBottom: Spacing.xs,
    },
    guideBullet: {
      fontSize: 16,
      color: colors.primary,
      marginRight: Spacing.sm,
    },
    guideItemText: {
      fontSize: 14,
      color: colors.textSecondary,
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
      color: colors.primaryScale[700],
    },
    soapTitle: {
      fontSize: 16,
      fontWeight: "600",
      color: colors.text,
    },
    soapContent: {
      fontSize: 14,
      color: colors.textSecondary,
      lineHeight: 20,
      paddingLeft: Spacing.xl,
    },
    advisorItem: {
      marginBottom: Spacing.md,
      paddingBottom: Spacing.md,
      borderBottomWidth: 1,
      borderBottomColor: colors.border,
    },
    advisorLabel: {
      fontSize: 14,
      fontWeight: "600",
      color: colors.text,
      marginBottom: Spacing.xs,
    },
    advisorValue: {
      fontSize: 14,
      color: colors.textSecondary,
    },
    advisorStatusContainer: {
      flexDirection: "row",
      alignItems: "center",
    },
    statusDot: {
      width: 8,
      height: 8,
      borderRadius: 4,
      backgroundColor: colors.success[500],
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
    modalOverlay: {
      flex: 1,
      backgroundColor: "rgba(0, 0, 0, 0.5)",
      justifyContent: "flex-end",
    },
    modalContent: {
      backgroundColor: colors.surface,
      borderTopLeftRadius: BorderRadius.xl,
      borderTopRightRadius: BorderRadius.xl,
      padding: Spacing.md,
      maxHeight: "80%",
    },
    modalHeader: {
      flexDirection: "row",
      justifyContent: "space-between",
      alignItems: "center",
      marginBottom: Spacing.md,
      paddingBottom: Spacing.md,
      borderBottomWidth: 1,
      borderBottomColor: colors.border,
    },
    modalTitle: {
      fontSize: 18,
      fontWeight: "bold",
      color: colors.text,
    },
    closeButton: {
      fontSize: 16,
      color: colors.primary,
    },
    patientListItem: {
      paddingVertical: Spacing.md,
      borderBottomWidth: 1,
      borderBottomColor: colors.border,
    },
    patientName: {
      fontSize: 16,
      fontWeight: "600",
      color: colors.text,
    },
    patientDetails: {
      fontSize: 14,
      color: colors.textSecondary,
      marginTop: Spacing.xs,
    },
    addPatientButton: {
      paddingVertical: Spacing.md,
      alignItems: "center",
      marginTop: Spacing.sm,
    },
    addPatientButtonText: {
      fontSize: 16,
      fontWeight: "600",
      color: colors.primary,
    },
    addPatientForm: {
      paddingVertical: Spacing.md,
      gap: Spacing.sm,
    },
    formRow: {
      flexDirection: "row",
      gap: Spacing.md,
      marginBottom: Spacing.md,
    },
    formCol: {
      flex: 1,
    },
    genderContainer: {
      flexDirection: "row",
      gap: Spacing.sm,
      marginTop: Spacing.xs,
    },
    genderOption: {
      flex: 1,
      paddingVertical: 12,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: BorderRadius.md,
      alignItems: "center",
      backgroundColor: colors.surface,
    },
    genderOptionSelected: {
      borderColor: colors.primary,
      backgroundColor: colors.primaryScale[100],
    },
    genderOptionText: {
      fontSize: 14,
      color: colors.textSecondary,
      fontWeight: "500",
    },
    genderOptionTextSelected: {
      color: colors.primaryScale[800],
      fontWeight: "700",
    },
  });
