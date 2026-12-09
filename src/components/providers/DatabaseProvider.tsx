import React, { useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { useMigrations } from 'drizzle-orm/expo-sqlite/migrator';
import { db, ensureRuntimeMigrations } from '@/db/client';
import migrations from '@/db/migrations';
import { Colors, FontFamily, FontSize, FontWeight, Spacing } from '@/theme/tokens';

interface DatabaseProviderProps {
  children: React.ReactNode;
}

export function DatabaseProvider({ children }: DatabaseProviderProps) {
  const { success, error } = useMigrations(db, migrations);
  const [runtimeReady, setRuntimeReady] = useState(false);
  const [runtimeError, setRuntimeError] = useState<Error | null>(null);

  useEffect(() => {
    if (!success) return;

    try {
      ensureRuntimeMigrations();
      setRuntimeReady(true);
      if (__DEV__) {
        console.log('[DB] Migrations ready');
      }
    } catch (err) {
      setRuntimeError(err instanceof Error ? err : new Error(String(err)));
    }
  }, [success]);

  const activeError = error ?? runtimeError;

  if (activeError) {
    return (
      <View style={styles.centerContainer}>
        <Text style={styles.errorTitle}>Database Migration Failed</Text>
        <Text style={styles.errorMessage}>{activeError.message}</Text>
      </View>
    );
  }

  if (!success || !runtimeReady) {
    return (
      <View style={styles.centerContainer}>
        <ActivityIndicator size="large" color={Colors.tier.core} />
      </View>
    );
  }

  return <>{children}</>;
}

const styles = StyleSheet.create({
  centerContainer: {
    flex: 1,
    backgroundColor: Colors.bg.void,
    alignItems: 'center',
    justifyContent: 'center',
    padding: Spacing.lg,
  },
  errorTitle: {
    color: Colors.semantic.danger,
    fontSize: FontSize.lg,
    fontWeight: FontWeight.bold,
    marginBottom: Spacing.sm,
    textAlign: 'center',
  },
  errorMessage: {
    color: Colors.text.secondary,
    fontSize: FontSize.sm,
    fontFamily: FontFamily.mono,
    textAlign: 'center',
    lineHeight: 20,
  },
});
