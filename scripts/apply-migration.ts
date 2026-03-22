import * as fs from 'fs';
import * as path from 'path';
import { db } from '../db/index';
import { sql } from 'drizzle-orm';

/**
 * Script to apply the relay sessions migration manually.
 *
 * Run with:
 *   npx ts-node scripts/apply-migration.ts
 *
 * This reads drizzle/migrations/0001_add_relay_sessions.sql and executes it
 * via the Drizzle db client, as a reliable alternative to the psql command.
 */

async function applyMigration(): Promise<void> {
  const migrationFilePath = path.resolve(
    __dirname,
    '../drizzle/migrations/0001_add_relay_sessions.sql'
  );

  console.log(`[apply-migration] Reading migration file: ${migrationFilePath}`);

  if (!fs.existsSync(migrationFilePath)) {
    console.error(
      `[apply-migration] ERROR: Migration file not found at ${migrationFilePath}`
    );
    console.error(
      '[apply-migration] Make sure to run "npx drizzle-kit generate:pg" first to generate the migration file.'
    );
    process.exit(1);
  }

  const migrationSQL = fs.readFileSync(migrationFilePath, 'utf-8');

  if (!migrationSQL.trim()) {
    console.error('[apply-migration] ERROR: Migration file is empty.');
    process.exit(1);
  }

  console.log('[apply-migration] Migration SQL loaded successfully.');
  console.log('[apply-migration] SQL preview (first 500 chars):');
  console.log(migrationSQL.substring(0, 500));
  console.log('...');

  console.log('[apply-migration] Connecting to database and executing migration...');

  try {
    // Execute the raw SQL via Drizzle's execute method
    // Split on statement-ending semicolons to handle multi-statement migrations
    const statements = migrationSQL
      .split(/;\s*$/m)
      .map((s) => s.trim())
      .filter((s) => s.length > 0);

    if (statements.length === 0) {
      console.warn('[apply-migration] WARNING: No SQL statements found after parsing.');
      process.exit(0);
    }

    console.log(`[apply-migration] Found ${statements.length} SQL statement(s) to execute.`);

    for (let i = 0; i < statements.length; i++) {
      const statement = statements[i];
      console.log(`[apply-migration] Executing statement ${i + 1}/${statements.length}...`);
      console.log(`  Preview: ${statement.substring(0, 100)}${statement.length > 100 ? '...' : ''}`);

      await db.execute(sql.raw(statement));

      console.log(`[apply-migration] Statement ${i + 1} executed successfully.`);
    }

    console.log('\n[apply-migration] ✅ Migration applied successfully!');
    console.log('[apply-migration] The relay_sessions table should now exist in your database.');
  } catch (error: unknown) {
    const err = error as Error & { code?: string; detail?: string };

    if (err.code === '42P07') {
      // PostgreSQL error code for "relation already exists"
      console.warn(
        '[apply-migration] ⚠️  Table already exists (PostgreSQL error 42P07). Migration may have already been applied.'
      );
      console.warn('[apply-migration] If you need to re-run, drop the table first or use a fresh migration.');
      process.exit(0);
    }

    console.error('[apply-migration] ❌ Migration failed with error:');
    console.error(`  Message: ${err.message}`);

    if (err.code) {
      console.error(`  PostgreSQL Error Code: ${err.code}`);
    }

    if (err.detail) {
      console.error(`  Detail: ${err.detail}`);
    }

    console.error('\n[apply-migration] Stack trace:');
    console.error(err.stack);

    process.exit(1);
  }
}

// Main entry point
applyMigration()
  .then(() => {
    console.log('[apply-migration] Script completed. Exiting...');
    process.exit(0);
  })
  .catch((unexpectedError: unknown) => {
    console.error('[apply-migration] Unexpected top-level error:', unexpectedError);
    process.exit(1);
  });