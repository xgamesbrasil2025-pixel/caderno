import { mkdirSync } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { createClient } from "@libsql/client";
import { drizzle } from "drizzle-orm/libsql";
import { migrate } from "drizzle-orm/libsql/migrator";
import * as schema from "./schema";

const dataDirectory = path.resolve(/*turbopackIgnore: true*/ process.env.DATA_DIR || path.join(process.cwd(), "data"));
const databasePath = path.join(dataDirectory, "caderno-pmba.sqlite");

async function initializeDatabase() {
  const remoteUrl = process.env.TURSO_DATABASE_URL;
  if (remoteUrl) {
    const authToken = process.env.TURSO_AUTH_TOKEN;
    if (!authToken) throw new Error("TURSO_AUTH_TOKEN não configurado.");
    const client = createClient({ url: remoteUrl, authToken });
    const database = drizzle(client, { schema });
    // O banco remoto é inicializado ou importado antes da publicação. Não crie
    // um banco vazio ou execute migrações destrutivas durante uma requisição.
    const result = await client.execute("SELECT id FROM cloud_migration_ready WHERE id = 1");
    if (!result.rows.length) throw new Error("Banco remoto ainda não preparado.");
    await client.execute("SELECT id FROM users LIMIT 1");
    return database;
  }
  if (process.env.VERCEL === "1") {
    throw new Error("Banco persistente não configurado.");
  }
  mkdirSync(dataDirectory, { recursive: true });
  const client = createClient({ url: pathToFileURL(databasePath).href });
  const database = drizzle(client, { schema });

  await client.execute("PRAGMA busy_timeout = 5000");
  await client.execute("PRAGMA journal_mode = WAL");
  await client.execute("PRAGMA foreign_keys = ON");
  await migrate(database, { migrationsFolder: path.join(process.cwd(), "drizzle") });

  return database;
}

let databasePromise: ReturnType<typeof initializeDatabase> | undefined;

export function getDb() {
  databasePromise ??= initializeDatabase().catch((error) => {
    databasePromise = undefined;
    throw error;
  });
  return databasePromise;
}
