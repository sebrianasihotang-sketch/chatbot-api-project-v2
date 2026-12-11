import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const projectRoot = path.resolve(__dirname, '..');
const envPath = path.join(projectRoot, '.env');

function loadEnvFile(filePath) {
  let contents;
  try {
    contents = fs.readFileSync(filePath, 'utf8');
  } catch (error) {
    if (error.code === 'ENOENT') return false;
    throw error;
  }

  for (const line of contents.split(/\r?\n/)) {
    const match = line.match(/^\s*([A-Z_][A-Z0-9_]*)\s*=\s*(.*?)\s*$/i);
    if (!match || match[2].startsWith('#') || process.env[match[1]] !== undefined) continue;
    process.env[match[1]] = match[2].replace(/^(['"])(.*)\1$/, '$2');
  }
  return true;
}

function maskSecret(value) {
  if (!value) return '(kosong)';
  if (value.length <= 10) return `${value.slice(0, 2)}***`;
  return `${value.slice(0, 8)}...${value.slice(-4)}`;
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

const TABLES = ['ruangapi_users', 'ruangapi_chat_messages', 'ruangapi_progress'];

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
      return { table, ok: true, status: response.status, detail: 'Siap digunakan' };
    }

    let detail = `HTTP ${response.status}`;
    try {
      const body = await response.json();
      if (body?.message) detail = `${detail} (${body.message})`;
    } catch {
      // Abaikan jika respons bukan JSON
    }
    return { table, ok: false, status: response.status, detail };
  } catch (error) {
    return { table, ok: false, status: 0, detail: error.message || 'Gagal menghubungi host Supabase' };
  }
}

async function main() {
  const hasEnv = loadEnvFile(envPath);
  const supabaseUrl = (process.env.SUPABASE_URL || '').trim().replace(/\/+$/, '');
  const secretKey = (process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
  const adminPassword = process.env.ADMIN_PASSWORD || '';
  const sessionSecret = process.env.SESSION_SECRET || '';
  const aiKey = (process.env.OPENAI_API_KEY || '').trim();

  console.log('====================================================');
  console.log('RuangAPI — Pemeriksaan Konfigurasi & Supabase');
  console.log('====================================================');
  console.log(`.env ditemukan      : ${hasEnv ? 'Ya' : 'Tidak (memakai env sistem)'}`);
  console.log(`SUPABASE_URL        : ${!isPlaceholder(supabaseUrl) ? supabaseUrl : 'Belum diatur / masih placeholder'}`);
  console.log(`SUPABASE_SECRET_KEY : ${!isPlaceholder(secretKey) ? maskSecret(secretKey) : 'Belum diatur / masih placeholder'}`);
  console.log(`ADMIN_PASSWORD      : ${adminPassword ? 'Diatur' : 'Belum diatur (default lokal: 123)'}`);
  console.log(`SESSION_SECRET      : ${!isPlaceholder(sessionSecret) ? maskSecret(sessionSecret) : 'Memakai fallback key / SUPABASE_SECRET_KEY'}`);
  console.log(`OPENAI_API_KEY      : ${!isPlaceholder(aiKey) ? maskSecret(aiKey) : 'Opsional (belum diatur; materi lokal tetap aktif)'}`);
  console.log('');

  if (isPlaceholder(supabaseUrl) || isPlaceholder(secretKey)) {
    console.log('Status Supabase     : Belum terhubung ke project Supabase.');
    console.log('Langkah berikutnya  :');
    console.log('  1. Buka dashboard Supabase dan salin Project URL + Secret API key (sb_secret_...).');
    console.log('  2. Isi SUPABASE_URL dan SUPABASE_SECRET_KEY di file .env.');
    console.log('  3. Jalankan SQL dari supabase/schema.sql di SQL Editor Supabase (atau via MCP Supabase).');
    console.log('  4. Jalankan ulang: npm run db:check');
    return;
  }

  console.log('Menguji koneksi REST API Supabase dan keberadaan tabel...');
  let allOk = true;
  for (const table of TABLES) {
    const result = await checkTable(supabaseUrl, secretKey, table);
    if (!result.ok) allOk = false;
    console.log(`  - ${result.table.padEnd(24)} : ${result.ok ? 'OK' : 'BELUM SIAP'} — ${result.detail}`);
  }

  console.log('');
  if (allOk) {
    console.log('Semua tabel RuangAPI terhubung dan siap digunakan!');
  } else {
    console.log('Sebagian tabel belum tersedia atau key ditolak.');
    console.log('Jalankan isi file supabase/schema.sql di SQL Editor Supabase (atau lewat MCP Supabase), lalu jalankan ulang npm run db:check.');
  }
}

main();
