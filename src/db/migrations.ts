import type { Client } from "@libsql/client";

const MIGRATIONS_TABLE = `CREATE TABLE IF NOT EXISTS schema_migrations (
  version INTEGER PRIMARY KEY,
  applied_at INTEGER NOT NULL
)`;

export async function ensureSchemaVersion(client: Client, migrations: readonly { version: number; statements: readonly string[] }[]): Promise<void> {
  await client.execute(MIGRATIONS_TABLE);
  const applied = new Set(
    (await client.execute("SELECT version FROM schema_migrations ORDER BY version")).rows.map((row) => Number(row.version)),
  );
  for (const migration of migrations) {
    if (applied.has(migration.version)) continue;
    const tx = await client.transaction("write");
    try {
      // Versioned DDL must be idempotent: concurrent cold starts can both
      // observe a missing version before either transaction commits.
      await tx.batch([
        ...migration.statements.map((sql) => ({ sql })),
        {
        sql: "INSERT OR IGNORE INTO schema_migrations (version, applied_at) VALUES (?, ?)",
        args: [migration.version, Date.now()],
        },
      ]);
      await tx.commit();
    } catch (error) {
      await tx.rollback();
      throw error;
    }
  }
}
