import fs from 'node:fs';
import path from 'node:path';
import { randomBytes } from 'node:crypto';
import { createInterface } from 'node:readline/promises';
import { stdin as input, stdout as output } from 'node:process';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const projectRoot = path.resolve(__dirname, '..');
const envPath = path.join(projectRoot, '.env');
const schemaPath = path.join(projectRoot, 'supabase', 'schema.sql');
const TABLES = ['ruangapi_users', 'ruangapi_chat_messages', 'ruangapi_progress'];

function printHelp() {
  console.log(`RuangAPI — Penghubung & Migrasi Otomatis Supabase

Penggunaan:
  npm run db:connect
  node scripts/supabase-connect.mjs [--url <SUPABASE_URL>] [--secret-key <KEY>] [--pat <TOKEN>]

Opsi:
  --url <url>          Project URL Supabase (contoh: https://abcdefghijkl.supabase.co)
  --secret-key <key>   Secret API key (sb_secret_...) atau service_role key
  --pat <token>        (Opsional) Personal Access Token (sbp_...) untuk migrasi SQL otomatis
  --help, -h           Tampilkan bantuan ini

Jika opsi tidak diisi lewat argumen, skrip akan menanyakannya secara interaktif
dan langsung menyimpan konfigurasi ke .env serta memverifikasi 3 tabel RuangAPI.`);
}

function parseArgs(argv) {
  const options = { url: '', secretKey: '', pat: '', help: false };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--help' || arg === '-h') {
      options.help = true;
    } else if (arg === '--url' && argv[i + 1]) {
      options.url = argv[++i].trim();
    } else if (arg.startsWith('--url=')) {
      options.url = arg.slice('--url='.length).trim();
    } else if (arg === '--secret-key' && argv[i + 1]) {
      options.secretKey = argv[++i].trim();
    } else if (arg.startsWith('--secret-key=')) {
      options.secretKey = arg.slice('--secret-key='.length).trim();
    } else if (arg === '--pat' && argv[i + 1]) {
      options.pat = argv[++i].trim();
    } else if (arg.startsWith('--pat=')) {
      options.pat = arg.slice('--pat='.length).trim();
    }
  }
  return options;
}

function isPlaceholder(value) {
  const normalized = String(value || '').trim().toLowerCase();
  if (!normalized) return true;
  return (
    normalized.includes('your-project')
    || /^sb_secret_x+$/i.test(normalized)
    || normalized.includes('isi_api_key')
    || normalized.includes('ganti_dengan_secret')
    || normalized === 'gemini_api_key'
  );
}

function parseEnvValues(contents) {
  const values = {};
  for (const line of contents.split(/\r?\n/)) {
    const match = line.match(/^\s*([A-Z_][A-Z0-9_]*)\s*=\s*(.*?)\s*$/i);
    if (!match || match[2].startsWith('#')) continue;
    values[match[1]] = match[2].replace(/^(['"])(.*)\1$/, '$2').trim();
  }
  return values;
}

function upsertEnvKeys(contents, updates) {
  const lines = contents ? contents.split(/\r?\n/) : [];
  const seen = new Set();

  const updatedLines = lines.map(line => {
    const match = line.match(/^\s*([A-Z_][A-Z0-9_]*)\s*=/i);
    if (!match) return line;
    const key = match[1];
    if (!Object.hasOwn(updates, key)) return line;
    seen.add(key);
    return `${key}=${updates[key]}`;
  });

  for (const [key, value] of Object.entries(updates)) {
    if (!seen.has(key)) {
      updatedLines.push(`${key}=${value}`);
    }
  }

  return `${updatedLines.join('\n').replace(/\n+$/, '')}\n`;
}

function extractProjectRef(rawUrl) {
  let parsed;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    return null;
  }
  if (parsed.protocol !== 'https:') return null;
  const match = parsed.hostname.match(/^([a-z0-9-]+)\.supabase\.co$/i);
  if (!match || match[1].toLowerCase() === 'your-project') return null;
  return {
    baseURL: `${parsed.protocol}//${parsed.host}`,
    projectRef: match[1]
  };
}

async function runSqlMigration(projectRef, pat) {
  const sql = fs.readFileSync(schemaPath, 'utf8');
  const response = await fetch(`https://api.supabase.com/v1/projects/${projectRef}/database/query`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${pat}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({ query: sql }),
    signal: AbortSignal.timeout(20000)
  });

  if (!response.ok) {
    let detail = `HTTP ${response.status}`;
    try {
      const body = await response.json();
      if (body?.message) detail = `${detail} (${body.message})`;
    } catch {
      // Abaikan body non-JSON
    }
    throw new Error(`Migrasi SQL otomatis gagal: ${detail}`);
  }
}

async function checkTable(baseURL, secretKey, table) {
  try {
    const response = await fetch(`${baseURL}/rest/v1/${table}?select=*&limit=0`, {
      headers: {
        apikey: secretKey,
        ...(secretKey.startsWith('sb_secret_') ? {} : { Authorization: `Bearer ${secretKey}` })
      },
      signal: AbortSignal.timeout(10000)
    });

    if (response.ok) {
      return { table, ok: true, detail: 'Siap digunakan' };
    }

    let detail = `HTTP ${response.status}`;
    try {
      const body = await response.json();
      if (body?.message) detail = `${detail} (${body.message})`;
    } catch {
      // Abaikan respons non-JSON
    }
    return { table, ok: false, detail };
  } catch (error) {
    return { table, ok: false, detail: error.message || 'Gagal menghubungi host Supabase' };
  }
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  if (args.help) {
    printHelp();
    return;
  }

  let envContents = '';
  try {
    envContents = fs.readFileSync(envPath, 'utf8');
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
  }

  const currentEnv = parseEnvValues(envContents);
  let supabaseUrl = args.url || (!isPlaceholder(currentEnv.SUPABASE_URL) ? currentEnv.SUPABASE_URL : '');
  let secretKey = args.secretKey || (!isPlaceholder(currentEnv.SUPABASE_SECRET_KEY) ? currentEnv.SUPABASE_SECRET_KEY : '');
  let pat = args.pat || '';

  const needsPrompt = !supabaseUrl || !secretKey || (!pat && input.isTTY);
  const rl = needsPrompt ? createInterface({ input, output }) : null;

  try {
    if (!supabaseUrl) {
      if (!rl) throw new Error('SUPABASE_URL belum diisi. Berikan via --url <SUPABASE_URL>.');
      supabaseUrl = (await rl.question('Masukkan SUPABASE_URL (contoh: https://xyz.supabase.co): ')).trim();
    }

    const parsedProject = extractProjectRef(supabaseUrl);
    if (!parsedProject) {
      throw new Error('Format SUPABASE_URL tidak valid. Gunakan format https://<project_ref>.supabase.co');
    }

    if (!secretKey) {
      if (!rl) throw new Error('SUPABASE_SECRET_KEY belum diisi. Berikan via --secret-key <KEY>.');
      secretKey = (await rl.question('Masukkan SUPABASE_SECRET_KEY (sb_secret_... atau service_role): ')).trim();
    }
    if (isPlaceholder(secretKey)) {
      throw new Error('SUPABASE_SECRET_KEY masih berupa placeholder atau kosong.');
    }

    if (!pat && rl) {
      pat = (await rl.question('(Opsional) Masukkan Supabase Personal Access Token (sbp_...) untuk migrasi tabel otomatis [Enter untuk lewati]: ')).trim();
    }

    const sessionSecret = !isPlaceholder(currentEnv.SESSION_SECRET)
      ? currentEnv.SESSION_SECRET
      : randomBytes(32).toString('hex');

    const updatedEnv = upsertEnvKeys(envContents, {
      SUPABASE_URL: parsedProject.baseURL,
      SUPABASE_SECRET_KEY: secretKey,
      SESSION_SECRET: sessionSecret
    });
    fs.writeFileSync(envPath, updatedEnv, 'utf8');
    console.log(`Konfigurasi tersimpan ke .env (project_ref: ${parsedProject.projectRef}).`);

    if (pat) {
      console.log('Menjalankan migrasi SQL supabase/schema.sql ke Supabase...');
      await runSqlMigration(parsedProject.projectRef, pat);
      console.log('Migrasi SQL berhasil dijalankan.');
    }

    console.log('Memeriksa 3 tabel RuangAPI via REST API Supabase...');
    let allOk = true;
    for (const table of TABLES) {
      const result = await checkTable(parsedProject.baseURL, secretKey, table);
      if (!result.ok) allOk = false;
      console.log(`  - ${result.table.padEnd(24)} : ${result.ok ? 'OK' : 'BELUM SIAP'} — ${result.detail}`);
    }

    if (allOk) {
      console.log('\nKoneksi Supabase RuangAPI siap! Jalankan `npm start` untuk memulai server.');
    } else {
      console.log('\nSebagian tabel belum siap. Jalankan isi supabase/schema.sql di SQL Editor Supabase (atau berikan --pat sbp_...), lalu jalankan ulang npm run db:check.');
      process.exitCode = 1;
    }
  } finally {
    rl?.close();
  }
}

main().catch(error => {
  console.error(`Gagal: ${error.message}`);
  process.exit(1);
});
