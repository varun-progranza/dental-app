import React, { useEffect } from "react";
import { Alert } from "react-native";
import { createNavigationContainerRef, NavigationContainer } from "@react-navigation/native";
import { pushService } from "../services/push";
import { createBottomTabNavigator } from "@react-navigation/bottom-tabs";
import { createNativeStackNavigator } from "@react-navigation/native-stack";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { getAppTheme, useAppTheme } from "../theme";
import { TabBarIcon } from "../components/TabBarIcon";
import { DashboardScreen } from "../screens/DashboardScreen";
import { NotesScreen } from "../screens/NotesScreen";
import { HistoryScreen } from "../screens/HistoryScreen";
import { AnalyticsScreen } from "../screens/AnalyticsScreen";
import { PrescriptionScreen } from "../screens/PrescriptionScreen";
import { MoreScreen } from "../screens/MoreScreen";
import { AuthScreen } from "../screens/auth/AuthScreen";
import { ProfileScreen } from "../screens/ProfileScreen";
import { NoteDetailScreen } from "../screens/NoteDetailScreen";
import TreatmentPlanningScreen from "../screens/TreatmentPlanningScreen";
import { ApprovalPendingScreen } from "../screens/auth/ApprovalPendingScreen";
import { SplashView } from "../screens/auth/SplashView";
import { useAuth } from "../context/AuthContext";

export type RootStackParamList = {
  Auth: undefined;
  MainTabs: undefined;
  Profile: undefined;
  Analytics: undefined;
  Prescription: undefined;
  NoteDetail: { noteId: string };
  TreatmentPlanning: undefined;
  ApprovalPending: undefined;
};

export type MainTabParamList = {
  Dashboard: undefined;
  Notes: undefined;
  /** `patientName` pre-filters the list (Dashboard → Recent Patients). */
  History: { patientName?: string; nonce?: number } | undefined;
  More: undefined;
};

const Stack = createNativeStackNavigator<RootStackParamList>();
export const navigationRef = createNavigationContainerRef<RootStackParamList>();

/**
 * Where a tapped notification goes (docs/Nurvivo-Mobile-Push-Notifications.md):
 *   { type: "note_ready", noteId }   → that draft, to review and save
 *   { type: "visit_failed", jobId }  → Notes, with a message
 *   { noteId } / { screen }          → older test payloads
 * A tap can arrive while signed out (inactivity sign-out keeps the push token), so it waits
 * here until the signed-in stack exists, i.e. until after login.
 */
let pendingTap: Record<string, unknown> | null = null;

function openFromPayload(data: Record<string, unknown>) {
  if (data.type === "signed_out") return; // our own local notification
  pendingTap = data;
  openPendingTap();
}

function openPendingTap() {
  if (!pendingTap || !navigationRef.isReady()) return;
  if (!navigationRef.getRootState()?.routeNames.includes("MainTabs")) return; // signed out: after login
  const data = pendingTap;
  pendingTap = null;
  const noteId = typeof data.noteId === "string" ? data.noteId : undefined;
  const screen = typeof data.screen === "string" ? data.screen : undefined;
  if (data.type === "visit_failed") {
    navigationRef.navigate("MainTabs", { screen: "Notes" } as never);
    // Fixed text, no patient information.
    Alert.alert(
      "Recording not processed",
      "A visit recording couldn't be processed. Please record the visit again, or type the note instead.",
    );
    return;
  }
  if (noteId) return navigationRef.navigate("NoteDetail", { noteId });
  if (screen === "Profile" || screen === "Analytics") return navigationRef.navigate(screen);
  if (screen === "History" || screen === "Dashboard" || screen === "Notes")
    return navigationRef.navigate("MainTabs", { screen } as never);
}
const Tab = createBottomTabNavigator<MainTabParamList>();

function MainTabs() {
  const { colors } = useAppTheme();
  const insets = useSafeAreaInsets();
  // Keep the tabs clear of the home indicator / gesture bar and rounded corners.
  const bottomPad = Math.max(insets.bottom, 10);
  return (
    <Tab.Navigator
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.primary,
        tabBarInactiveTintColor: colors.textSecondary,
        tabBarLabelStyle: {
          fontSize: 10,
        },
        tabBarStyle: {
          backgroundColor: colors.background,
          borderTopColor: colors.border,
          height: 56 + bottomPad,
          paddingBottom: bottomPad,
          paddingTop: 8,
          paddingLeft: Math.max(insets.left, 8),
          paddingRight: Math.max(insets.right, 8),
        },
        tabBarItemStyle: {
          paddingVertical: 2,
        },
      }}
    >
      <Tab.Screen
        name="Dashboard"
        component={DashboardScreen}
        options={{
          tabBarLabel: "Dashboard",
          tabBarIcon: ({ color, size }) => (
            <TabBarIcon name="home" color={color} size={size} />
          ),
        }}
      />
      <Tab.Screen
        name="Notes"
        component={NotesScreen}
        options={{
          tabBarLabel: "Notes",
          tabBarIcon: ({ color, size }) => (
            <TabBarIcon name="document-text" color={color} size={size} />
          ),
        }}
      />
      <Tab.Screen
        name="History"
        component={HistoryScreen}
        options={{
          tabBarLabel: "History",
          tabBarIcon: ({ color, size }) => (
            <TabBarIcon name="time" color={color} size={size} />
          ),
        }}
      />

      <Tab.Screen
        name="More"
        component={MoreScreen}
        options={{
          tabBarLabel: "More",
          tabBarIcon: ({ color, size }) => (
            <TabBarIcon name="ellipsis-horizontal" color={color} size={size} />
          ),
        }}
      />
    </Tab.Navigator>
  );
}

export function AppNavigator() {
  const { isDark } = useAppTheme();
  const { user, restoring } = useAuth();
  const navigationTheme = getAppTheme(isDark);
  // Same gate as the web ProtectedRoute: unapproved, non-admin accounts can't use the app yet.
  const approved = !!user && (user.approvalStatus === "approved" || user.isAdmin);

  useEffect(() => pushService.listen(openFromPayload), []);
  // Ask for notification permission and register the device once a usable account is signed in,
  // and again whenever the token changes.
  useEffect(() => {
    if (!approved) return;
    void pushService.register();
    return pushService.watchTokenChanges();
  }, [approved, user?.id]);

  if (restoring) return <SplashView />;
  return (
    <NavigationContainer
      ref={navigationRef}
      theme={navigationTheme}
      onReady={openPendingTap}
      // Signing in swaps the stack, which lands here: open a notification tapped while signed out.
      onStateChange={openPendingTap}
    >
      <Stack.Navigator screenOptions={{ headerShown: false }}>
        {user && !approved ? (
          <Stack.Screen name="ApprovalPending" component={ApprovalPendingScreen} />
        ) : user ? (
          <>
            <Stack.Screen name="MainTabs" component={MainTabs} />
            <Stack.Screen name="Profile" component={ProfileScreen} />
            <Stack.Screen name="Analytics" component={AnalyticsScreen} />
            <Stack.Screen name="Prescription" component={PrescriptionScreen} />
            <Stack.Screen name="NoteDetail" component={NoteDetailScreen} />
            <Stack.Screen name="TreatmentPlanning" component={TreatmentPlanningScreen} />
          </>
        ) : (
          // Signed out: only the auth screen exists, so back gestures can't reach the app.
          <Stack.Screen name="Auth" component={AuthScreen} />
        )}
      </Stack.Navigator>
    </NavigationContainer>
  );
}
