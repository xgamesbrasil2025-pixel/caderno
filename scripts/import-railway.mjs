// Run only with a consistent, private Railway backup; never commit backup files.
// Usage: node --env-file=.env.local scripts/import-railway.mjs /path/to/backup [--apply]
import { DatabaseSync } from 'node:sqlite';
import { createClient } from '@libsql/client';
import { put, get } from '@vercel/blob';
import { readFile, readdir, stat } from 'node:fs/promises';
import path from 'node:path';
import { createHash } from 'node:crypto';

const folder = path.resolve(process.argv[2] || '');
const apply = process.argv.includes('--apply');
if (!process.argv[2] || process.argv[2].startsWith('--')) {
  throw new Error('Informe a pasta do backup do Railway.');
}
const source = new DatabaseSync(path.join(folder, 'caderno-pmba.sqlite'), { readOnly: true });
const validId = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const allowedTypes = new Set(['image/jpeg','image/png','image/webp','image/gif','image/avif']);
const tables = [
  'users', 'contestant_profiles', 'user_sessions', 'auth_tokens', 'auth_rate_limits',
  'topic_state', 'summaries', 'activities', 'study_logs', 'error_notes', 'question_notes',
  'error_review_cycles', 'error_review_marks', 'flashcards', 'study_schedule_settings',
  'study_schedule_blocks', 'writing_themes', 'writing_skeletons', 'writing_introductions',
  'writing_essays', 'writing_essay_versions', 'writing_manuscripts', 'writing_corrections',
  'writing_errors', 'writing_repertoires', 'writing_conversations', 'writing_progress',
  'writing_simulations', '__drizzle_migrations',
];
const clearTables = new Set(['user_sessions','auth_tokens','auth_rate_limits']);
const q = (name) => '"' + name.replaceAll('"', '""') + '"';
const sourceTables = new Map(source.prepare(
  "SELECT name, sql FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'"
).all().map((row) => [row.name, row.sql]));
if (source.prepare('PRAGMA quick_check').all().some((r) => Object.values(r)[0] !== 'ok')) {
  throw new Error('Falha na integridade do SQLite. Gere um backup consistente e tente novamente.');
}
for (const name of sourceTables.keys()) { if (!tables.includes(name)) throw new Error('Tabela desconhecida no backup: '+name); }
for (const table of tables) {
  if (!sourceTables.has(table)) throw new Error('Tabela ausente no backup: ' + table);
}
const admins = String(process.env.ADMIN_EMAILS || '').split(',').map(s => s.trim().toLowerCase()).filter(Boolean);
if (!admins.length) throw new Error('Configure ADMIN_EMAILS na sessão de importação.');
for (const email of admins) {
  const admin = source.prepare("SELECT id FROM users WHERE lower(email)=? AND role='admin' AND status='ACTIVE'").get(email);
  if (!admin) throw new Error('O administrador informado não existe como conta ativa no backup. Confirme a conta antes de publicar.');
}

const counts = Object.fromEntries(tables.map(table => [table,
  clearTables.has(table) ? 0 : source.prepare('SELECT count(*) AS n FROM '+q(table)).get().n]));
const images = new Map();
for (const category of ['summary-images', 'writing-manuscripts']) {
  const imagePath = path.join(folder, category);
  let files = [];
  try { files = await readdir(imagePath); } catch (error) { if (error.code !== 'ENOENT') throw error; }
  for (const file of files.filter(name => name.endsWith('.json'))) {
    const id = file.slice(0,-5);
    if (!validId.test(id)) throw new Error('Nome de imagem inválido no backup.');
    const metadata = JSON.parse(await readFile(path.join(imagePath,file),'utf8'));
    if (!metadata.userId || !allowedTypes.has(metadata.contentType)) throw new Error('Metadados de imagem inválidos.');
    const binary = path.join(imagePath,id+'.bin');
    const size = (await stat(binary)).size;
    if (!size) throw new Error('Arquivo de imagem vazio.');
    images.set(category+'/'+id,{metadata,binary,size});
  }
  for (const bin of files.filter(name => name.endsWith('.bin'))) {
    if (!images.has(category+'/'+bin.slice(0,-4))) throw new Error('Imagem sem metadados no backup.');
  }
}
for (const table of ['summaries','topic_state','question_notes','error_notes']) {
  for (const row of source.prepare('SELECT * FROM '+q(table)).iterate()) {
    for (const content of Object.values(row).filter(v=>typeof v==='string')) {
      for (const match of content.matchAll(/(?:data-summary-image=["']|\/api\/summary-images\?id=)([0-9a-f-]{36})/gi)) {
        const item = images.get('summary-images/'+match[1]);
        if (!item || item.metadata.userId !== row.user_id) throw new Error('Imagem referenciada ausente ou com proprietário inconsistente em '+table+'.');
      }
    }
  }
}
for (const row of source.prepare('SELECT user_id, file_id FROM writing_manuscripts').iterate()) {
  const item=images.get('writing-manuscripts/'+row.file_id);
  if (!item || item.metadata.userId!==row.user_id) throw new Error('Página manuscrita ausente ou com proprietário inconsistente.');
}
console.log(JSON.stringify({tables:counts,images:images.size,imageBytes:[...images.values()].reduce((s,i)=>s+i.size,0)},null,2));
if (!apply) {
  console.log('Validação local concluída. Nenhum dado foi enviado.');
  source.close();
  process.exit(0);
}

const { TURSO_DATABASE_URL: url, TURSO_AUTH_TOKEN: authToken, BLOB_READ_WRITE_TOKEN } = process.env;
if (!url || !authToken || !BLOB_READ_WRITE_TOKEN) throw new Error('Configure as credenciais do banco e do Blob privado.');
if (!/^(libsql|https):\/\//.test(url)) throw new Error('Destino remoto inválido.');
const remote = createClient({url,authToken});
const existing = await remote.execute("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'");
if (existing.rows.length) throw new Error('Destino não vazio. A importação não sobrescreve dados.');
console.log('Importando tabelas em destino vazio...');
for (const table of tables) {
  await remote.execute(sourceTables.get(table));
  if (clearTables.has(table)) continue;
  const cols = source.prepare('PRAGMA table_info('+q(table)+')').all().map(r=>r.name);
  const sql = 'INSERT INTO '+q(table)+' ('+cols.map(q).join(',')+') VALUES ('+cols.map(()=>'?').join(',')+')';
  let batch = [], batchBytes = 0;
  for (const row of source.prepare('SELECT * FROM '+q(table)).iterate()) {
    const args = cols.map(c=>row[c]);
    const bytes = args.reduce((sum,v)=>sum+(typeof v==='string'?Buffer.byteLength(v):v instanceof Uint8Array?v.byteLength:32),0);
    if (batch.length && (batch.length>=30 || batchBytes+bytes>512*1024)) {
      await remote.batch(batch,'write'); batch=[];batchBytes=0;
    }
    batch.push({sql,args});batchBytes+=bytes;
  }
  if (batch.length) await remote.batch(batch,'write');
}
for (const index of source.prepare("SELECT tbl_name, sql FROM sqlite_master WHERE type='index' AND sql IS NOT NULL").all()) {
  if (tables.includes(index.tbl_name)) await remote.execute(index.sql);
}
for (const [table,count] of Object.entries(counts)) {
  const result = await remote.execute('SELECT COUNT(*) AS n FROM '+q(table));
  if (Number(result.rows[0].n) !== count) throw new Error('Contagem divergente em '+table);
}
for (const [key, item] of images) {
  const contents = await readFile(item.binary);
  const binName = key+'.bin';
  const metaName = key+'.json';
  await put(binName,contents,{access:'private',contentType:item.metadata.contentType,addRandomSuffix:false});
  await put(metaName,JSON.stringify(item.metadata),{access:'private',contentType:'application/json',addRandomSuffix:false});
  const check = await get(binName,{access:'private'});
  if (!check || check.statusCode!==200) throw new Error('Falha na verificação de imagem.');
  const bytes = Buffer.from(await new Response(check.stream).arrayBuffer());
  if (createHash('sha256').update(bytes).digest('hex')!==createHash('sha256').update(contents).digest('hex')) {
    throw new Error('Imagem divergente após importação.');
  }
}
// Só libere o acesso da aplicação depois de verificar todas as tabelas e imagens.
await remote.batch([
  "CREATE TABLE cloud_migration_ready (id INTEGER PRIMARY KEY CHECK(id=1), verified_at TEXT NOT NULL)",
  {sql:"INSERT INTO cloud_migration_ready (id,verified_at) VALUES (1,?)",args:[new Date().toISOString()]},
],'write');
remote.close();
source.close();
console.log('Importação concluída; sessões antigas foram invalidadas por segurança.');
