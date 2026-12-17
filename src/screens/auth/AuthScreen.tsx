import React, { useRef, useState } from "react";
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  Pressable,
  KeyboardAvoidingView,
  Platform,
  Linking,
  TextInput as RNTextInput,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { useAppTheme, useStyles, Spacing, ThemeColors } from "../../theme";
import { NurvivoLogo } from "../../components/NurvivoLogo";
import { TextInput } from "../../components/TextInput";
import { Button } from "../../components/Button";
import { useAuth } from "../../context/AuthContext";
import { authService, AuthError, passwordProblem, SignInChallenge, WaitlistResult } from "../../services/auth";
import {
  FieldErrors,
  hasErrors,
  LoginInput,
  RequestAccessInput,
  validateEmail,
  validateLogin,
  validateRequestAccess,
} from "../../utils/validation";

const WEB_BASE = "https://dental.nurvivo.ai";
const NP_CARE_URL = "https://np.nurvivo.ai";

type Mode = "login" | "request" | "forgot";

export function AuthScreen() {
  const styles = useStyles(stylesFactory);
  const [mode, setMode] = useState<Mode>("login");

  return (
    <SafeAreaView style={styles.safe} edges={["top", "bottom"]}>
      {/* Soft brand orbs behind the card, like the web sign-in page */}
      <View pointerEvents="none" style={[styles.orb, styles.orbTop]} />
      <View pointerEvents="none" style={[styles.orb, styles.orbBottom]} />
      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <ScrollView
          contentContainerStyle={styles.scroll}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.card}>
            <View style={styles.brand}>
              <NurvivoLogo width={210} />
              <Text style={styles.tagline}>AI-powered dental documentation</Text>
              <ProductSwitcher />
            </View>

            {mode !== "forgot" && <ModeSwitch mode={mode} onChange={setMode} />}

            {mode === "login" && (
              <LoginForm onForgot={() => setMode("forgot")} onRequestAccess={() => setMode("request")} />
            )}
            {mode === "request" && <RequestAccessForm onLogin={() => setMode("login")} />}
            {mode === "forgot" && <ForgotPasswordForm onDone={() => setMode("login")} />}

            <Text style={styles.legal}>
              By continuing, you agree to our{" "}
              <Text style={styles.link} onPress={() => Linking.openURL(`${WEB_BASE}/terms`)} accessibilityRole="link">
                Terms of Service
              </Text>{" "}
              and{" "}
              <Text style={styles.link} onPress={() => Linking.openURL(`${WEB_BASE}/privacy`)} accessibilityRole="link">
                Privacy Policy
              </Text>
            </Text>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

/** "Dental | NP Care": Dental is this app; NP Care is a separate product with its own login. */
function ProductSwitcher() {
  const styles = useStyles(stylesFactory);
  return (
    <View style={styles.product} accessibilityRole="tablist">
      <View style={[styles.productItem, styles.productItemOn]} accessibilityState={{ selected: true }}>
        <Text style={[styles.productText, styles.productTextOn]}>Dental</Text>
      </View>
      <Pressable
        style={styles.productItem}
        onPress={() => Linking.openURL(NP_CARE_URL)}
        accessibilityRole="link"
        accessibilityHint="Opens NP Care sign-in in the browser"
      >
        <Text style={styles.productText}>NP Care</Text>
      </Pressable>
    </View>
  );
}

function ModeSwitch({ mode, onChange }: { mode: Mode; onChange: (m: Mode) => void }) {
  const styles = useStyles(stylesFactory);
  const { colors } = useAppTheme();
  const items: { key: Mode; label: string; icon: keyof typeof Ionicons.glyphMap }[] = [
    { key: "login", label: "Login", icon: "log-in-outline" },
    { key: "request", label: "Request Access", icon: "person-add-outline" },
  ];
  return (
    <View style={styles.seg} accessibilityRole="tablist">
      {items.map((it) => {
        const on = mode === it.key;
        return (
          <Pressable
            key={it.key}
            style={[styles.segItem, on && styles.segItemOn]}
            onPress={() => onChange(it.key)}
            accessibilityRole="tab"
            accessibilityState={{ selected: on }}
          >
            <Ionicons name={it.icon} size={17} color={on ? colors.text : colors.textSecondary} />
            <Text style={[styles.segText, on && styles.segTextOn]}>{it.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

function PasswordToggle({ visible, onToggle }: { visible: boolean; onToggle: () => void }) {
  const { colors } = useAppTheme();
  return (
    <Pressable
      onPress={onToggle}
      hitSlop={8}
      style={{ paddingHorizontal: 12 }}
      accessibilityRole="button"
      accessibilityLabel={visible ? "Hide password" : "Show password"}
    >
      <Ionicons name={visible ? "eye-off-outline" : "eye-outline"} size={20} color={colors.muted} />
    </Pressable>
  );
}

function ErrorBanner({ message }: { message: string }) {
  const styles = useStyles(stylesFactory);
  const { colors } = useAppTheme();
  return (
    <View style={styles.errorBanner} accessibilityRole="alert">
      <Ionicons name="alert-circle-outline" size={18} color={colors.error[600]} />
      <Text style={styles.errorBannerText}>{message}</Text>
    </View>
  );
}

const messageOf = (e: unknown) =>
  e instanceof AuthError || e instanceof Error ? e.message : "Something went wrong. Please try again.";

// ---------------------------------------------------------------- Login

function LoginForm({ onForgot, onRequestAccess }: { onForgot: () => void; onRequestAccess: () => void }) {
  const styles = useStyles(stylesFactory);
  const { signIn } = useAuth();
  const [challenge, setChallenge] = useState<SignInChallenge | null>(null);
  const [form, setForm] = useState<LoginInput>({ email: "", password: "" });
  const [errors, setErrors] = useState<FieldErrors<keyof LoginInput>>({});
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [serverError, setServerError] = useState("");
  const passwordRef = useRef<RNTextInput>(null);

  const set = (k: keyof LoginInput) => (v: string) => {
    setForm((f) => ({ ...f, [k]: v }));
    if (errors[k]) setErrors((e) => ({ ...e, [k]: undefined }));
  };

  const submit = async () => {
    const found = validateLogin(form);
    setErrors(found);
    setServerError("");
    if (hasErrors(found)) return;
    setLoading(true);
    try {
      const outcome = await signIn(form.email.trim(), form.password);
      if (outcome.type !== "signedIn") {
        setChallenge(outcome);
        setLoading(false);
      }
    } catch (e) {
      setServerError(messageOf(e));
      setLoading(false);
    }
  };

  if (challenge) {
    return (
      <ChallengeForm
        challenge={challenge}
        onChallenge={setChallenge}
        onCancel={() => {
          setChallenge(null);
          setForm((f) => ({ ...f, password: "" }));
        }}
      />
    );
  }

  return (
    <View style={styles.form}>
      {serverError ? <ErrorBanner message={serverError} /> : null}
      <TextInput
        label="Email"
        placeholder="doctor@dentalpractice.com"
        value={form.email}
        onChangeText={set("email")}
        error={errors.email}
        keyboardType="email-address"
        autoCapitalize="none"
        autoCorrect={false}
        autoComplete="email"
        textContentType="username"
        returnKeyType="next"
        onSubmitEditing={() => passwordRef.current?.focus()}
        submitBehavior="submit"
      />
      <TextInput
        ref={passwordRef}
        label="Password"
        value={form.password}
        onChangeText={set("password")}
        error={errors.password}
        secureTextEntry={!showPassword}
        autoCapitalize="none"
        autoCorrect={false}
        autoComplete="current-password"
        textContentType="password"
        returnKeyType="go"
        onSubmitEditing={submit}
        trailing={<PasswordToggle visible={showPassword} onToggle={() => setShowPassword((s) => !s)} />}
      />
      <Button title="Login" onPress={submit} loading={loading} style={styles.submit} />
      <Pressable onPress={onForgot} accessibilityRole="button" style={styles.centerLink}>
        <Text style={styles.link}>Forgot your password?</Text>
      </Pressable>
      <Text style={styles.footnote}>
        Don't have access?{" "}
        <Text style={[styles.link, styles.bold]} onPress={onRequestAccess} accessibilityRole="button">
          Request early access
        </Text>
      </Text>
    </View>
  );
}

// ---------------------------------------------------------------- Sign-in challenges (2FA code / new password)

function ChallengeForm({
  challenge,
  onChallenge,
  onCancel,
}: {
  challenge: SignInChallenge;
  onChallenge: (c: SignInChallenge) => void;
  onCancel: () => void;
}) {
  const styles = useStyles(stylesFactory);
  const { answerMfa, setNewPassword } = useAuth();
  const [value, setValue] = useState("");
  const [confirm, setConfirm] = useState("");
  const [show, setShow] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const isMfa = challenge.type === "mfa";

  const submit = async () => {
    setError("");
    if (isMfa && !/^\d{6}$/.test(value.trim())) return setError("Enter the 6-digit code from your authenticator app.");
    if (!isMfa && passwordProblem(value)) return setError(passwordProblem(value)!);
    if (!isMfa && value !== confirm) return setError("Passwords don't match.");
    setLoading(true);
    try {
      const outcome = isMfa ? await answerMfa(challenge, value) : await setNewPassword(challenge, value);
      if (outcome.type !== "signedIn") {
        onChallenge(outcome);
        setValue("");
        setConfirm("");
        setLoading(false);
      }
    } catch (e) {
      setError(messageOf(e));
      setLoading(false);
    }
  };

  return (
    <View style={styles.form}>
      <Text style={styles.formTitle}>{isMfa ? "Two-factor authentication" : "Set a new password"}</Text>
      <Text style={styles.formSub}>
        {isMfa
          ? "Enter the 6-digit code from your authenticator app."
          : "Your account needs a new password before you can continue."}
      </Text>
      {error ? <ErrorBanner message={error} /> : null}
      {isMfa ? (
        <TextInput
          label="Authentication code"
          placeholder="123456"
          value={value}
          onChangeText={(t) => setValue(t.replace(/\D/g, "").slice(0, 6))}
          keyboardType="number-pad"
          autoComplete="one-time-code"
          textContentType="oneTimeCode"
          autoFocus
          returnKeyType="go"
          onSubmitEditing={submit}
        />
      ) : (
        <>
          <TextInput
            label="New password"
            value={value}
            onChangeText={setValue}
            secureTextEntry={!show}
            autoCapitalize="none"
            autoComplete="new-password"
            textContentType="newPassword"
            trailing={<PasswordToggle visible={show} onToggle={() => setShow((s) => !s)} />}
          />
          <TextInput
            label="Confirm new password"
            value={confirm}
            onChangeText={setConfirm}
            secureTextEntry={!show}
            autoCapitalize="none"
            textContentType="newPassword"
            returnKeyType="go"
            onSubmitEditing={submit}
          />
        </>
      )}
      <Button title={isMfa ? "Verify" : "Set password"} onPress={submit} loading={loading} style={styles.submit} />
      <Pressable onPress={onCancel} accessibilityRole="button" style={styles.centerLink}>
        <Text style={styles.link}>Back to login</Text>
      </Pressable>
    </View>
  );
}

// ---------------------------------------------------------------- Request access

const EMPTY_REQUEST: RequestAccessInput = { fullName: "", email: "", clinicNameProvince: "", phone: "" };

function RequestAccessForm({ onLogin }: { onLogin: () => void }) {
  const styles = useStyles(stylesFactory);
  const { colors } = useAppTheme();
  const [form, setForm] = useState<RequestAccessInput>(EMPTY_REQUEST);
  const [errors, setErrors] = useState<FieldErrors<keyof RequestAccessInput>>({});
  const [loading, setLoading] = useState(false);
  const [serverError, setServerError] = useState("");
  const [result, setResult] = useState<WaitlistResult | null>(null);
  const emailRef = useRef<RNTextInput>(null);
  const clinicRef = useRef<RNTextInput>(null);
  const phoneRef = useRef<RNTextInput>(null);

  const set = (k: keyof RequestAccessInput) => (v: string) => {
    setForm((f) => ({ ...f, [k]: v }));
    if (errors[k]) setErrors((e) => ({ ...e, [k]: undefined }));
  };

  const submit = async () => {
    const found = validateRequestAccess(form);
    setErrors(found);
    setServerError("");
    if (hasErrors(found)) return;
    setLoading(true);
    try {
      setResult(
        await authService.requestAccess({
          email: form.email.trim(),
          full_name: form.fullName.trim(),
          clinic_name_province: form.clinicNameProvince.trim(),
          phone: form.phone.trim(),
        }),
      );
    } catch (e) {
      setServerError(messageOf(e));
    } finally {
      setLoading(false);
    }
  };

  if (result) {
    const already = result === "already-registered";
    return (
      <View style={[styles.form, styles.success]}>
        <View style={styles.successIcon}>
          <Ionicons name="checkmark" size={30} color={colors.primary} />
        </View>
        <Text style={styles.successTitle}>{already ? "You're already on the list" : "Request submitted!"}</Text>
        <Text style={styles.successText}>
          {already
            ? "This email is already on the waitlist. We'll be in touch soon!"
            : "We'll review your application and get back to you shortly."}
        </Text>
        <Button title="Back to Login" variant="secondary" onPress={onLogin} style={styles.successBtn} />
      </View>
    );
  }

  return (
    <View style={styles.form}>
      <View style={styles.beta}>
        <View style={styles.betaHead}>
          <Ionicons name="sparkles-outline" size={17} color={colors.primary} />
          <Text style={styles.betaTitle}>Private Beta Access</Text>
        </View>
        <Text style={styles.betaText}>
          Nurvivo is currently in private beta. Submit your request and we'll review your application shortly.
        </Text>
      </View>
      {serverError ? <ErrorBanner message={serverError} /> : null}
      <TextInput
        label="Full Name"
        placeholder="Dr. John Smith"
        value={form.fullName}
        onChangeText={set("fullName")}
        error={errors.fullName}
        autoCapitalize="words"
        autoComplete="name"
        textContentType="name"
        returnKeyType="next"
        onSubmitEditing={() => emailRef.current?.focus()}
        submitBehavior="submit"
      />
      <TextInput
        ref={emailRef}
        label="Email"
        placeholder="doctor@dentalpractice.com"
        value={form.email}
        onChangeText={set("email")}
        error={errors.email}
        keyboardType="email-address"
        autoCapitalize="none"
        autoCorrect={false}
        autoComplete="email"
        textContentType="emailAddress"
        returnKeyType="next"
        onSubmitEditing={() => clinicRef.current?.focus()}
        submitBehavior="submit"
      />
      <TextInput
        ref={clinicRef}
        label="Clinic Name & Province"
        placeholder="Smile Dental, Ontario"
        value={form.clinicNameProvince}
        onChangeText={set("clinicNameProvince")}
        error={errors.clinicNameProvince}
        autoCapitalize="words"
        textContentType="organizationName"
        returnKeyType="next"
        onSubmitEditing={() => phoneRef.current?.focus()}
        submitBehavior="submit"
      />
      <TextInput
        ref={phoneRef}
        label="Phone Number"
        placeholder="(416) 555-0123"
        value={form.phone}
        onChangeText={set("phone")}
        error={errors.phone}
        keyboardType="phone-pad"
        autoComplete="tel"
        textContentType="telephoneNumber"
        returnKeyType="done"
        onSubmitEditing={submit}
      />
      <Button title="Request Early Access" onPress={submit} loading={loading} style={styles.submit} />
      <View style={styles.badges}>
        <View style={styles.badge}>
          <Ionicons name="people-outline" size={13} color={colors.muted} />
          <Text style={styles.badgeText}>Limited spots</Text>
        </View>
        <View style={styles.badge}>
          <Ionicons name="shield-checkmark-outline" size={13} color={colors.muted} />
          <Text style={styles.badgeText}>PHIPA compliant</Text>
        </View>
      </View>
      <Text style={styles.footnote}>
        Already have access?{" "}
        <Text style={[styles.link, styles.bold]} onPress={onLogin} accessibilityRole="button">
          Login here
        </Text>
      </Text>
    </View>
  );
}

// ---------------------------------------------------------------- Forgot password

function ForgotPasswordForm({ onDone }: { onDone: () => void }) {
  const styles = useStyles(stylesFactory);
  const { colors } = useAppTheme();
  const [step, setStep] = useState<"email" | "code" | "done">("email");
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [errors, setErrors] = useState<{ email?: string; code?: string; password?: string }>({});
  const [serverError, setServerError] = useState("");
  const [loading, setLoading] = useState(false);
  const passwordRef = useRef<RNTextInput>(null);

  const run = async (fn: () => Promise<void>) => {
    setServerError("");
    setLoading(true);
    try {
      await fn();
    } catch (e) {
      setServerError(messageOf(e));
    } finally {
      setLoading(false);
    }
  };

  const sendCode = () => {
    const e = validateEmail(email);
    setErrors({ email: e });
    if (e) return;
    run(async () => {
      await authService.requestPasswordReset(email.trim());
      setStep("code");
    });
  };

  const reset = () => {
    const found: typeof errors = {};
    if (!/^\d{6}$/.test(code.trim())) found.code = "Enter the 6-digit code from your email";
    const pwProblem = passwordProblem(password);
    if (pwProblem) found.password = pwProblem;
    setErrors(found);
    if (hasErrors(found)) return;
    run(async () => {
      await authService.confirmPasswordReset(email.trim(), code.trim(), password);
      setStep("done");
    });
  };

  return (
    <View style={styles.form}>
      <Pressable onPress={onDone} style={styles.back} accessibilityRole="button" hitSlop={8}>
        <Ionicons name="arrow-back" size={18} color={colors.textSecondary} />
        <Text style={styles.backText}>Back to Login</Text>
      </Pressable>
      <Text style={styles.formTitle}>
        {step === "done" ? "Password updated" : "Reset your password"}
      </Text>
      <Text style={styles.formSub}>
        {step === "email" && "Enter your account email and we'll send you a verification code."}
        {step === "code" && `We sent a 6-digit code to ${email.trim()}. Enter it with your new password.`}
        {step === "done" && "You can now log in with your new password."}
      </Text>
      {serverError ? <ErrorBanner message={serverError} /> : null}

      {step === "email" && (
        <>
          <TextInput
            label="Email"
            placeholder="doctor@dentalpractice.com"
            value={email}
            onChangeText={setEmail}
            error={errors.email}
            keyboardType="email-address"
            autoCapitalize="none"
            autoCorrect={false}
            autoComplete="email"
            textContentType="username"
            returnKeyType="send"
            onSubmitEditing={sendCode}
          />
          <Button title="Send Code" onPress={sendCode} loading={loading} style={styles.submit} />
        </>
      )}

      {step === "code" && (
        <>
          <TextInput
            label="Verification code"
            placeholder="123456"
            value={code}
            onChangeText={(v) => setCode(v.replace(/\D/g, "").slice(0, 6))}
            error={errors.code}
            keyboardType="number-pad"
            autoComplete="one-time-code"
            textContentType="oneTimeCode"
            returnKeyType="next"
            onSubmitEditing={() => passwordRef.current?.focus()}
            submitBehavior="submit"
          />
          <TextInput
            ref={passwordRef}
            label="New password"
            value={password}
            onChangeText={setPassword}
            error={errors.password}
            secureTextEntry={!showPassword}
            autoCapitalize="none"
            autoComplete="new-password"
            textContentType="newPassword"
            returnKeyType="done"
            onSubmitEditing={reset}
            trailing={<PasswordToggle visible={showPassword} onToggle={() => setShowPassword((s) => !s)} />}
          />
          <Button title="Reset Password" onPress={reset} loading={loading} style={styles.submit} />
          <Pressable onPress={sendCode} style={styles.centerLink} accessibilityRole="button">
            <Text style={styles.link}>Resend code</Text>
          </Pressable>
        </>
      )}

      {step === "done" && <Button title="Back to Login" onPress={onDone} style={styles.submit} />}
    </View>
  );
}

// ---------------------------------------------------------------- Styles

const stylesFactory = (colors: ThemeColors, isDark: boolean) =>
  StyleSheet.create({
    safe: { flex: 1, backgroundColor: isDark ? colors.background : "#EEF7F3" },
    flex: { flex: 1 },
    orb: { position: "absolute", borderRadius: 999, backgroundColor: colors.primary },
    orbTop: { width: 320, height: 320, top: -120, left: -90, opacity: isDark ? 0.08 : 0.07 },
    orbBottom: { width: 260, height: 260, bottom: -90, right: -80, opacity: isDark ? 0.06 : 0.06 },
    scroll: { flexGrow: 1, justifyContent: "center", padding: Spacing.md, paddingVertical: Spacing.lg },
    card: {
      backgroundColor: colors.surface,
      borderRadius: 22,
      paddingHorizontal: 20,
      paddingVertical: 26,
      borderWidth: isDark ? 1 : 0,
      borderColor: colors.border,
      shadowColor: "#0E7C6B",
      shadowOffset: { width: 0, height: 12 },
      shadowOpacity: isDark ? 0 : 0.1,
      shadowRadius: 24,
      elevation: 3,
      width: "100%",
      maxWidth: 440,
      alignSelf: "center",
      gap: Spacing.md,
    },
    brand: { alignItems: "center", gap: 10 },
    tagline: { fontSize: 14, color: colors.textSecondary },
    product: {
      flexDirection: "row",
      borderRadius: 999,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: isDark ? colors.background : "#F2F6F4",
      padding: 2,
    },
    productItem: { paddingHorizontal: 14, paddingVertical: 5, borderRadius: 999 },
    productItemOn: {
      backgroundColor: colors.surface,
      shadowColor: "#000",
      shadowOpacity: 0.06,
      shadowRadius: 2,
      shadowOffset: { width: 0, height: 1 },
      elevation: 1,
    },
    productText: { fontSize: 12, fontWeight: "500", color: colors.textSecondary },
    productTextOn: { color: colors.text },
    seg: {
      flexDirection: "row",
      backgroundColor: isDark ? colors.background : "#EBF1EE",
      borderRadius: 12,
      padding: 4,
    },
    segItem: {
      flex: 1,
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      gap: 6,
      paddingVertical: 10,
      borderRadius: 9,
    },
    segItemOn: {
      backgroundColor: colors.surface,
      shadowColor: "#000",
      shadowOpacity: 0.08,
      shadowRadius: 3,
      shadowOffset: { width: 0, height: 1 },
      elevation: 1,
    },
    segText: { fontSize: 14, fontWeight: "500", color: colors.textSecondary },
    segTextOn: { color: colors.text, fontWeight: "600" },
    form: { gap: 14 },
    submit: { marginTop: 4 },
    centerLink: { alignSelf: "center", paddingVertical: 2 },
    link: { color: colors.primary, fontWeight: "500" },
    bold: { fontWeight: "600" },
    footnote: { textAlign: "center", fontSize: 14, color: colors.textSecondary },
    legal: { textAlign: "center", fontSize: 12.5, lineHeight: 18, color: colors.textSecondary },
    beta: {
      backgroundColor: isDark ? colors.background : colors.mint[50],
      borderRadius: 12,
      padding: 12,
      gap: 6,
    },
    betaHead: { flexDirection: "row", alignItems: "center", gap: 6 },
    betaTitle: { fontSize: 14, fontWeight: "600", color: colors.primary },
    betaText: { fontSize: 12.5, lineHeight: 18, color: colors.textSecondary },
    badges: { flexDirection: "row", justifyContent: "center", gap: 16 },
    badge: { flexDirection: "row", alignItems: "center", gap: 4 },
    badgeText: { fontSize: 12, color: colors.muted },
    errorBanner: {
      flexDirection: "row",
      gap: 8,
      alignItems: "flex-start",
      backgroundColor: isDark ? "rgba(239,68,68,0.12)" : colors.error[50],
      borderColor: colors.error[100],
      borderWidth: 1,
      borderRadius: 10,
      padding: 10,
    },
    errorBannerText: { flex: 1, fontSize: 13, color: colors.error[600], lineHeight: 18 },
    success: { alignItems: "center", paddingVertical: Spacing.sm },
    successIcon: {
      width: 60,
      height: 60,
      borderRadius: 30,
      backgroundColor: isDark ? colors.primaryLight : colors.mint[100],
      alignItems: "center",
      justifyContent: "center",
    },
    successTitle: { fontSize: 18, fontWeight: "700", color: colors.text },
    successText: { fontSize: 14, color: colors.textSecondary, textAlign: "center", lineHeight: 20 },
    successBtn: { alignSelf: "stretch" },
    back: { flexDirection: "row", alignItems: "center", gap: 6, alignSelf: "flex-start" },
    backText: { fontSize: 14, color: colors.textSecondary, fontWeight: "500" },
    formTitle: { fontSize: 18, fontWeight: "700", color: colors.text },
    formSub: { fontSize: 13.5, color: colors.textSecondary, lineHeight: 19, marginTop: -6 },
  });
