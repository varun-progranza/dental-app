/**
 * Inactivity tracking for the 15-minute automatic sign-out (privacy requirement, same as the web app).
 *
 * - Touches anywhere in the app count as activity (see AuthProvider).
 * - While something holds the app awake (an active recording), the user is never signed out.
 * - The last activity time is saved, so a session left idle while the app was closed or killed
 *   is not restored on the next launch.
 */
import AsyncStorage from "@react-native-async-storage/async-storage";

export const INACTIVITY_LIMIT_MS = 15 * 60 * 1000;
const KEY = "nurvivo.lastActiveAt";
const PERSIST_EVERY_MS = 30 * 1000;

let lastActive = Date.now();
let lastPersisted = 0;
let holds = 0;

function persist(now = Date.now()) {
  lastPersisted = now;
  void AsyncStorage.setItem(KEY, String(lastActive)).catch(() => undefined);
}

export const inactivity = {
  /** Record user activity. Cheap enough to call on every touch. */
  touch() {
    const now = Date.now();
    lastActive = now;
    if (now - lastPersisted > PERSIST_EVERY_MS) persist(now);
  },

  /** Save the latest activity time now (e.g. when the app goes to the background). */
  flush() {
    persist();
  },

  /** Keep the session alive, e.g. for the length of a recording. Returns the release function. */
  hold(): () => void {
    holds += 1;
    let released = false;
    return () => {
      if (released) return;
      released = true;
      holds -= 1;
      inactivity.touch();
    };
  },

  /** True when the user has been idle past the limit and nothing holds the app awake. */
  isExpired(now = Date.now()) {
    return holds === 0 && now - lastActive > INACTIVITY_LIMIT_MS;
  },

  /** At launch: was the saved session left idle past the limit? Then starts a fresh activity period. */
  async expiredSinceLastRun(): Promise<boolean> {
    const saved = Number(await AsyncStorage.getItem(KEY).catch(() => null));
    const expired = saved > 0 && Date.now() - saved > INACTIVITY_LIMIT_MS;
    lastActive = Date.now();
    persist();
    return expired;
  },

  /** A new session starts active (after sign-in). */
  reset() {
    lastActive = Date.now();
    persist();
  },
};
