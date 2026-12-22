import { createClient } from '@libsql/client';
import { readMigrationFiles } from 'drizzle-orm/migrator';

// Provisionamento explícito: nunca modifica um banco já utilizado.
const { TURSO_DATABASE_URL: url, TURSO_AUTH_TOKEN: authToken } = process.env;
if (!url || !authToken || !/^(libsql|https):\/\//.test(url)) throw new Error('Configure o banco remoto Turso.');
const client = createClient({ url, authToken });
try {
  const existing = await client.execute("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'");
  const names = existing.rows.map(row => row.name);
  if (names.some(name => name !== '__drizzle_migrations')) throw new Error('Banco não vazio. Nenhum dado foi alterado.');
  if (names.includes('__drizzle_migrations')) {
    const count = await client.execute('SELECT count(*) AS n FROM __drizzle_migrations');
    if (Number(count.rows[0].n) !== 0) throw new Error('Migrações existentes. Nenhum dado foi alterado.');
  }
  await client.execute('CREATE TABLE IF NOT EXISTS __drizzle_migrations (id SERIAL PRIMARY KEY, hash text NOT NULL, created_at numeric)');
  const migrations = readMigrationFiles({ migrationsFolder: './drizzle' });
  const statements = [];
  for (const migration of migrations) {
    // PRAGMA optimize é apenas manutenção local e não é aceito pelo Turso remoto.
    for (const sql of migration.sql) {
      if (sql.trim() && !/^PRAGMA\s+optimize\s*;?$/i.test(sql.trim())) statements.push(sql);
    }
    statements.push({ sql: 'INSERT INTO __drizzle_migrations (hash, created_at) VALUES (?, ?)', args: [migration.hash, migration.folderMillis] });
  }
  await client.migrate(statements);
  const count = await client.execute('SELECT count(*) AS n FROM users');
  if (Number(count.rows[0].n) !== 0) throw new Error('O banco novo deveria estar vazio.');
  await client.batch([
    'CREATE TABLE cloud_migration_ready (id INTEGER PRIMARY KEY CHECK (id=1))',
    'INSERT INTO cloud_migration_ready(id) VALUES (1)',
  ], 'write');
  console.log('Banco inicializado. Nenhum dado de usuário foi importado.');
} finally { client.close(); }
