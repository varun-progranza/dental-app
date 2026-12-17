import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { pushService } from "../services/push";
import { authService, AuthUser, SignInChallenge, SignInOutcome } from "../services/auth";
import { setUnauthorizedHandler } from "../services/api";

interface AuthContextValue {
  user: AuthUser | null;
  /** True while the saved session is being restored at launch. */
  restoring: boolean;
  signIn: (email: string, password: string) => Promise<SignInOutcome>;
  answerMfa: (challenge: SignInChallenge, code: string) => Promise<SignInOutcome>;
  setNewPassword: (challenge: SignInChallenge, password: string) => Promise<SignInOutcome>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [restoring, setRestoring] = useState(true);

  useEffect(() => {
    authService
      .restore()
      .then(setUser)
      .finally(() => setRestoring(false));
  }, []);

  const signOut = useCallback(async () => {
    await pushService.unregister(); // while the session is still valid
    await authService.signOut();
    setUser(null);
  }, []);

  useEffect(() => {
    setUnauthorizedHandler(() => {
      void signOut();
    });
    return () => setUnauthorizedHandler(null);
  }, [signOut]);

  const apply = useCallback((outcome: SignInOutcome) => {
    if (outcome.type === "signedIn") setUser(outcome.user);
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
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside <AuthProvider>");
  return ctx;
}
