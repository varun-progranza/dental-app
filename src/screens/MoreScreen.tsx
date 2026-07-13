import React from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { AppTheme, Spacing, BorderRadius } from '../theme';
import { Card } from '../components/Card';
import { TabBarIcon } from '../components/TabBarIcon';
import { RootStackParamList } from '../navigation/AppNavigator';

type NavigationProp = NativeStackNavigationProp<RootStackParamList>;

export function MoreScreen() {
  const navigation = useNavigation<NavigationProp>();

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <ScrollView 
        style={styles.scrollView}
        contentContainerStyle={styles.scrollContent}
      >
        <Text style={styles.title}>More Options</Text>
        
        <TouchableOpacity 
          style={styles.cardWrapper} 
          onPress={() => navigation.navigate('Analytics')}
          activeOpacity={0.8}
        >
          <Card style={styles.card} variant="elevated">
            <View style={styles.iconContainer}>
              <TabBarIcon name="bar-chart" color={AppTheme.colors.primary} size={24} />
            </View>
            <View style={styles.textContainer}>
              <Text style={styles.cardTitle}>Analytics</Text>
              <Text style={styles.cardSubtitle}>Practice insights and statistics</Text>
            </View>
            <TabBarIcon name="chevron-forward" color={AppTheme.colors.textSecondary} size={20} />
          </Card>
        </TouchableOpacity>

        <TouchableOpacity 
          style={styles.cardWrapper} 
          onPress={() => navigation.navigate('Prescription')}
          activeOpacity={0.8}
        >
          <Card style={styles.card} variant="elevated">
            <View style={styles.iconContainer}>
              <TabBarIcon name="medkit" color={AppTheme.colors.primary} size={24} />
            </View>
            <View style={styles.textContainer}>
              <Text style={styles.cardTitle}>Rx Help</Text>
              <Text style={styles.cardSubtitle}>Prescription assistance and records</Text>
            </View>
            <TabBarIcon name="chevron-forward" color={AppTheme.colors.textSecondary} size={20} />
          </Card>
        </TouchableOpacity>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: AppTheme.colors.background,
  },
  scrollContent: {
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.lg,
  },
  scrollView: {
    flex: 1,
  },
  title: {
    fontSize: 24,
    fontWeight: 'bold',
    color: AppTheme.colors.text,
    marginBottom: Spacing.xl,
  },
  cardWrapper: {
    marginBottom: Spacing.md,
  },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: Spacing.md,
    backgroundColor: AppTheme.colors.surface,
  },
  iconContainer: {
    width: 48,
    height: 48,
    borderRadius: BorderRadius.md,
    backgroundColor: AppTheme.colors.primaryScale[900],
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: Spacing.md,
  },
  textContainer: {
    flex: 1,
  },
  cardTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: AppTheme.colors.text,
    marginBottom: 4,
  },
  cardSubtitle: {
    fontSize: 14,
    color: AppTheme.colors.textSecondary,
  },
});
