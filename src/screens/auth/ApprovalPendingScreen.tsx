import React from "react";
import { Linking, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { ThemeColors, useAppTheme, useStyles } from "../../theme";
import { NurvivoLogo } from "../../components/NurvivoLogo";
import { Button } from "../../components/Button";
import { useAuth } from "../../context/AuthContext";

/** Mirrors the web ApprovalPending page for signed-in accounts that aren't approved yet. */
export function ApprovalPendingScreen() {
  const styles = useStyles(stylesFactory);
  const { colors } = useAppTheme();
  const { user, signOut } = useAuth();
  // API answers 3.3: "pending" waits for review; "rejected" needs support. The gate is client-side only.
  const rejected = user?.approvalStatus === "rejected";
  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.card}>
        <View style={styles.logo}>
          <NurvivoLogo width={190} />
        </View>
        {rejected ? (
          <>
            <View style={styles.heading}>
              <Ionicons name="close-circle-outline" size={20} color={colors.error[600]} />
              <Text style={styles.headingText}>Access Not Approved</Text>
            </View>
            <View style={[styles.notice, styles.noticeRejected]}>
              <Text style={styles.noticeText}>
                Your access request for <Text style={styles.bold}>{user?.email}</Text> wasn't approved. If you think this is a mistake,
                please contact Nurvivo support.
              </Text>
            </View>
            <Button title="Contact Support" onPress={() => Linking.openURL("mailto:support@nurvivo.com?subject=Access%20request")} />
          </>
        ) : (
          <>
            <View style={styles.heading}>
              <Ionicons name="time-outline" size={20} color="#D97706" />
              <Text style={styles.headingText}>Account Pending Approval</Text>
            </View>
            <View style={styles.notice}>
              <Text style={styles.noticeText}>
                Your account is currently being reviewed by our team. This typically takes 1-2 business days.
              </Text>
            </View>
            <View style={styles.line}>
              <Ionicons name="shield-checkmark-outline" size={16} color={colors.primary} />
              <Text style={styles.lineText}>We verify all accounts to ensure PHIPA compliance</Text>
            </View>
            <View style={styles.line}>
              <Ionicons name="mail-outline" size={16} color={colors.primary} />
              <Text style={styles.lineText}>
                You'll receive an email at <Text style={styles.bold}>{user?.email}</Text> once approved
              </Text>
            </View>
            <Text style={styles.small}>As a founding member, you'll get exclusive early access and special pricing.</Text>
          </>
        )}
        <Button title="Sign Out" variant="outline" onPress={signOut} />
      </View>
    </SafeAreaView>
  );
}

const stylesFactory = (colors: ThemeColors, isDark: boolean) =>
  StyleSheet.create({
    container: { flex: 1, backgroundColor: colors.background, justifyContent: "center", padding: 20 },
    card: { backgroundColor: colors.surface, borderRadius: 20, borderWidth: 1, borderColor: colors.border, padding: 24, gap: 16 },
    logo: { alignItems: "center" },
    heading: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8 },
    headingText: { fontSize: 16, fontWeight: "700", color: isDark ? "#FBBF24" : "#D97706" },
    noticeRejected: { backgroundColor: isDark ? "rgba(220,38,38,0.12)" : "#FEF2F2", borderColor: isDark ? "rgba(220,38,38,0.4)" : "#FCA5A5" },
    notice: { backgroundColor: isDark ? "rgba(217,119,6,0.15)" : "#FFFBEB", borderColor: isDark ? "#92400E" : "#FDE68A", borderWidth: 1, borderRadius: 12, padding: 14 },
    noticeText: { fontSize: 14, lineHeight: 20, textAlign: "center", color: isDark ? "#FDE68A" : "#92400E" },
    line: { flexDirection: "row", alignItems: "center", gap: 10 },
    lineText: { flex: 1, fontSize: 14, color: colors.textSecondary },
    bold: { fontWeight: "700", color: colors.text },
    small: { fontSize: 12, textAlign: "center", color: colors.textSecondary },
  });
