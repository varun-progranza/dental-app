/**
 * Push notifications (client side).
 *
 * - Shows notifications while the app is open, and sets up the Android "default" channel.
 * - After sign-in (approved users only) it asks for permission and gets the native device token:
 *   an FCM registration token on Android, an APNs token on iOS. Native tokens work with AWS SNS
 *   platform endpoints or FCM directly, which suits the AWS backend.
 * - The token is sent to the backend only when ENV.pushRegisterRoute is set. The API has no
 *   device-registration route yet (it isn't in the API answers doc). See docs/Push-Notifications.md.
 * - Tapping a notification opens the screen named in its data payload (see openFromPayload).
 */
import { Platform } from "react-native";
import * as Device from "expo-device";
import * as Notifications from "expo-notifications";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { ENV } from "../config/env";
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

export type PushResult =
  | { status: "registered" | "token-only"; token: string }
  | { status: "denied" | "unsupported" | "error"; message?: string };

export const pushService = {
  /** Ask for permission (Android 13+ / iOS show a prompt once), get the token, register it. */
  async register(): Promise<PushResult> {
    if (!Device.isDevice) return { status: "unsupported", message: "Push needs a real device." };
    try {
      await ensureAndroidChannel();
      let { status } = await Notifications.getPermissionsAsync();
      if (status !== "granted") status = (await Notifications.requestPermissionsAsync()).status;
      if (status !== "granted") return { status: "denied" };

      // Fails on Android until android/app google-services.json (Firebase) is in the build.
      const { data: token } = await Notifications.getDevicePushTokenAsync();
      const tokenStr = String(token);
      await AsyncStorage.setItem(TOKEN_KEY, tokenStr);
      if (!ENV.pushRegisterRoute) {
        if (__DEV__) console.log(`[push] ${Platform.OS} token (not sent, no register route):`, tokenStr);
        return { status: "token-only", token: tokenStr };
      }
      await api.post(ENV.pushRegisterRoute, {
        token: tokenStr,
        platform: Platform.OS, // "android" → FCM token, "ios" → APNs token
        device_name: Device.deviceName ?? Device.modelName ?? undefined,
      });
      return { status: "registered", token: tokenStr };
    } catch (e: any) {
      if (__DEV__) console.warn("[push] registration failed:", e?.message);
      return { status: "error", message: e?.message };
    }
  },

  /** Call before signing out, while the ID token still works, so the next user doesn't get this user's alerts. */
  async unregister(): Promise<void> {
    const token = await AsyncStorage.getItem(TOKEN_KEY);
    await AsyncStorage.removeItem(TOKEN_KEY);
    if (!token || !ENV.pushUnregisterRoute) return;
    await api.post(ENV.pushUnregisterRoute, { token }).catch(() => undefined);
  },

  /** Tap handling, including the tap that launched the app. Returns an unsubscribe function. */
  listen(open: (data: Record<string, unknown>) => void): () => void {
    const handled = new Set<string>();
    const handle = (r: Notifications.NotificationResponse | null) => {
      if (!r || handled.has(r.notification.request.identifier)) return;
      handled.add(r.notification.request.identifier);
      open((r.notification.request.content.data ?? {}) as Record<string, unknown>);
    };
    const last = Notifications.getLastNotificationResponse();
    handle(last);
    const sub = Notifications.addNotificationResponseReceivedListener(handle);
    return () => sub.remove();
  },
};
