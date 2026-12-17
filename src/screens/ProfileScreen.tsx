import React, { useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Image,
  KeyboardAvoidingView,
  Linking,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput as RNTextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { useNavigation } from "@react-navigation/native";
import * as ImagePicker from "expo-image-picker";
import { ThemeColors, ThemeMode, Spacing, useAppTheme, useStyles } from "../theme";
import { TextInput } from "../components/TextInput";
import { Button } from "../components/Button";
import { HeaderTitle } from "../components/ScreenHeader";
import { useAuth } from "../context/AuthContext";
import { authService, passwordProblem } from "../services/auth";
import { PlanInfo, ProfileData, profileService, ToothSystem } from "../services/profile";

const WEB_PROFILE = "https://dental.nurvivo.ai/profile";
const PHONE_RE = /^[+()\d\s.-]{7,25}$/;

type TabKey = "account" | "appearance" | "clinical" | "plan" | "security";
type IconName = keyof typeof Ionicons.glyphMap;

const TABS: { key: TabKey; label: string; icon: IconName }[] = [
  { key: "account", label: "Account", icon: "person-outline" },
  { key: "appearance", label: "Appearance", icon: "color-palette-outline" },
  { key: "clinical", label: "Clinical", icon: "medkit-outline" },
  { key: "plan", label: "Plan", icon: "card-outline" },
  { key: "security", label: "Security", icon: "lock-closed-outline" },
];

export function ProfileScreen() {
  const styles = useStyles(stylesFactory);
  const { colors } = useAppTheme();
  const navigation = useNavigation();
  const { user } = useAuth();
  const [tab, setTab] = useState<TabKey>("account");
  const [profile, setProfile] = useState<ProfileData | null>(null);
  const [loadError, setLoadError] = useState("");
  const load = () => {
    if (!user) return;
    setLoadError("");
    profileService
      .get(user)
      .then(setProfile)
      .catch((e) => setLoadError(e?.message ?? "Couldn't load your profile."));
  };
  useEffect(load, [user]);

  return (
    <SafeAreaView style={styles.safe} edges={["top"]}>
      <View style={styles.header}>
        <Pressable onPress={() => navigation.goBack()} hitSlop={10} accessibilityRole="button" accessibilityLabel="Back">
          <Ionicons name="arrow-back" size={22} color={colors.text} />
        </Pressable>
        <View style={styles.flex}>
          <HeaderTitle style={styles.title}>Profile Settings</HeaderTitle>
          <Text style={styles.subtitle}>Manage your account, preferences, and subscription</Text>
        </View>
      </View>

      <View>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.tabs}
          accessibilityRole="tablist"
        >
          {TABS.map((t) => {
            const on = t.key === tab;
            return (
              <Pressable
                key={t.key}
                onPress={() => setTab(t.key)}
                style={[styles.tab, on && styles.tabOn]}
                accessibilityRole="tab"
                accessibilityState={{ selected: on }}
              >
                <Ionicons name={t.icon} size={16} color={on ? colors.white : colors.textSecondary} />
                <Text style={[styles.tabText, on && styles.tabTextOn]}>{t.label}</Text>
              </Pressable>
            );
          })}
        </ScrollView>
      </View>

      {!profile ? (
        <View style={styles.loading}>
          {loadError ? (
            <>
              <Text style={styles.help}>{loadError}</Text>
              <Button title="Try Again" variant="outline" onPress={load} />
            </>
          ) : (
            <ActivityIndicator color={colors.primary} />
          )}
        </View>
      ) : (
        <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === "ios" ? "padding" : undefined}>
          <ScrollView
            contentContainerStyle={styles.content}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          >
            {tab === "account" && <AccountTab profile={profile} onSaved={setProfile} />}
            {tab === "appearance" && <AppearanceTab />}
            {tab === "clinical" && <ClinicalTab profile={profile} onSaved={setProfile} />}
            {tab === "plan" && <PlanTab />}
            {tab === "security" && <SecurityTab />}
            <ComplianceBadges />
          </ScrollView>
        </KeyboardAvoidingView>
      )}
    </SafeAreaView>
  );
}

// ---------------------------------------------------------------- Account

function AccountTab({ profile, onSaved }: { profile: ProfileData; onSaved: (p: ProfileData) => void }) {
  const styles = useStyles(stylesFactory);
  const { colors } = useAppTheme();
  const { user } = useAuth();
  const [form, setForm] = useState<ProfileData>(profile);
  const [errors, setErrors] = useState<Partial<Record<keyof ProfileData, string>>>({});
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const refs = {
    phone: useRef<RNTextInput>(null),
    credentials: useRef<RNTextInput>(null),
    clinicName: useRef<RNTextInput>(null),
    clinicAddress: useRef<RNTextInput>(null),
    clinicCity: useRef<RNTextInput>(null),
    clinicProvince: useRef<RNTextInput>(null),
    clinicPostal: useRef<RNTextInput>(null),
    clinicFax: useRef<RNTextInput>(null),
  };

  const dirty = JSON.stringify(form) !== JSON.stringify(profile);

  const set = (k: keyof ProfileData) => (v: string) => {
    setForm((f) => ({ ...f, [k]: v }));
    setSaved(false);
    if (errors[k]) setErrors((e) => ({ ...e, [k]: undefined }));
  };

  const next = (r: React.RefObject<RNTextInput | null>) => ({
    returnKeyType: "next" as const,
    submitBehavior: "submit" as const,
    onSubmitEditing: () => r.current?.focus(),
  });

  const pickPhoto = async () => {
    const res = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ["images"],
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.8,
    });
    if (!res.canceled && res.assets[0]) {
      setForm((f) => ({ ...f, avatarUri: res.assets[0].uri }));
      setSaved(false);
    }
  };

  const save = async () => {
    const found: typeof errors = {};
    const name = form.fullName.trim();
    if (!name) found.fullName = "Name is required";
    else if (name.length > 100) found.fullName = "Name must be less than 100 characters";
    if (form.phone.trim() && !PHONE_RE.test(form.phone.trim())) found.phone = "Enter a valid phone number";
    if (form.clinicFax.trim() && !PHONE_RE.test(form.clinicFax.trim())) found.clinicFax = "Enter a valid fax number";
    setErrors(found);
    if (Object.keys(found).length || !user) return;
    setSaving(true);
    try {
      const result = await profileService.save(user, {
        ...form,
        fullName: name,
        // trim free-text fields before saving
        ...Object.fromEntries(
          (["phone", "credentials", "clinicName", "clinicAddress", "clinicCity", "clinicProvince", "clinicPostal", "clinicFax"] as const).map(
            (k) => [k, form[k].trim()],
          ),
        ),
      });
      setForm(result);
      onSaved(result);
      setSaved(true);
    } catch (e: any) {
      Alert.alert("Couldn't save your profile", e?.message ?? "Please try again.");
    } finally {
      setSaving(false);
    }
  };

  const initial = (form.fullName.replace(/^dr\.?\s*/i, "").trim()[0] ?? "D").toUpperCase();

  return (
    <View style={styles.card}>
      <View style={styles.avatarBlock}>
        {form.avatarUri ? (
          <Image source={{ uri: form.avatarUri }} style={styles.avatar} accessibilityLabel="Profile photo" />
        ) : (
          <View style={styles.avatar}>
            <Text style={styles.avatarText}>{initial}</Text>
          </View>
        )}
        <Pressable onPress={pickPhoto} style={styles.inlineLink} accessibilityRole="button">
          <Ionicons name="cloud-upload-outline" size={16} color={colors.primary} />
          <Text style={styles.link}>Change Photo</Text>
        </Pressable>
      </View>

      <TextInput
        label="Full Name"
        placeholder="Dr. John Smith"
        value={form.fullName}
        onChangeText={set("fullName")}
        error={errors.fullName}
        autoCapitalize="words"
        textContentType="name"
        {...next(refs.phone)}
      />
      <TextInput
        label="Email"
        value={form.email}
        onChangeText={() => {}}
        editable={false}
        style={styles.readonly}
        accessibilityHint="Your login email can't be changed here"
      />
      <TextInput
        ref={refs.phone}
        label="Phone Number"
        placeholder="+1 (555) 000-0000"
        value={form.phone}
        onChangeText={set("phone")}
        error={errors.phone}
        keyboardType="phone-pad"
        textContentType="telephoneNumber"
        {...next(refs.credentials)}
      />

      <TextInput
        label="Specialty"
        placeholder="e.g. General Dentistry"
        value={form.specialty}
        onChangeText={set("specialty")}
        autoCapitalize="words"
        {...next(refs.credentials)}
      />

      <View>
        <TextInput
          ref={refs.credentials}
          label="Credentials"
          placeholder="e.g. DDS, DMD, FRCD(C)"
          value={form.credentials}
          onChangeText={set("credentials")}
          autoCapitalize="characters"
          {...next(refs.clinicName)}
        />
        <Text style={styles.help}>Shown after your name on clearance letters</Text>
      </View>

      <View style={styles.divider} />
      <View>
        <Text style={styles.sectionTitle}>Letterhead</Text>
        <Text style={styles.help}>
          Letterhead used on your letters. Once you create a clinic in Clinic Settings, its details are used instead.
        </Text>
      </View>

      <TextInput
        ref={refs.clinicName}
        label="Clinic Name"
        placeholder="e.g. Downtown Dental Centre"
        value={form.clinicName}
        onChangeText={set("clinicName")}
        textContentType="organizationName"
        {...next(refs.clinicAddress)}
      />
      <TextInput
        ref={refs.clinicAddress}
        label="Street Address"
        placeholder="123 Main Street, Suite 200"
        value={form.clinicAddress}
        onChangeText={set("clinicAddress")}
        textContentType="streetAddressLine1"
        {...next(refs.clinicCity)}
      />
      <TextInput
        ref={refs.clinicCity}
        label="City"
        placeholder="Toronto"
        value={form.clinicCity}
        onChangeText={set("clinicCity")}
        textContentType="addressCity"
        {...next(refs.clinicProvince)}
      />
      <View style={styles.row}>
        <TextInput
          ref={refs.clinicProvince}
          style={styles.flex}
          label="Province"
          placeholder="ON"
          value={form.clinicProvince}
          onChangeText={set("clinicProvince")}
          autoCapitalize="characters"
          textContentType="addressState"
          {...next(refs.clinicPostal)}
        />
        <TextInput
          ref={refs.clinicPostal}
          style={styles.flex}
          label="Postal Code"
          placeholder="M5V 2T6"
          value={form.clinicPostal}
          onChangeText={set("clinicPostal")}
          autoCapitalize="characters"
          textContentType="postalCode"
          {...next(refs.clinicFax)}
        />
      </View>
      <TextInput
        ref={refs.clinicFax}
        label="Fax Number"
        placeholder="+1 (416) 555-0100"
        value={form.clinicFax}
        onChangeText={set("clinicFax")}
        error={errors.clinicFax}
        keyboardType="phone-pad"
        returnKeyType="done"
        onSubmitEditing={save}
      />

      <View style={styles.saveRow}>
        <Button title="Save Changes" onPress={save} loading={saving} disabled={!dirty && !saving} style={styles.flex} />
        {saved && !dirty ? (
          <View style={styles.savedChip} accessibilityLiveRegion="polite">
            <Ionicons name="checkmark" size={15} color={colors.primary} />
            <Text style={styles.savedText}>Saved</Text>
          </View>
        ) : null}
      </View>

    </View>
  );
}

// ---------------------------------------------------------------- Appearance

function AppearanceTab() {
  const styles = useStyles(stylesFactory);
  const { colors, isDark, mode, setMode, liteMode, setLiteMode } = useAppTheme();
  const options: { value: ThemeMode; label: string; icon: IconName }[] = [
    { value: "light", label: "Light", icon: "sunny-outline" },
    { value: "dark", label: "Dark", icon: "moon-outline" },
    { value: "system", label: "System", icon: "phone-portrait-outline" },
  ];
  return (
    <View style={styles.card}>
      <Text style={styles.sectionTitle}>Theme</Text>
      <View style={styles.row} accessibilityRole="radiogroup">
        {options.map((o) => {
          const on = mode === o.value;
          return (
            <Pressable
              key={o.value}
              onPress={() => setMode(o.value)}
              style={[styles.themeTile, on && styles.optionOn]}
              accessibilityRole="radio"
              accessibilityState={{ checked: on }}
            >
              <Ionicons name={o.icon} size={22} color={on ? (isDark ? colors.primaryScale[300] : colors.primary) : colors.textSecondary} />
              <Text style={[styles.themeLabel, on && styles.optionLabelOn]}>{o.label}</Text>
            </Pressable>
          );
        })}
      </View>
      <View style={styles.switchRow}>
        <View style={styles.iconBadge}>
          <Ionicons name="flash-outline" size={18} color={colors.warning[600]} />
        </View>
        <View style={styles.flex}>
          <Text style={styles.rowTitle}>Lite Mode</Text>
          <Text style={styles.rowSub}>Reduce animations for better performance</Text>
        </View>
        <Switch
          value={liteMode}
          onValueChange={setLiteMode}
          trackColor={{ false: colors.border, true: colors.primary }}
          thumbColor={colors.white}
          accessibilityLabel="Lite Mode"
        />
      </View>
    </View>
  );
}

// ---------------------------------------------------------------- Clinical

function ClinicalTab({ profile, onSaved }: { profile: ProfileData; onSaved: (p: ProfileData) => void }) {
  const styles = useStyles(stylesFactory);
  const { colors } = useAppTheme();
  const { user } = useAuth();
  const [system, setSystem] = useState<ToothSystem>(profile.toothSystem);

  const choose = async (value: ToothSystem) => {
    if (!user || value === system) return;
    const prev = system;
    setSystem(value);
    try {
      onSaved(await profileService.save(user, { ...profile, toothSystem: value }));
    } catch (e: any) {
      setSystem(prev);
      Alert.alert("Couldn't save", e?.message ?? "Please try again.");
    }
  };

  const options: { value: ToothSystem; title: string; sub: string; sample: string }[] = [
    { value: "FDI", title: "FDI (International)", sub: "Two-digit (11–48) · Canada, EU, APAC", sample: "11" },
    { value: "Universal", title: "Universal (US)", sub: "Numbered 1–32 · United States", sample: "8" },
  ];

  return (
    <View style={styles.card}>
      <View>
        <Text style={styles.sectionTitle}>Clinical Preferences</Text>
        <Text style={styles.help}>Customize settings for your practice</Text>
      </View>
      <View>
        <Text style={styles.label}>Tooth numbering</Text>
        <Text style={[styles.help, { marginTop: -4, marginBottom: 10 }]}>
          Used in clinical notes, treatment plans and the tooth chart.
        </Text>
        <View style={{ gap: 10 }} accessibilityRole="radiogroup">
          {options.map((o) => {
            const on = system === o.value;
            return (
              <Pressable
                key={o.value}
                onPress={() => choose(o.value)}
                style={[styles.option, on && styles.optionOn]}
                accessibilityRole="radio"
                accessibilityState={{ checked: on }}
              >
                <View style={[styles.sample, on && styles.sampleOn]}>
                  <Text style={[styles.sampleText, on && { color: colors.white }]}>{o.sample}</Text>
                </View>
                <View style={styles.flex}>
                  <Text style={[styles.rowTitle, on && styles.optionLabelOn]}>{o.title}</Text>
                  <Text style={styles.rowSub}>{o.sub}</Text>
                </View>
                <Ionicons
                  name={on ? "radio-button-on" : "radio-button-off"}
                  size={20}
                  color={on ? colors.primary : colors.muted}
                />
              </Pressable>
            );
          })}
        </View>
      </View>
    </View>
  );
}

// ---------------------------------------------------------------- Plan

function PlanTab() {
  const styles = useStyles(stylesFactory);
  const { colors } = useAppTheme();
  const [plan, setPlan] = useState<PlanInfo | null>(null);
  const [error, setError] = useState("");
  const load = () => {
    setError("");
    profileService.plan().then(setPlan).catch((e) => setError(e?.message ?? "Couldn't load your plan."));
  };
  useEffect(load, []);
  if (error)
    return (
      <View style={styles.card}>
        <Text style={styles.help}>{error}</Text>
        <Button title="Try Again" variant="outline" onPress={load} />
      </View>
    );
  if (!plan) return <ActivityIndicator color={colors.primary} style={{ marginTop: 24 }} />;
  const STATUS: Record<string, string> = { active: "Active", trialing: "Trial", past_due: "Payment due", canceled: "Canceled", none: "No plan" };
  const status = STATUS[plan.status] ?? plan.status;
  const end = plan.periodEnd ? new Date(plan.periodEnd).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" }) : null;
  return (
    <View style={styles.card}>
      <View style={styles.rowBetween}>
        <View>
          <Text style={styles.sectionTitle}>Subscription</Text>
          <Text style={styles.help}>Manage your plan and billing</Text>
        </View>
        <View style={styles.statusChip}>
          <Text style={styles.statusText}>{status}</Text>
        </View>
      </View>
      <View style={styles.planBox}>
        <View style={styles.iconBadge}>
          <Ionicons name="ribbon-outline" size={20} color={colors.primary} />
        </View>
        <View style={styles.flex}>
          <Text style={styles.rowTitle}>{plan.name}</Text>
          {end ? <Text style={styles.rowSub}>{plan.cancelAtPeriodEnd ? `Ends ${end}` : `Renews ${end}`}</Text> : null}
        </View>
      </View>
      {plan.features.length > 0 && (
        <View style={{ gap: 8 }}>
          <Text style={styles.label}>Plan Features</Text>
          {plan.features.map((f) => (
            <View key={f} style={styles.feature}>
              <Ionicons name="checkmark-circle" size={17} color={colors.primary} />
              <Text style={styles.featureText}>{f}</Text>
            </View>
          ))}
        </View>
      )}
      <Button title="Change Plan" variant="outline" onPress={() => Linking.openURL(WEB_PROFILE)} />
      <Text style={styles.help}>Plans and billing are managed on dental.nurvivo.ai.</Text>
    </View>
  );
}

// ---------------------------------------------------------------- Security

function SecurityTab() {
  const styles = useStyles(stylesFactory);
  const { colors } = useAppTheme();
  const [mfa, setMfa] = useState<boolean | null>(null);
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);

  useEffect(() => {
    authService.twoFactorEnabled().then(setMfa).catch(() => setMfa(null));
  }, []);

  const change = async () => {
    setError("");
    setDone(false);
    if (!current) return setError("Enter your current password.");
    const problem = passwordProblem(next);
    if (problem) return setError(problem);
    if (next !== confirm) return setError("New passwords don't match.");
    if (next === current) return setError("Choose a password different from your current one.");
    setBusy(true);
    try {
      await authService.changePassword(current, next);
      setCurrent("");
      setNext("");
      setConfirm("");
      setDone(true);
    } catch (e: any) {
      setError(e?.message ?? "Couldn't change your password.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <View style={styles.card}>
        <View style={[styles.row, { alignItems: "center" }]}>
          <Ionicons name="shield-checkmark-outline" size={20} color={colors.primary} />
          <Text style={styles.sectionTitle}>Two-factor authentication</Text>
        </View>
        <Text style={styles.help}>
          A second step at sign-in with an authenticator app (Google Authenticator, 1Password, Authy).
        </Text>
        <View style={styles.planBox}>
          <View style={styles.iconBadge}>
            <Ionicons name="key-outline" size={18} color={colors.textSecondary} />
          </View>
          <View style={styles.flex}>
            <Text style={styles.rowTitle}>Authenticator app</Text>
            <Text style={styles.rowSub}>
              {mfa === null ? "Status unavailable" : mfa ? "On for this account" : "Off"}
            </Text>
          </View>
          {mfa !== null && (
            <View style={styles.statusChip}>
              <Text style={styles.statusText}>{mfa ? "On" : "Off"}</Text>
            </View>
          )}
        </View>
        <Button title={mfa ? "Manage 2FA on the web" : "Set up 2FA on the web"} variant="outline" onPress={() => Linking.openURL(WEB_PROFILE)} />
      </View>

      <View style={styles.card}>
        <View style={[styles.row, { alignItems: "center" }]}>
          <Ionicons name="lock-closed-outline" size={20} color={colors.primary} />
          <Text style={styles.sectionTitle}>Change password</Text>
        </View>
        <TextInput label="Current password" value={current} onChangeText={setCurrent} secureTextEntry autoComplete="current-password" textContentType="password" />
        <TextInput
          label="New password"
          value={next}
          onChangeText={setNext}
          secureTextEntry
          autoComplete="new-password"
          textContentType="newPassword"
          passwordRules="minlength: 8; required: lower; required: upper; required: digit; required: special;"
        />
        <TextInput label="Confirm new password" value={confirm} onChangeText={setConfirm} secureTextEntry autoComplete="new-password" textContentType="newPassword" />
        <Text style={styles.help}>At least 8 characters with upper and lower case letters, a number and a symbol.</Text>
        {error ? <Text style={[styles.help, { color: colors.error[600] }]}>{error}</Text> : null}
        {done ? <Text style={[styles.help, { color: colors.success[600] }]}>Password changed.</Text> : null}
        <Button title="Change Password" onPress={change} loading={busy} disabled={busy} />
      </View>
    </>
  );
}

// ---------------------------------------------------------------- Shared

function ComplianceBadges() {
  const styles = useStyles(stylesFactory);
  const { colors } = useAppTheme();
  const items: { icon: IconName; text: string }[] = [
    { icon: "shield-outline", text: "PHIPA Compliant" },
    { icon: "lock-closed-outline", text: "AES-256 Encrypted · AWS Canada" },
    { icon: "checkmark", text: "Data never used to train AI models" },
  ];
  return (
    <View style={styles.badges}>
      {items.map((b) => (
        <View key={b.text} style={styles.badge}>
          <Ionicons name={b.icon} size={13} color={colors.textSecondary} />
          <Text style={styles.badgeText}>{b.text}</Text>
        </View>
      ))}
    </View>
  );
}

const stylesFactory = (colors: ThemeColors, isDark: boolean) =>
  StyleSheet.create({
    safe: { flex: 1, backgroundColor: colors.background },
    flex: { flex: 1 },
    loading: { flex: 1, alignItems: "center", justifyContent: "center" },
    header: { flexDirection: "row", gap: 12, alignItems: "flex-start", paddingHorizontal: Spacing.md, paddingTop: 8, paddingBottom: 12 },
    title: { fontSize: 24, fontWeight: "700", color: colors.text, marginTop: -3 },
    subtitle: { fontSize: 13, color: colors.textSecondary, marginTop: 2 },
    tabs: { paddingHorizontal: Spacing.md, gap: 8, paddingBottom: 12 },
    tab: {
      flexDirection: "row",
      alignItems: "center",
      gap: 6,
      height: 38,
      paddingHorizontal: 14,
      borderRadius: 11,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.surface,
    },
    tabOn: { backgroundColor: colors.primary, borderColor: colors.primary },
    tabText: { fontSize: 13.5, fontWeight: "600", color: colors.textSecondary },
    tabTextOn: { color: colors.white },
    content: { paddingHorizontal: Spacing.md, paddingBottom: Spacing.xl, gap: Spacing.md },
    card: {
      backgroundColor: colors.surface,
      borderRadius: 18,
      borderWidth: 1,
      borderColor: colors.border,
      padding: Spacing.md,
      gap: 14,
    },
    avatarBlock: { alignItems: "center", gap: 10, paddingVertical: 4 },
    avatar: {
      width: 92,
      height: 92,
      borderRadius: 46,
      backgroundColor: isDark ? colors.primaryLight : colors.mint[100],
      borderWidth: 4,
      borderColor: isDark ? colors.border : colors.mint[200],
      alignItems: "center",
      justifyContent: "center",
    },
    avatarText: { fontSize: 32, fontWeight: "600", color: colors.primary },
    inlineLink: { flexDirection: "row", alignItems: "center", gap: 6 },
    link: { color: colors.primary, fontWeight: "600", fontSize: 14 },
    readonly: { opacity: 0.65 },
    label: { fontSize: 14, fontWeight: "600", color: colors.text, marginBottom: 8 },
    help: { fontSize: 12.5, color: colors.textSecondary, lineHeight: 18, marginTop: 6 },
    select: {
      minHeight: 48,
      borderRadius: 12,
      borderWidth: 1,
      borderColor: isDark ? colors.border : colors.mint[200],
      backgroundColor: isDark ? colors.surface : colors.mint[50],
      paddingHorizontal: 14,
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
    },
    selectText: { fontSize: 16, color: colors.text },
    placeholder: { color: colors.muted },
    divider: { height: 1, backgroundColor: colors.border, marginVertical: 2 },
    sectionTitle: { fontSize: 16, fontWeight: "700", color: colors.text },
    row: { flexDirection: "row", gap: 10 },
    rowBetween: { flexDirection: "row", justifyContent: "space-between", alignItems: "flex-start", gap: 10 },
    saveRow: { flexDirection: "row", alignItems: "center", gap: 12, marginTop: 4 },
    savedChip: { flexDirection: "row", alignItems: "center", gap: 4 },
    savedText: { color: colors.primary, fontWeight: "600", fontSize: 14 },
    sheetBackdrop: { flex: 1, backgroundColor: "rgba(0,0,0,0.35)" },
    sheet: {
      backgroundColor: colors.surface,
      borderTopLeftRadius: 22,
      borderTopRightRadius: 22,
      paddingHorizontal: Spacing.md,
      paddingBottom: 34,
      paddingTop: 8,
    },
    sheetHandle: { alignSelf: "center", width: 40, height: 5, borderRadius: 3, backgroundColor: colors.border, marginBottom: 12 },
    sheetTitle: { fontSize: 17, fontWeight: "700", color: colors.text, marginBottom: 6 },
    sheetItem: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      paddingVertical: 15,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: colors.border,
    },
    sheetItemText: { fontSize: 16, color: colors.text },
    sheetItemTextOn: { color: colors.primary, fontWeight: "600" },
    themeTile: {
      flex: 1,
      alignItems: "center",
      gap: 8,
      paddingVertical: 16,
      borderRadius: 14,
      borderWidth: 2,
      borderColor: colors.border,
    },
    themeLabel: { fontSize: 14, fontWeight: "500", color: colors.textSecondary },
    option: {
      flexDirection: "row",
      alignItems: "center",
      gap: 12,
      padding: 14,
      borderRadius: 14,
      borderWidth: 2,
      borderColor: colors.border,
    },
    optionOn: { borderColor: colors.primary, backgroundColor: isDark ? "rgba(14,124,107,0.15)" : colors.mint[50] },
    optionLabelOn: { color: isDark ? colors.primaryScale[300] : colors.primary },
    sample: {
      width: 40,
      height: 40,
      borderRadius: 10,
      backgroundColor: isDark ? colors.background : "#EEF1F4",
      alignItems: "center",
      justifyContent: "center",
    },
    sampleOn: { backgroundColor: colors.primary },
    sampleText: { fontWeight: "700", fontSize: 15, color: colors.textSecondary },
    switchRow: {
      flexDirection: "row",
      alignItems: "center",
      gap: 12,
      padding: 14,
      borderRadius: 14,
      borderWidth: 1,
      borderColor: colors.border,
    },
    iconBadge: {
      width: 36,
      height: 36,
      borderRadius: 10,
      backgroundColor: isDark ? colors.background : colors.mint[50],
      alignItems: "center",
      justifyContent: "center",
    },
    rowTitle: { fontSize: 15, fontWeight: "600", color: colors.text },
    rowSub: { fontSize: 12.5, color: colors.textSecondary, marginTop: 2 },
    statusChip: { backgroundColor: isDark ? colors.primaryLight : colors.mint[100], borderRadius: 99, paddingHorizontal: 10, paddingVertical: 4 },
    statusText: { fontSize: 12, fontWeight: "700", color: colors.primary },
    planBox: {
      flexDirection: "row",
      alignItems: "center",
      gap: 12,
      padding: 14,
      borderRadius: 14,
      backgroundColor: isDark ? colors.background : "#F4F8F6",
    },
    feature: { flexDirection: "row", alignItems: "center", gap: 8 },
    featureText: { fontSize: 14, color: colors.text, flex: 1 },
    badges: { flexDirection: "row", flexWrap: "wrap", gap: 8, justifyContent: "center" },
    badge: {
      flexDirection: "row",
      alignItems: "center",
      gap: 5,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: 99,
      paddingHorizontal: 10,
      paddingVertical: 5,
      backgroundColor: colors.surface,
    },
    badgeText: { fontSize: 11.5, color: colors.textSecondary },
  });
