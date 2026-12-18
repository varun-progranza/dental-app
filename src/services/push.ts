/**
 * Push notifications (client side). Spec: docs/Nurvivo-Mobile-Push-Notifications.md
 *
 * - The server sends through the Expo push service, so the app registers an Expo push token
 *   (ExponentPushToken[...]) with `register-push-token`, after sign-in and whenever it changes.
 * - Only a manual "Sign out" calls `unregister-push-token`. The automatic inactivity sign-out keeps
 *   the token, so "note ready" still arrives and its tap leads back to login.
 * - Notifications must never contain patient information, local ones included.
 */
import { Platform } from "react-native";
import Constants from "expo-constants";
import * as Device from "expo-device";
import * as Notifications from "expo-notifications";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { api } from "./api";

const TOKEN_KEY = "nurvivo.push.token";

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});

async function ensureAndroidChannel() {
  if (Platform.OS !== "android") return;
  await Notifications.setNotificationChannelAsync("default", {
    name: "General",
    importance: Notifications.AndroidImportance.HIGH,
    vibrationPattern: [0, 200, 120, 200],
    lightColor: "#0E7C6B",
  });
}

/** Written to app.json (extra.eas.projectId) by `eas init`; Expo push tokens need it. */
function easProjectId(): string | undefined {
  return Constants.expoConfig?.extra?.eas?.projectId ?? Constants.easConfig?.projectId;
}

export type PushResult =
  | { status: "registered"; token: string }
  | { status: "denied" | "unsupported" | "error"; message?: string };

/** Serialises registrations: sign-in and a token change can fire together. */
let inFlight: Promise<PushResult> | null = null;

async function registerNow(): Promise<PushResult> {
  // Android emulators with Google Play services get tokens; the iOS Simulator can't.
  if (!Device.isDevice && Platform.OS === "ios") {
    return { status: "unsupported", message: "Push needs a real iPhone." };
  }
  const projectId = easProjectId();
  if (!projectId) {
    if (__DEV__) console.warn("[push] No EAS projectId. Run `npx eas-cli init` (docs/Push-Notifications.md).");
    return { status: "error", message: "Push isn't set up for this build." };
  }
  try {
    await ensureAndroidChannel();
    let { status } = await Notifications.getPermissionsAsync();
    if (status !== "granted") status = (await Notifications.requestPermissionsAsync()).status;
    if (status !== "granted") return { status: "denied" };

    const { data: token } = await Notifications.getExpoPushTokenAsync({ projectId });
    // Safe to repeat; if another dentist signed in on this phone, the token moves to them.
    await api.post("register-push-token", { token, platform: Platform.OS === "ios" ? "ios" : "android" });
    await AsyncStorage.setItem(TOKEN_KEY, token);
    if (__DEV__) console.log("[push] registered", token);
    return { status: "registered", token };
  } catch (e: any) {
    if (__DEV__) console.warn("[push] registration failed:", e?.message);
    return { status: "error", message: e?.message };
  }
}

export const pushService = {
  /** Ask for permission (shown once), get the Expo push token and register it for the signed-in user. */
  register(): Promise<PushResult> {
    if (!inFlight) inFlight = registerNow().finally(() => (inFlight = null));
    return inFlight;
  },

  /** Re-register when the OS rotates the device token (which changes the Expo token). */
  watchTokenChanges(): () => void {
    const sub = Notifications.addPushTokenListener(() => void pushService.register());
    return () => sub.remove();
  },

  /** Manual "Sign out" only. Call while the ID token still works. */
  async unregister(): Promise<void> {
    const token = await AsyncStorage.getItem(TOKEN_KEY);
    await AsyncStorage.removeItem(TOKEN_KEY);
    if (!token) return;
    await api.post("unregister-push-token", { token }).catch(() => undefined);
  },

  /** Local notification after the inactivity sign-out. Fixed text: no patient information. */
  async notifySignedOut(): Promise<void> {
    await Notifications.scheduleNotificationAsync({
      content: {
        title: "Signed out",
        body: "You were signed out after 15 minutes of inactivity.",
        data: { type: "signed_out" },
      },
      trigger: null,
    }).catch(() => undefined);
  },

  /** Tap handling, including the tap that launched the app. Returns an unsubscribe function. */
  listen(open: (data: Record<string, unknown>) => void): () => void {
    const handled = new Set<string>();
    const handle = (r: Notifications.NotificationResponse | null) => {
      if (!r || handled.has(r.notification.request.identifier)) return;
      handled.add(r.notification.request.identifier);
      open((r.notification.request.content.data ?? {}) as Record<string, unknown>);
    };
    handle(Notifications.getLastNotificationResponse());
    const sub = Notifications.addNotificationResponseReceivedListener(handle);
    return () => sub.remove();
  },
};
