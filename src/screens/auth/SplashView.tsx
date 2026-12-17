import React from "react";
import { ActivityIndicator, View } from "react-native";
import { useAppTheme } from "../../theme";
import { NurvivoLogo } from "../../components/NurvivoLogo";

/** Shown for a moment at launch while the saved session is restored. */
export function SplashView() {
  const { colors } = useAppTheme();
  return (
    <View style={{ flex: 1, alignItems: "center", justifyContent: "center", gap: 24, backgroundColor: colors.background }}>
      <NurvivoLogo width={200} />
      <ActivityIndicator color={colors.primary} />
    </View>
  );
}
