/**
 * Keeps Cognito tokens in the device keychain (expo-secure-store) and hands
 * out a fresh ID token, refreshing it shortly before it expires.
 */
import * as SecureStore from "expo-secure-store";
import { cognito, CognitoTokens } from "./cognito";

// Stored as separate keychain items: each JWT stays well under SecureStore's size guidance.
const KEYS = {
  id: "nurvivo.idToken",
  access: "nurvivo.accessToken",
  refresh: "nurvivo.refreshToken",
  expiresAt: "nurvivo.expiresAt",
} as const;
const OPTS: SecureStore.SecureStoreOptions = { keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY };
const REFRESH_MARGIN_MS = 2 * 60 * 1000;

let current: CognitoTokens | null = null;
let refreshing: Promise<CognitoTokens> | null = null;

export const session = {
  async load(): Promise<CognitoTokens | null> {
    const [idToken, accessToken, refreshToken, expiresAt] = await Promise.all([
      SecureStore.getItemAsync(KEYS.id, OPTS),
      SecureStore.getItemAsync(KEYS.access, OPTS),
      SecureStore.getItemAsync(KEYS.refresh, OPTS),
      SecureStore.getItemAsync(KEYS.expiresAt, OPTS),
    ]);
    current = idToken && accessToken && refreshToken
      ? { idToken, accessToken, refreshToken, expiresAt: Number(expiresAt) || 0 }
      : null;
    return current;
  },

  async save(tokens: CognitoTokens): Promise<void> {
    current = tokens;
    await Promise.all([
      SecureStore.setItemAsync(KEYS.id, tokens.idToken, OPTS),
      SecureStore.setItemAsync(KEYS.access, tokens.accessToken, OPTS),
      SecureStore.setItemAsync(KEYS.refresh, tokens.refreshToken, OPTS),
      SecureStore.setItemAsync(KEYS.expiresAt, String(tokens.expiresAt), OPTS),
    ]);
  },

  async clear(): Promise<void> {
    current = null;
    await Promise.all(Object.values(KEYS).map((k) => SecureStore.deleteItemAsync(k, OPTS)));
  },

  get tokens() {
    return current;
  },

  /** A valid ID token, refreshed if needed. Throws if there is no session or the refresh fails. */
  async idToken(forceRefresh = false): Promise<string> {
    if (!current) throw new Error("Not signed in");
    if (!forceRefresh && current.expiresAt - REFRESH_MARGIN_MS > Date.now()) return current.idToken;
    if (!refreshing) {
      const refreshToken = current.refreshToken;
      refreshing = cognito
        .refresh(refreshToken)
        .then(async (t) => {
          await session.save(t);
          return t;
        })
        .finally(() => {
          refreshing = null;
        });
    }
    return (await refreshing).idToken;
  },
};
