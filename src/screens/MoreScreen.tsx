import React from 'react';
import { View, Text, StyleSheet, ScrollView, Pressable, Alert } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Ionicons } from '@expo/vector-icons';
import { useStyles, useAppTheme, Spacing, ThemeColors } from '../theme';
import { ScreenHeader } from '../components/ScreenHeader';
import { RootStackParamList } from '../navigation/AppNavigator';
import { useAuth } from '../context/AuthContext';

type NavigationProp = NativeStackNavigationProp<RootStackParamList>;
type IconName = keyof typeof Ionicons.glyphMap;

interface MenuItem {
  key: string;
  icon: IconName;
  title: string;
  subtitle: string;
  route: 'Prescription' | 'Analytics' | 'Profile';
}

const ITEMS: MenuItem[] = [
  // Rx Help lives here rather than in the tab bar.
  { key: 'rx', icon: 'medkit-outline', title: 'Prescription (Rx Help)', subtitle: 'Prescriptions and dosing assistance', route: 'Prescription' },
  { key: 'analytics', icon: 'bar-chart-outline', title: 'Analytics', subtitle: 'Practice insights and statistics', route: 'Analytics' },
  { key: 'settings', icon: 'settings-outline', title: 'Profile Settings', subtitle: 'Account, appearance, clinical, plan, security', route: 'Profile' },
];

export function MoreScreen() {
  const navigation = useNavigation<NavigationProp>();
  const { colors } = useAppTheme();
  const { user, signOut } = useAuth();
  const styles = useStyles(stylesFactory);

  const initial = (user?.name.replace(/^dr\.?\s*/i, '').trim()[0] ?? 'D').toUpperCase();

  const confirmSignOut = () =>
    Alert.alert('Sign out?', 'You will need to log in again to access your notes.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Sign Out', style: 'destructive', onPress: () => signOut() },
    ]);

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <ScrollView contentContainerStyle={styles.scrollContent}>
        <ScreenHeader title="More" subtitle="Tools, settings and your account" />

        <Pressable
          style={({ pressed }) => [styles.profile, pressed && styles.pressed]}
          onPress={() => navigation.navigate('Profile')}
          accessibilityRole="button"
          accessibilityLabel={`${user?.name ?? 'Profile'}, open profile settings`}
        >
          <View style={styles.avatar}>
            <Text style={styles.avatarText}>{initial}</Text>
          </View>
          <View style={styles.flex}>
            <Text style={styles.profileName}>{user?.name}</Text>
            <Text style={styles.profileEmail} numberOfLines={1}>{user?.email}</Text>
          </View>
          <Ionicons name="chevron-forward" size={20} color={colors.muted} />
        </Pressable>

        <View style={styles.group}>
          {ITEMS.map((item, i) => (
            <Pressable
              key={item.key}
              style={({ pressed }) => [styles.item, i > 0 && styles.itemBorder, pressed && styles.pressed]}
              onPress={() => navigation.navigate(item.route)}
              accessibilityRole="button"
            >
              <View style={styles.iconContainer}>
                <Ionicons name={item.icon} size={20} color={colors.primary} />
              </View>
              <View style={styles.flex}>
                <Text style={styles.itemTitle}>{item.title}</Text>
                <Text style={styles.itemSubtitle}>{item.subtitle}</Text>
              </View>
              <Ionicons name="chevron-forward" size={18} color={colors.muted} />
            </Pressable>
          ))}
        </View>

        <Pressable
          style={({ pressed }) => [styles.signOut, pressed && styles.pressed]}
          onPress={confirmSignOut}
          accessibilityRole="button"
        >
          <Ionicons name="log-out-outline" size={20} color={colors.error[600]} />
          <Text style={styles.signOutText}>Sign Out</Text>
        </Pressable>
      </ScrollView>
    </SafeAreaView>
  );
}

const stylesFactory = (colors: ThemeColors, isDark: boolean) =>
  StyleSheet.create({
    container: { flex: 1, backgroundColor: colors.background },
    flex: { flex: 1 },
    scrollContent: { padding: Spacing.md, gap: 14 },
    pressed: { opacity: 0.7 },
    profile: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
      padding: 14,
      borderRadius: 18,
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.border,
    },
    avatar: {
      width: 48,
      height: 48,
      borderRadius: 24,
      backgroundColor: isDark ? colors.primaryLight : colors.mint[100],
      alignItems: 'center',
      justifyContent: 'center',
    },
    avatarText: { fontSize: 19, fontWeight: '700', color: colors.primary },
    profileName: { fontSize: 16, fontWeight: '600', color: colors.text },
    profileEmail: { fontSize: 13, color: colors.textSecondary, marginTop: 2 },
    group: {
      borderRadius: 18,
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.border,
      overflow: 'hidden',
    },
    item: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14 },
    itemBorder: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
    iconContainer: {
      width: 38,
      height: 38,
      borderRadius: 10,
      backgroundColor: isDark ? colors.primaryScale[900] : colors.mint[100],
      alignItems: 'center',
      justifyContent: 'center',
    },
    itemTitle: { fontSize: 15, fontWeight: '600', color: colors.text },
    itemSubtitle: { fontSize: 12.5, color: colors.textSecondary, marginTop: 2 },
    signOut: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 8,
      height: 50,
      borderRadius: 14,
      borderWidth: 1,
      borderColor: isDark ? colors.border : colors.error[100],
      backgroundColor: colors.surface,
    },
    signOutText: { fontSize: 15, fontWeight: '600', color: colors.error[600] },
  });
