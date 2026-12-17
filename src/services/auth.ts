/**
 * Auth + waitlist service used by the auth screens. Talks to the same AWS
 * Cognito user pool and waitlist API as dental.nurvivo.ai.
 */
import { api } from "./api";
import { cognito, CognitoError, CognitoTokens, decodeJwt, SignInResult } from "./cognito";
import { session } from "./session";

export interface AuthUser {
  id: string;
  email: string;
  name: string;
  approvalStatus: "pending" | "approved" | "rejected";
  isAdmin: boolean;
}

export interface WaitlistRequest {
  email: string;
  full_name: string;
  clinic_name_province: string;
  phone?: string;
}

export type WaitlistResult = "submitted" | "already-registered";

export class AuthError extends Error {
  constructor(message: string, public code?: string) {
    super(message);
    this.name = "AuthError";
  }
}

/** A second step Cognito asks for before it issues tokens. */
export type SignInChallenge =
  | { type: "mfa"; username: string; session: string }
  | { type: "newPassword"; username: string; session: string };

export type SignInOutcome = { type: "signedIn"; user: AuthUser } | SignInChallenge;

const nameFromEmail = (email: string) => {
  const local = email.split("@")[0].replace(/[._-]+/g, " ").trim();
  return local ? local.replace(/\b\w/g, (c) => c.toUpperCase()) : "Doctor";
};

export function userFromTokens(tokens: CognitoTokens, attributes?: Record<string, string>): AuthUser {
  // Live attributes (GetUser) win over ID-token claims, which can be up to an hour old.
  const c = { ...decodeJwt(tokens.idToken), ...(attributes ?? {}) };
  const email = String(c.email ?? "");
  const groups: string[] = c["cognito:groups"] ?? [];
  return {
    id: String(c.sub),
    email,
    name: c["custom:fullName"] || nameFromEmail(email),
    approvalStatus: c["custom:approvalStatus"] ?? "pending",
    isAdmin: groups.includes("admin"),
  };
}

const wrap = async <T>(fn: () => Promise<T>): Promise<T> => {
  try {
    return await fn();
  } catch (e) {
    if (e instanceof CognitoError) throw new AuthError(e.message, e.code);
    throw e;
  }
};

/** Fetches fresh attributes (e.g. approval status); falls back to token claims if that fails. */
async function loadUser(tokens: CognitoTokens): Promise<AuthUser> {
  const attributes = await cognito.getUser(tokens.accessToken).catch(() => undefined);
  return userFromTokens(tokens, attributes);
}

async function finish(result: SignInResult): Promise<SignInOutcome> {
  if (result.kind === "signedIn") {
    await session.save(result.tokens);
    return { type: "signedIn", user: await loadUser(result.tokens) };
  }
  switch (result.challenge) {
    case "SOFTWARE_TOKEN_MFA":
      return { type: "mfa", username: result.username, session: result.session };
    case "NEW_PASSWORD_REQUIRED":
      return { type: "newPassword", username: result.username, session: result.session };
    case "MFA_SETUP":
      throw new AuthError(
        "Your account needs two-factor authentication set up. Finish setup on dental.nurvivo.ai, then log in here.",
        "MFA_SETUP",
      );
    default:
      throw new AuthError("This sign-in step isn't supported in the app yet. Please log in on dental.nurvivo.ai.", result.challenge);
  }
}

/** Pool policy (API answers 3.1): 8+ characters with lower case, upper case, a number and a symbol. */
export function passwordProblem(pw: string): string | null {
  const missing = [
    pw.length < 8 && "at least 8 characters",
    !/[a-z]/.test(pw) && "a lower-case letter",
    !/[A-Z]/.test(pw) && "an upper-case letter",
    !/[0-9]/.test(pw) && "a number",
    !/[^A-Za-z0-9]/.test(pw) && "a symbol",
  ].filter(Boolean) as string[];
  return missing.length ? `Password needs ${missing.join(", ").replace(/, ([^,]*)$/, " and $1")}.` : null;
}

/** A fresh access token (refreshed with the ID token) for Cognito user calls. */
async function accessToken(): Promise<string> {
  await session.idToken();
  const t = session.tokens?.accessToken;
  if (!t) throw new Error("Not signed in");
  return t;
}

export const authService = {
  async changePassword(current: string, next: string): Promise<void> {
    try {
      await cognito.changePassword(await accessToken(), current, next);
    } catch (e) {
      if (e instanceof CognitoError && e.code === "NotAuthorizedException" && !/attempts/i.test(e.message))
        throw new CognitoError("Your current password is incorrect.", e.code);
      throw e;
    }
  },

  async twoFactorEnabled(): Promise<boolean> {
    return cognito.totpEnabled(await accessToken());
  },

  /** Restores the saved session, refreshing the ID token if it has expired. */
  async restore(): Promise<AuthUser | null> {
    const saved = await session.load();
    if (!saved) return null;
    try {
      await session.idToken();
      return await loadUser(session.tokens!);
    } catch (e) {
      if (e instanceof CognitoError && e.code === "NetworkError") return userFromTokens(saved);
      await session.clear();
      return null;
    }
  },

  signIn: (email: string, password: string) =>
    wrap(async () => finish(await cognito.signIn(email.trim().toLowerCase(), password))),

  answerMfa: (c: SignInChallenge, code: string) =>
    wrap(async () => finish(await cognito.answerMfa(c.username, c.session, code.trim()))),

  setNewPassword: (c: SignInChallenge, newPassword: string) =>
    wrap(async () => finish(await cognito.setNewPassword(c.username, c.session, newPassword))),

  async signOut(): Promise<void> {
    const refresh = session.tokens?.refreshToken;
    await session.clear();
    if (refresh) await cognito.revoke(refresh).catch(() => undefined);
  },

  requestPasswordReset: (email: string) => wrap(() => cognito.forgotPassword(email.trim().toLowerCase())),

  confirmPasswordReset: (email: string, code: string, newPassword: string) =>
    wrap(() => cognito.confirmForgotPassword(email.trim().toLowerCase(), code.trim(), newPassword)),

  /** Checks the waitlist first, like the web app, then submits. */
  async requestAccess(request: WaitlistRequest): Promise<WaitlistResult> {
    const email = request.email.trim().toLowerCase();
    const check = await api.postPublic<{ exists: boolean }>("check-waitlist-email", { email });
    if (check?.exists) return "already-registered";
    try {
      await api.postPublic("submit-waitlist", { ...request, email });
    } catch (e: any) {
      if (/already exists/i.test(e?.message ?? "")) return "already-registered";
      throw e;
    }
    return "submitted";
  },
};
