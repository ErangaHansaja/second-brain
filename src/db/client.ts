import * as SQLite from 'expo-sqlite';
import { drizzle } from 'drizzle-orm/expo-sqlite';
import * as schema from './schema';

export const expoDb = SQLite.openDatabaseSync('second_brain.db');

// Enforce foreign keys (cascade deletes) on every SQLite connection session
expoDb.execSync('PRAGMA foreign_keys = ON;');

/**
 * Idempotent runtime migration for existing databases that predate the `pillar` column.
 * Safe on fresh installs where `nodes` has not yet been created by Drizzle's initial migration.
 */
export function ensureRuntimeMigrations(): void {
  const columns = expoDb.getAllSync<{ name: string }>('PRAGMA table_info(nodes);');
  if (columns.length === 0) {
    return;
  }

  const hasPillar = columns.some((col) => col.name === 'pillar');
  if (!hasPillar) {
    expoDb.execSync(
      "ALTER TABLE nodes ADD COLUMN pillar TEXT NOT NULL DEFAULT 'core';"
    );
  }
}

ensureRuntimeMigrations();

export const db = drizzle(expoDb, { schema });
