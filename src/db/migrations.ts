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
      for (const statement of migration.statements) await tx.execute(statement);
      await tx.execute({
        sql: "INSERT INTO schema_migrations (version, applied_at) VALUES (?, ?)",
        args: [migration.version, Date.now()],
      });
      await tx.commit();
    } catch (error) {
      await tx.rollback();
      throw error;
    }
  }
}
