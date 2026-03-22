import * as fs from 'fs';
import * as path from 'path';
import * as crypto from 'crypto';
import { Client } from 'pg';
import * as dotenv from 'dotenv';

dotenv.config();

const MIGRATIONS_DIR = path.join(__dirname, '..', 'db', 'migrations');

interface MigrationRecord {
  migration_name: string;
  checksum: string;
  execution_ms: number;
}

function computeChecksum(content: string): string {
  return crypto.createHash('sha256').update(content, 'utf8').digest('hex');
}

async function ensureMigrationHistoryTable(client: Client): Promise<void> {
  await client.query(`
    CREATE TABLE IF NOT EXISTS migration_history (
      id              SERIAL      PRIMARY KEY,
      migration_name  VARCHAR(256) NOT NULL UNIQUE,
      applied_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      checksum        VARCHAR(64) NOT NULL,
      execution_ms    INTEGER     NOT NULL
    );
  `);
}

async function getAppliedMigrations(client: Client): Promise<Map<string, string>> {
  const result = await client.query<{ migration_name: string; checksum: string }>(
    `SELECT migration_name, checksum FROM migration_history ORDER BY id ASC`
  );
  const applied = new Map<string, string>();
  for (const row of result.rows) {
    applied.set(row.migration_name, row.checksum);
  }
  return applied;
}

function getMigrationFiles(): string[] {
  if (!fs.existsSync(MIGRATIONS_DIR)) {
    throw new Error(`Migrations directory not found: ${MIGRATIONS_DIR}`);
  }

  const files = fs
    .readdirSync(MIGRATIONS_DIR)
    .filter((f) => f.endsWith('.sql'))
    .sort();

  return files;
}

async function recordMigration(client: Client, record: MigrationRecord): Promise<void> {
  await client.query(
    `INSERT INTO migration_history (migration_name, checksum, execution_ms)
     VALUES ($1, $2, $3)`,
    [record.migration_name, record.checksum, record.execution_ms]
  );
}

async function runMigration(client: Client, fileName: string, filePath: string): Promise<void> {
  const content = fs.readFileSync(filePath, 'utf8');
  const checksum = computeChecksum(content);

  const startTime = Date.now();

  try {
    await client.query('BEGIN');
    await client.query(content);

    const executionMs = Date.now() - startTime;

    await recordMigration(client, {
      migration_name: fileName,
      checksum,
      execution_ms: executionMs,
    });

    await client.query('COMMIT');

    console.log(`  ✓ Applied: ${fileName} (${executionMs}ms)`);
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  }
}

async function runMigrations(): Promise<void> {
  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) {
    throw new Error('DATABASE_URL environment variable is not set');
  }

  const client = new Client({ connectionString: databaseUrl });

  try {
    console.log('Connecting to database...');
    await client.connect();
    console.log('Connected.\n');

    console.log('Ensuring migration_history table exists...');
    await ensureMigrationHistoryTable(client);
    console.log('Done.\n');

    const appliedMigrations = await getAppliedMigrations(client);
    const migrationFiles = getMigrationFiles();

    if (migrationFiles.length === 0) {
      console.log('No migration files found in', MIGRATIONS_DIR);
      return;
    }

    console.log(`Found ${migrationFiles.length} migration file(s).\n`);

    let appliedCount = 0;
    let skippedCount = 0;
    let checksumMismatchCount = 0;

    for (const fileName of migrationFiles) {
      const filePath = path.join(MIGRATIONS_DIR, fileName);

      if (appliedMigrations.has(fileName)) {
        const storedChecksum = appliedMigrations.get(fileName)!;
        const currentContent = fs.readFileSync(filePath, 'utf8');
        const currentChecksum = computeChecksum(currentContent);

        if (storedChecksum !== currentChecksum) {
          console.warn(
            `  ⚠ CHECKSUM MISMATCH for already-applied migration: ${fileName}`
          );
          console.warn(`    Stored:  ${storedChecksum}`);
          console.warn(`    Current: ${currentChecksum}`);
          checksumMismatchCount++;
        } else {
          console.log(`  - Skipped (already applied): ${fileName}`);
          skippedCount++;
        }
        continue;
      }

      console.log(`  → Running: ${fileName}`);
      await runMigration(client, fileName, filePath);
      appliedCount++;
    }

    console.log('\n========================================');
    console.log(`Migration run complete.`);
    console.log(`  Applied:   ${appliedCount}`);
    console.log(`  Skipped:   ${skippedCount}`);
    if (checksumMismatchCount > 0) {
      console.log(`  Mismatches (WARNING): ${checksumMismatchCount}`);
    }
    console.log('========================================\n');

    if (checksumMismatchCount > 0) {
      process.exitCode = 1;
    }
  } catch (err) {
    console.error('\n✗ Migration failed:', err instanceof Error ? err.message : err);
    if (err instanceof Error && err.stack) {
      console.error(err.stack);
    }
    process.exitCode = 1;
  } finally {
    await client.end();
    console.log('Database connection closed.');
  }
}

runMigrations();