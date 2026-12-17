/**
 * Minimal Cognito User Pools client over HTTPS (no native SDK, so it runs in
 * Expo Go). Uses the USER_PASSWORD_AUTH flow, which the pool's app client
 * allows (infrastructure/modules/cognito: explicit_auth_flows).
 */
import { ENV } from "../config/env";

const ENDPOINT = `https://cognito-idp.${ENV.awsRegion}.amazonaws.com/`;

export class CognitoError extends Error {
  constructor(message: string, public code: string) {
    super(message);
    this.name = "CognitoError";
  }
}

export interface CognitoTokens {
  idToken: string;
  accessToken: string;
  refreshToken: string;
  /** Epoch ms when the ID token expires. */
  expiresAt: number;
}

export type SignInResult =
  | { kind: "signedIn"; tokens: CognitoTokens }
  | { kind: "challenge"; challenge: "SOFTWARE_TOKEN_MFA" | "NEW_PASSWORD_REQUIRED" | "MFA_SETUP" | string; session: string; username: string };

/** Friendlier wording for the Cognito errors users actually hit. */
const MESSAGES: Record<string, string> = {
  NotAuthorizedException: "Incorrect email or password.",
  UserNotFoundException: "Incorrect email or password.",
  UserNotConfirmedException: "Your account isn't confirmed yet. Check your email for the verification link.",
  PasswordResetRequiredException: "You need to reset your password. Tap “Forgot your password?”.",
  CodeMismatchException: "That code is incorrect. Please try again.",
  ExpiredCodeException: "That code has expired. Request a new one.",
  LimitExceededException: "Too many attempts. Wait a few minutes and try again.",
  TooManyRequestsException: "Too many attempts. Wait a few minutes and try again.",
  InvalidPasswordException: "Password doesn't meet the requirements (at least 8 characters with upper and lower case letters, a number and a symbol).",
};

async function call<T>(action: string, body: Record<string, unknown>): Promise<T> {
  let res: Response;
  try {
    res = await fetch(ENDPOINT, {
      method: "POST",
      headers: {
        "Content-Type": "application/x-amz-json-1.1",
        "X-Amz-Target": `AWSCognitoIdentityProviderService.${action}`,
      },
      body: JSON.stringify(body),
    });
  } catch {
    throw new CognitoError("Can't reach the sign-in service. Check your connection.", "NetworkError");
  }
  const json = await res.json().catch(() => ({}));
  if (!res.ok) {
    const code = String(json.__type ?? "UnknownError").split("#").pop() as string;
    const raw = String(json.message ?? "");
    // Cognito reuses NotAuthorizedException for lockouts and disabled users; only the
    // wrong-credentials case should read as "Incorrect email or password".
    let message = MESSAGES[code];
    if (code === "NotAuthorizedException") {
      if (/attempts exceeded/i.test(raw)) message = "Too many attempts. Wait a few minutes and try again.";
      else if (/disabled/i.test(raw)) message = "This account has been disabled. Contact Nurvivo support.";
      else if (!/incorrect username or password/i.test(raw)) message = raw || message;
    }
    if (__DEV__) console.warn(`[cognito] ${action} failed: ${code}: ${raw}`);
    throw new CognitoError(message ?? (raw || "Sign-in failed. Please try again."), code);
  }
  return json as T;
}

interface AuthResponse {
  AuthenticationResult?: { IdToken: string; AccessToken: string; RefreshToken?: string; ExpiresIn: number };
  ChallengeName?: string;
  Session?: string;
  ChallengeParameters?: Record<string, string>;
}

function toResult(r: AuthResponse, username: string, previousRefresh?: string): SignInResult {
  if (r.AuthenticationResult) {
    const a = r.AuthenticationResult;
    return {
      kind: "signedIn",
      tokens: {
        idToken: a.IdToken,
        accessToken: a.AccessToken,
        refreshToken: a.RefreshToken ?? previousRefresh ?? "",
        expiresAt: Date.now() + a.ExpiresIn * 1000,
      },
    };
  }
  return {
    kind: "challenge",
    challenge: r.ChallengeName ?? "UNKNOWN",
    session: r.Session ?? "",
    username: r.ChallengeParameters?.USER_ID_FOR_SRP ?? username,
  };
}

export const cognito = {
  async signIn(email: string, password: string): Promise<SignInResult> {
    const r = await call<AuthResponse>("InitiateAuth", {
      AuthFlow: "USER_PASSWORD_AUTH",
      ClientId: ENV.cognitoClientId,
      AuthParameters: { USERNAME: email, PASSWORD: password },
    });
    return toResult(r, email);
  },

  async answerMfa(username: string, session: string, code: string): Promise<SignInResult> {
    const r = await call<AuthResponse>("RespondToAuthChallenge", {
      ChallengeName: "SOFTWARE_TOKEN_MFA",
      ClientId: ENV.cognitoClientId,
      Session: session,
      ChallengeResponses: { USERNAME: username, SOFTWARE_TOKEN_MFA_CODE: code },
    });
    return toResult(r, username);
  },

  async setNewPassword(username: string, session: string, newPassword: string): Promise<SignInResult> {
    const r = await call<AuthResponse>("RespondToAuthChallenge", {
      ChallengeName: "NEW_PASSWORD_REQUIRED",
      ClientId: ENV.cognitoClientId,
      Session: session,
      ChallengeResponses: { USERNAME: username, NEW_PASSWORD: newPassword },
    });
    return toResult(r, username);
  },

  async refresh(refreshToken: string): Promise<CognitoTokens> {
    const r = await call<AuthResponse>("InitiateAuth", {
      AuthFlow: "REFRESH_TOKEN_AUTH",
      ClientId: ENV.cognitoClientId,
      AuthParameters: { REFRESH_TOKEN: refreshToken },
    });
    const result = toResult(r, "", refreshToken);
    if (result.kind !== "signedIn") throw new CognitoError("Session expired. Please log in again.", "NotAuthorizedException");
    return result.tokens;
  },

  async forgotPassword(email: string): Promise<void> {
    await call("ForgotPassword", { ClientId: ENV.cognitoClientId, Username: email });
  },

  async confirmForgotPassword(email: string, code: string, newPassword: string): Promise<void> {
    await call("ConfirmForgotPassword", {
      ClientId: ENV.cognitoClientId,
      Username: email,
      ConfirmationCode: code,
      Password: newPassword,
    });
  },

  /** Allowed from mobile (API answers 3.10). */
  async changePassword(accessToken: string, previous: string, proposed: string): Promise<void> {
    await call("ChangePassword", { AccessToken: accessToken, PreviousPassword: previous, ProposedPassword: proposed });
  },

  /** TOTP is the only MFA type in this pool; there is no API for this, it comes from Cognito. */
  async totpEnabled(accessToken: string): Promise<boolean> {
    const r = await call<{ UserMFASettingList?: string[]; PreferredMfaSetting?: string }>("GetUser", { AccessToken: accessToken });
    return (r.UserMFASettingList ?? []).includes("SOFTWARE_TOKEN_MFA") || r.PreferredMfaSetting === "SOFTWARE_TOKEN_MFA";
  },

  /** Current user attributes (same call the web's Amplify fetchUserAttributes makes). */
  async getUser(accessToken: string): Promise<Record<string, string>> {
    const r = await call<{ UserAttributes: { Name: string; Value: string }[] }>("GetUser", { AccessToken: accessToken });
    return Object.fromEntries((r.UserAttributes ?? []).map((a) => [a.Name, a.Value]));
  },

  /** Revokes the refresh token (and the tokens issued from it). */
  async revoke(refreshToken: string): Promise<void> {
    await call("RevokeToken", { ClientId: ENV.cognitoClientId, Token: refreshToken });
  },
};

/** Decodes a JWT payload (no signature check: the API Gateway verifies tokens). */
export function decodeJwt(token: string): Record<string, any> {
  const part = token.split(".")[1] ?? "";
  const b64 = part.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((part.length + 3) % 4);
  const binary = atob(b64);
  const bytes = Uint8Array.from(binary, (c) => c.charCodeAt(0));
  return JSON.parse(new TextDecoder().decode(bytes));
}
