import { createClient } from '@libsql/client';
import { drizzle } from 'drizzle-orm/libsql';
import { migrate } from 'drizzle-orm/libsql/migrator';

// Provisionamento explícito: nunca modifica um banco já utilizado.
const { TURSO_DATABASE_URL: url, TURSO_AUTH_TOKEN: authToken } = process.env;
if (!url || !authToken || !/^(libsql|https):\/\//.test(url)) throw new Error('Configure o banco remoto Turso.');
const client = createClient({ url, authToken });
try {
  const existing = await client.execute("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'");
  if (existing.rows.length) throw new Error('Banco não vazio. Nenhum dado foi alterado.');
  await migrate(drizzle(client), { migrationsFolder: './drizzle' });
  const count = await client.execute('SELECT count(*) AS n FROM users');
  if (Number(count.rows[0].n) !== 0) throw new Error('O banco novo deveria estar vazio.');
  await client.batch([
    'CREATE TABLE cloud_migration_ready (id INTEGER PRIMARY KEY CHECK (id=1))',
    'INSERT INTO cloud_migration_ready(id) VALUES (1)',
  ], 'write');
  console.log('Banco inicializado. Nenhum dado de usuário foi importado.');
} finally { client.close(); }
