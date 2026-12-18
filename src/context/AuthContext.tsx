import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { AppState, View } from "react-native";
import { pushService } from "../services/push";
import { authService, AuthUser, SignInChallenge, SignInOutcome } from "../services/auth";
import { setUnauthorizedHandler } from "../services/api";
import { inactivity } from "../services/inactivity";

const CHECK_EVERY_MS = 30 * 1000;

interface AuthContextValue {
  user: AuthUser | null;
  /** True while the saved session is being restored at launch. */
  restoring: boolean;
  signIn: (email: string, password: string) => Promise<SignInOutcome>;
  answerMfa: (challenge: SignInChallenge, code: string) => Promise<SignInOutcome>;
  setNewPassword: (challenge: SignInChallenge, password: string) => Promise<SignInOutcome>;
  /** The user's own "Sign out": also unregisters this phone from push. */
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [restoring, setRestoring] = useState(true);

  useEffect(() => {
    (async () => {
      // A session left idle past the limit while the app was closed is not restored.
      if (await inactivity.expiredSinceLastRun()) {
        await authService.signOut();
        return null;
      }
      return authService.restore();
    })()
      .then(setUser)
      .catch(() => setUser(null))
      .finally(() => setRestoring(false));
  }, []);

  const signOut = useCallback(async () => {
    await pushService.unregister(); // while the session is still valid
    await authService.signOut();
    setUser(null);
  }, []);

  /**
   * Inactivity or an expired session. Keeps the push token registered, so "note ready" still
   * arrives and its tap leads back to login (docs/Nurvivo-Mobile-Push-Notifications.md).
   */
  const autoSignOut = useCallback(async (notify: boolean) => {
    await authService.signOut();
    setUser(null);
    if (notify) await pushService.notifySignedOut();
  }, []);

  useEffect(() => {
    setUnauthorizedHandler(() => {
      void autoSignOut(false);
    });
    return () => setUnauthorizedHandler(null);
  }, [autoSignOut]);

  // 15-minute inactivity sign-out. Timers pause in the background, so also check on return.
  useEffect(() => {
    if (!user) return;
    const check = () => {
      if (inactivity.isExpired()) void autoSignOut(true);
    };
    const timer = setInterval(check, CHECK_EVERY_MS);
    const sub = AppState.addEventListener("change", (state) => {
      if (state === "active") check();
      else inactivity.flush();
    });
    return () => {
      clearInterval(timer);
      sub.remove();
    };
  }, [user, autoSignOut]);

  const apply = useCallback((outcome: SignInOutcome) => {
    if (outcome.type === "signedIn") {
      inactivity.reset();
      setUser(outcome.user);
    }
    return outcome;
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      restoring,
      signIn: async (email, password) => apply(await authService.signIn(email, password)),
      answerMfa: async (c, code) => apply(await authService.answerMfa(c, code)),
      setNewPassword: async (c, pw) => apply(await authService.setNewPassword(c, pw)),
      signOut,
    }),
    [user, restoring, apply, signOut],
  );
  return (
    <AuthContext.Provider value={value}>
      {/* Any touch in the app counts as activity; touch events bubble here without taking the gesture. */}
      <View style={{ flex: 1 }} onTouchStart={inactivity.touch}>
        {children}
      </View>
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside <AuthProvider>");
  return ctx;
}
