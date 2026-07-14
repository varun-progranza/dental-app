import React from "react";
import { NavigationContainer } from "@react-navigation/native";
import { createBottomTabNavigator } from "@react-navigation/bottom-tabs";
import { createNativeStackNavigator } from "@react-navigation/native-stack";
import { getAppTheme, useAppTheme } from "../theme";
import { TabBarIcon } from "../components/TabBarIcon";
import { DashboardScreen } from "../screens/DashboardScreen";
import { NotesScreen } from "../screens/NotesScreen";
import { HistoryScreen } from "../screens/HistoryScreen";
import { AnalyticsScreen } from "../screens/AnalyticsScreen";
import { PrescriptionScreen } from "../screens/PrescriptionScreen";
import { MoreScreen } from "../screens/MoreScreen";

export type RootStackParamList = {
  MainTabs: undefined;
  Analytics: undefined;
  Prescription: undefined;
};

export type MainTabParamList = {
  Dashboard: undefined;
  Notes: undefined;
  History: undefined;
  More: undefined;
};

const Stack = createNativeStackNavigator<RootStackParamList>();
const Tab = createBottomTabNavigator<MainTabParamList>();

function MainTabs() {
  const { colors } = useAppTheme();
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
          height: 60,
          paddingBottom: 10,
          paddingTop: 8,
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
  const navigationTheme = getAppTheme(isDark);
  return (
    <NavigationContainer theme={navigationTheme}>
      <Stack.Navigator screenOptions={{ headerShown: false }}>
        <Stack.Screen name="MainTabs" component={MainTabs} />
        <Stack.Screen name="Analytics" component={AnalyticsScreen} />
        <Stack.Screen name="Prescription" component={PrescriptionScreen} />
      </Stack.Navigator>
    </NavigationContainer>
  );
}
