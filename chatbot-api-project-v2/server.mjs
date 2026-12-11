import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { createHmac, randomBytes, scrypt as scryptCallback, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PORT = Number(process.env.PORT) || 3000;
const scrypt = promisify(scryptCallback);
const AI_RATE_LIMIT = 20;
const AI_RATE_WINDOW_MS = 60_000;
const aiRequestTimes = [];
const VALID_MODULE_IDS = ['M1', 'M2', 'M3', 'M4', 'M5', 'M6', 'M7'];
const LEGACY_MODULE_MAP = {
  P09: 'M1',
  P10: 'M2',
  P11: 'M3',
  P12: 'M4',
  P13: 'M5',
  P14: 'M6',
  P15: 'M7'
};
const DEFAULT_AI_MODEL = 'gemini-2.5-flash';
const LOCAL_DEV_SESSION_SECRET = 'ruangapi-local-dev-session-secret';

const PUBLIC_FILES = {
  '': { file: 'index.html', type: 'text/html; charset=utf-8' },
  'index.html': { file: 'index.html', type: 'text/html; charset=utf-8' },
  'app.js': { file: 'app.js', type: 'text/javascript; charset=utf-8' },
  'style.css': { file: 'style.css', type: 'text/css; charset=utf-8' },
  'images/modul-p09.jpg': { file: 'images/modul-p09.jpg', type: 'image/jpeg' },
  'images/modul-p10.jpg': { file: 'images/modul-p10.jpg', type: 'image/jpeg' },
  'images/modul-p11.jpg': { file: 'images/modul-p11.jpg', type: 'image/jpeg' },
  'images/modul-p12.jpg': { file: 'images/modul-p12.jpg', type: 'image/jpeg' },
  'images/modul-p13.jpg': { file: 'images/modul-p13.jpg', type: 'image/jpeg' },
  'images/modul-p14.jpg': { file: 'images/modul-p14.jpg', type: 'image/jpeg' },
  'images/modul-7.jpg': { file: 'images/modul-7.jpg', type: 'image/jpeg' }
};

const COURSE_MODULES = {
  M1: {
    label: 'Materi 1',
    title: 'Postman & pengenalan API',
    summary: 'Memahami alur request–response, endpoint, metode HTTP, header, body, dan status response. Di Postman, pilih metode dan URL, atur Params atau header/body bila perlu, tekan Send, lalu periksa status, waktu, dan JSON. Simpan request yang sudah benar ke collection.'
  },
  M2: {
    label: 'Materi 2',
    title: 'Autentikasi token dan hak akses API',
    summary: 'Autentikasi membuktikan siapa pengguna; otorisasi menentukan tindakan yang boleh dilakukan. Kirim token pada header `Authorization: Bearer <token>`. `401` berarti identitas/token belum sah, sedangkan `403` berarti identitas dikenal tetapi tidak memiliki izin. Terapkan hak minimum untuk setiap role.'
  },
  M3: {
    label: 'Materi 3',
    title: 'Paginasi, filter, dan versi API',
    summary: '`limit` membatasi jumlah item dan `offset` menentukan posisi awal, misalnya `?limit=10&offset=0`. Filter menyaring hasil dan sorting mengatur urutannya. Cursor cocok untuk daftar yang sering berubah. Versi seperti `/api/v1/books` membantu perubahan API tetap kompatibel dengan client lama.'
  },
  M4: {
    label: 'Materi 4',
    title: 'OpenAPI dan integrasi data',
    summary: 'OpenAPI adalah kontrak API yang mendokumentasikan `paths`, metode, `parameters`, `requestBody`, `responses`, autentikasi, dan `components/schemas`. CRUD umumnya memakai POST untuk membuat, GET untuk membaca, PUT/PATCH untuk mengubah, dan DELETE untuk menghapus. Cocokkan kontrak dengan response nyata saat mengintegrasikan frontend.'
  },
  M5: {
    label: 'Materi 5',
    title: 'Testing & inspeksi API',
    summary: 'Susun kasus uji dari kontrak untuk alur sukses dan gagal. Di Postman, kelompokkan request dalam collection dan tambahkan assertion untuk status, tipe konten, field wajib, serta bentuk data. Periksa request dan response saat tes gagal; setelah perbaikan, jalankan tes terkait lagi sebagai uji regresi.'
  },
  M6: {
    label: 'Materi 6',
    title: 'Uji negatif & keamanan dasar',
    summary: 'Uji input tidak valid dan nilai batas, misalnya jika rentang yang sah 1–10, periksa 1, 10, 0, dan 11. Pastikan error memiliki status dan JSON konsisten tanpa membocorkan detail internal. Catat langkah reproduksi, hasil harapan dan aktual, serta bukti yang aman; lakukan hanya pada lingkungan yang diizinkan dan jalankan regresi setelah perbaikan.'
  },
  M7: {
    label: 'Materi 7',
    title: 'Milestone proyek API terpadu',
    summary: 'Menyatukan seluruh materi menjadi proyek terintegrasi (gladi bersih): samakan `openapi.json` dengan implementasi (L1), jalankan alur CRUD + login + galat di client (L2), rapikan test suite Postman minimal 75% operasi kontrak beserta kasus negatif 401/403/404/400-422 (L3), lakukan peer review berbasis README & OpenAPI (L4), dan capai minimal 70% kebutuhan milestone (L5). Jangan pernah menulis token/key mentah di ekspor koleksi—gunakan variabel environment.'
  }
};

function normalizeModuleId(raw) {
  const cleaned = String(raw || '').trim().toUpperCase().replace(/\s+/g, '');
  if (!cleaned) return '';
  if (VALID_MODULE_IDS.includes(cleaned)) return cleaned;
  if (Object.hasOwn(LEGACY_MODULE_MAP, cleaned)) return LEGACY_MODULE_MAP[cleaned];
  const numMatch = cleaned.match(/^(?:MATERI)?([1-7])$/);
  if (numMatch) return `M${numMatch[1]}`;
  return '';
}

function loadEnvironmentFile() {
  let contents;
  try {
    contents = fs.readFileSync(path.join(__dirname, '.env'), 'utf8');
  } catch (error) {
    if (error.code === 'ENOENT') return;
    throw error;
  }

  for (const line of contents.split(/\r?\n/)) {
    const match = line.match(/^\s*([A-Z_][A-Z0-9_]*)\s*=\s*(.*?)\s*$/i);
    if (
      !match
      || match[2].startsWith('#')
      || match[1].toUpperCase() === 'OPENAI_API_KEY'
      || process.env[match[1]] !== undefined
    ) continue;

    const value = match[2].replace(/^(['"])(.*)\1$/, '$2');
    process.env[match[1]] = value;
  }
}

loadEnvironmentFile();

const ADMIN_USER = {
  username: 'admin',
  email: 'admin@ruangapi.id',
  password: process.env.ADMIN_PASSWORD || (process.env.VERCEL ? '' : '123'),
  name: 'Admin RuangAPI',
  role: 'admin',
  avatar: 'A'
};

class RequestError extends Error {
  constructor(status, code, message) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

function isPlaceholderAPIKey(value) {
  const normalized = String(value || '').replace(/[^a-z0-9]/gi, '').toLowerCase();
  return !normalized || normalized.startsWith('your') || [
    'isiapikeyandadisini',
    'apikey',
    'geminiapikey',
    'openaikey',
    'openaapikey',
    'placeholder',
    'changeme'
  ].includes(normalized);
}

function isPlaceholderSecret(value) {
  const raw = String(value || '').trim();
  const normalized = raw.toLowerCase();
  return (
    !raw
    || /^sb_secret_x+$/i.test(raw)
    || normalized.includes('ganti_dengan_secret')
    || normalized.includes('placeholder')
    || normalized.includes('changeme')
  );
}

function getAIAPIKey() {
  const environmentKey = (process.env.OPENAI_API_KEY || '').trim();
  if (!isPlaceholderAPIKey(environmentKey)) {
    return environmentKey;
  }

  let contents;
  try {
    contents = fs.readFileSync(path.join(__dirname, '.env'), 'utf8');
  } catch (error) {
    if (error.code === 'ENOENT') return '';
    throw error;
  }

  const match = contents.match(/^\s*OPENAI_API_KEY\s*=\s*(.*?)\s*$/im);
  if (!match) return '';
  const fileKey = match[1].replace(/^(['"])(.*)\1$/, '$2').trim();
  if (isPlaceholderAPIKey(fileKey)) return '';
  return fileKey;
}

function getSupabaseConfig() {
  const baseURL = (process.env.SUPABASE_URL || '').trim().replace(/\/+$/, '');
  const secretKey = (process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
  if (!baseURL || /your-project/i.test(baseURL) || isPlaceholderSecret(secretKey)) return null;
  return { baseURL, secretKey };
}

function getSessionSecret() {
  const explicitSecret = (process.env.SESSION_SECRET || '').trim();
  if (!isPlaceholderSecret(explicitSecret)) return explicitSecret;

  const supabaseConfig = getSupabaseConfig();
  if (supabaseConfig) return supabaseConfig.secretKey;

  if (!process.env.VERCEL) return LOCAL_DEV_SESSION_SECRET;
  return '';
}

async function databaseRequest(pathAndQuery, options = {}) {
  const config = getSupabaseConfig();
  if (!config) throw new Error('SUPABASE_NOT_CONFIGURED');

  let response;
  try {
    response = await fetch(`${config.baseURL}/rest/v1/${pathAndQuery}`, {
      ...options,
      headers: {
        apikey: config.secretKey,
        ...(config.secretKey.startsWith('sb_secret_') ? {} : { Authorization: `Bearer ${config.secretKey}` }),
        'Content-Type': 'application/json',
        ...(options.headers || {})
      },
      signal: AbortSignal.timeout(10000)
    });
  } catch {
    throw new Error('SUPABASE_UNAVAILABLE');
  }
  if (!response.ok) {
    let dbCode = '';
    let dbMessage = '';
    try {
      const text = await response.text();
      if (text) {
        const parsed = JSON.parse(text);
        dbCode = typeof parsed.code === 'string' ? parsed.code : '';
        dbMessage = typeof parsed.message === 'string' ? parsed.message : '';
      }
    } catch {
      // Abaikan body non-JSON dari upstream
    }
    console.error(`Supabase request failed (${response.status}):`, dbCode, dbMessage);
    const error = new Error('SUPABASE_REQUEST_FAILED');
    error.status = response.status;
    error.dbCode = dbCode;
    throw error;
  }
  if (response.status === 204) return [];
  const text = await response.text();
  return text ? JSON.parse(text) : [];
}

async function findRegisteredUser(username) {
  const query = new URLSearchParams({
    select: 'id,username,display_name,role,password_salt,password_hash',
    username: `eq.${username}`,
    limit: '1'
  });
  const users = await databaseRequest(`ruangapi_users?${query}`);
  return users[0] || null;
}

async function hashPassword(password, salt) {
  return (await scrypt(password, salt, 64)).toString('hex');
}

async function readRequestBody(req, maxBytes = 16000) {
  let body = '';
  for await (const chunk of req) {
    body += chunk.toString();
    if (Buffer.byteLength(body, 'utf8') > maxBytes) {
      throw new RequestError(413, 'Payload Too Large', 'Ukuran data permintaan terlalu besar.');
    }
  }
  return body;
}

function parseJsonObject(rawBody) {
  let parsed;
  try {
    parsed = JSON.parse(rawBody || '{}');
  } catch {
    throw new RequestError(400, 'Bad Request', 'Format JSON tidak valid.');
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new RequestError(400, 'VALIDATION_ERROR', 'Body JSON harus berupa objek.');
  }
  return parsed;
}

function issueSession(user) {
  const secret = getSessionSecret();
  if (!secret) throw new Error('SESSION_NOT_CONFIGURED');
  const payload = Buffer.from(JSON.stringify({
    sub: user.username,
    role: user.role,
    name: user.name,
    email: user.email || '',
    avatar: user.avatar || (user.role === 'guest' ? 'T' : user.role === 'admin' ? 'A' : 'M'),
    exp: Math.floor(Date.now() / 1000) + 86400
  })).toString('base64url');
  const signature = createHmac('sha256', secret).update(payload).digest('base64url');
  return `${payload}.${signature}`;
}

function readSession(token) {
  const secret = getSessionSecret();
  if (!secret || typeof token !== 'string') return null;
  const [payload, signature, extra] = token.split('.');
  if (!payload || !signature || extra) return null;

  const expected = createHmac('sha256', secret).update(payload).digest();
  const actual = Buffer.from(signature, 'base64url');
  if (actual.length !== expected.length || !timingSafeEqual(actual, expected)) return null;
  try {
    const session = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    return session.sub && session.role && session.exp > Math.floor(Date.now() / 1000) ? session : null;
  } catch {
    return null;
  }
}

function requireAuth(req, res) {
  const authHeader = req.headers['authorization'] || '';
  if (!authHeader.startsWith('Bearer ')) {
    sendJSON(res, 401, {
      status: 401,
      error: 'Unauthorized',
      message: 'Header Authorization: Bearer <token> tidak ditemukan.'
    });
    return null;
  }

  const token = authHeader.slice('Bearer '.length).trim();
  const activeUser = readSession(token);
  if (!activeUser) {
    sendJSON(res, 401, {
      status: 401,
      error: 'Unauthorized',
      message: 'Sesi tidak valid atau sudah kedaluwarsa. Silakan login kembali.'
    });
    return null;
  }
  return activeUser;
}

function sendJSON(res, statusCode, payload) {
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization'
  });
  res.end(JSON.stringify(payload, null, 2));
}

async function generateAdminCommandReply(user) {
  if (user.role !== 'admin') {
    const identity = user.email || user.sub;
    return {
      allowed: false,
      reply: `Akses ditolak (403 Forbidden). Akun "${identity}" memiliki role "${user.role}", sedangkan perintah "/server-stats" membutuhkan hak akses "admin".`
    };
  }

  const supabaseConfig = getSupabaseConfig();
  let supabaseLine = '• Supabase: Belum dikonfigurasi (mode lokal)';
  if (supabaseConfig) {
    try {
      const users = await databaseRequest('ruangapi_users?select=id');
      supabaseLine = `• Supabase: Terhubung (${Array.isArray(users) ? users.length : 0} akun terdaftar)`;
    } catch {
      supabaseLine = '• Supabase: Terkonfigurasi (tabel/koneksi belum siap)';
    }
  }

  return {
    allowed: true,
    reply: `**[STATUS SERVER RUANGAPI]**\n• Status Node: Online (Port ${PORT})\n• Uptime: ${Math.floor(process.uptime())} detik\n• Role Terverifikasi: ADMIN\n• AI Provider: ${getAIAPIKey() ? 'Aktif' : 'Opsional (materi lokal aktif)'}\n${supabaseLine}\n• Semua endpoint API berjalan normal.`
  };
}

function normalizeText(value) {
  return value
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9/]+/g, ' ')
    .trim();
}

function getLocalReply(message) {
  const normalized = normalizeText(message);
  const command = normalized.match(/^\/([a-z-]+)(?:\s+(.+))?$/);

  if (command) {
    const [, name, argument = ''] = command;
    if (name === 'help' || name === 'bantuan') {
      return 'Perintah yang tersedia:\n• `/help` — tampilkan bantuan.\n• `/materi` — daftar Materi 1–7.\n• `/materi 1` sampai `/materi 7` — ringkasan materi.\n• `/http 401` — arti status HTTP (ganti 401 dengan kode lain).\n• `/contoh GET` — contoh penggunaan metode HTTP.\n• `/server-stats` — status server (khusus admin).\n\nKamu juga bisa bertanya biasa, misalnya “apa beda 401 dan 403?” atau “jelaskan milestone proyek”.';
    }

    if (name === 'materi') {
      const requestedId = normalizeModuleId(argument);
      if (requestedId && COURSE_MODULES[requestedId]) {
        const module = COURSE_MODULES[requestedId];
        return `**${module.label} — ${module.title}**\n${module.summary}`;
      }
      if (argument.trim()) {
        return 'Materi tidak ditemukan. Gunakan `/materi` untuk melihat daftar Materi 1–7.';
      }
      return Object.values(COURSE_MODULES)
        .map(module => `• **${module.label}:** ${module.title}`)
        .join('\n') + '\n\nKetik `/materi 1` sampai `/materi 7` untuk membaca ringkasan materi.';
    }

    if (name === 'http') {
      const status = argument.match(/\b(200|201|204|400|401|403|404|409|422|429|500|502|503)\b/);
      if (!status) return 'Masukkan kode status, misalnya `/http 401`.';
      return getHttpStatusReply(status[1]);
    }

    if (name === 'contoh') {
      const method = argument.toUpperCase();
      const examples = {
        GET: 'GET /api/v1/books?limit=10&offset=0\nAccept: application/json\n\nGunakan GET untuk membaca data.',
        POST: 'POST /api/v1/books\nContent-Type: application/json\n\n{"title":"Belajar API"}\n\nPOST mengirim data baru; response yang berhasil umumnya `201 Created`.',
        PUT: 'PUT /api/v1/books/1\nContent-Type: application/json\n\n{"title":"Judul baru","author":"Penulis"}\n\nPUT mengganti representasi resource secara keseluruhan.',
        PATCH: 'PATCH /api/v1/books/1\nContent-Type: application/json\n\n{"title":"Judul diperbarui"}\n\nPATCH memperbarui sebagian field.',
        DELETE: 'DELETE /api/v1/books/1\n\nDELETE meminta penghapusan resource; response berhasil dapat berupa `204 No Content`.'
      };
      return examples[method] || 'Metode yang didukung: GET, POST, PUT, PATCH, dan DELETE. Contoh: `/contoh GET`.';
    }

    return `Perintah \`/${name}\` belum tersedia. Ketik \`/help\` untuk melihat perintah yang didukung.`;
  }

  const materiNumberMatch = normalized.match(/(?:^|\s)(?:materi|modul)\s*([1-7])(?:\s|$)/);
  if (materiNumberMatch) {
    const module = COURSE_MODULES[`M${materiNumberMatch[1]}`];
    return `**${module.label} — ${module.title}**\n${module.summary}`;
  }

  const legacyMatch = normalized.match(/(?:^|\s)p\s?0?(9|1[0-5])(?:\s|$)/);
  if (legacyMatch) {
    const mappedId = normalizeModuleId(`P${legacyMatch[1]}`);
    const module = COURSE_MODULES[mappedId];
    return `**${module.label} — ${module.title}**\n${module.summary}`;
  }

  if (/\b401\b/.test(normalized) && /\b403\b/.test(normalized)) {
    return '**401 Unauthorized** berarti identitas/token belum sah atau tidak ada. **403 Forbidden** berarti identitas sudah dikenali, tetapi tidak memiliki izin untuk tindakan tersebut.';
  }

  if (/\b(401|403|200|201|204|400|404|409|422|429|500|502|503)\b/.test(normalized)) {
    const status = normalized.match(/\b(401|403|200|201|204|400|404|409|422|429|500|502|503)\b/)[1];
    return getHttpStatusReply(status);
  }

  if (/\b(milestone|gladi bersih|peer review|collection runner|proyek terpadu|l1|l2|l3|l4|l5)\b/.test(normalized)) {
    return COURSE_MODULES.M7.summary;
  }
  if (/\b(authentication|authorization|autentikasi|otorisasi|bearer|token|role|hak akses)\b/.test(normalized)) {
    return COURSE_MODULES.M2.summary;
  }
  if (/\b(database|basis data|sql|query|select|insert|update|delete|primary key|foreign key|relasi|join)\b/.test(normalized)) {
    return 'Database menyimpan data secara terstruktur. SQL dipakai untuk mengelolanya: `SELECT` membaca, `INSERT` menambah, `UPDATE` mengubah, dan `DELETE` menghapus baris. Contoh membaca data: `SELECT id, nama FROM mahasiswa WHERE aktif = true;`. Dalam API, backend menjalankan query lalu mengirim hasil yang diperlukan sebagai JSON. Validasi input dan gunakan parameter query (prepared statements) agar input pengguna tidak disisipkan langsung ke SQL.';
  }
  if (/\b(json|format data|content type|application json)\b/.test(normalized)) {
    return 'JSON adalah format teks untuk bertukar data, memakai pasangan key-value dan array. Contoh: `{"nama":"Ayu","aktif":true}`. Kirim header `Content-Type: application/json` saat request memiliki body JSON; server biasanya membalas JSON dengan header yang sama. JSON mendukung string, angka, boolean, null, object, dan array.';
  }
  if (/\b(header|headers|body|query parameter|query params|path parameter|parameter)\b/.test(normalized)) {
    return 'Bagian request punya fungsi berbeda: path menentukan resource (mis. `/users/42`), query parameter menyaring atau mengatur hasil (mis. `?limit=10`), header membawa metadata seperti `Authorization` dan `Content-Type`, sedangkan body membawa data yang dikirim, umumnya pada POST, PUT, atau PATCH.';
  }
  if (/\b(hello|hi|halo|hai|selamat pagi|selamat siang|selamat sore|selamat malam)\b/.test(normalized)) {
    return 'Halo! Saya bisa membantu menjelaskan REST API, Postman, metode HTTP, JSON, autentikasi, database/SQL, pengujian, milestone proyek terpadu, dan Materi 1–7. Apa yang ingin kamu pelajari?';
  }
  if (/\b(rest|crud|metode http|http method|\bget\b|\bpost\b|\bput\b|\bpatch\b|\bdelete\b)\b/.test(normalized)) {
    return 'REST API menyediakan resource melalui endpoint HTTP. Contoh resource buku: `GET /books` membaca daftar, `GET /books/1` membaca satu buku, `POST /books` membuat, `PATCH /books/1` mengubah sebagian, dan `DELETE /books/1` menghapus. Response umum: 200 untuk berhasil, 201 untuk dibuat, 400 untuk input salah, 401/403 untuk masalah akses, dan 404 jika resource tidak ditemukan.';
  }
  if (/\b(paginasi|pagination|limit|offset|cursor|filter|sorting|sort|versi api|versioning)\b/.test(normalized)) {
    return COURSE_MODULES.M3.summary;
  }
  if (/\b(openapi|swagger|kontrak api|crud|integrasi|schema|paths)\b/.test(normalized)) {
    return COURSE_MODULES.M4.summary;
  }
  if (/\b(testing|pengujian|assertion|collection|regresi|regression|kasus uji)\b/.test(normalized)) {
    return COURSE_MODULES.M5.summary;
  }
  if (/\b(uji negatif|negative test|boundary|batas input|validasi|laporan cacat|bug report)\b/.test(normalized)) {
    return COURSE_MODULES.M6.summary;
  }
  if (/\b(postman|request|response|endpoint|metode http|rest api|api itu|apa itu api)\b/.test(normalized)) {
    return COURSE_MODULES.M1.summary;
  }
  if (/\b(perintah|command|bantuan|help|modul|materi)\b/.test(normalized)) {
    return 'Ketik `/help` untuk daftar perintah atau `/materi` untuk melihat tujuh materi (Materi 1–7).';
  }

  return null;
}

function getHttpStatusReply(status) {
  const descriptions = {
    200: '200 OK — request berhasil dan response biasanya berisi data.',
    201: '201 Created — resource baru berhasil dibuat.',
    204: '204 No Content — request berhasil, tetapi tidak ada body response.',
    400: '400 Bad Request — input atau format request tidak valid.',
    401: '401 Unauthorized — identitas belum terbukti, misalnya token hilang, salah, atau kedaluwarsa.',
    403: '403 Forbidden — pengguna sudah dikenali, tetapi tidak memiliki izin untuk tindakan tersebut.',
    404: '404 Not Found — endpoint atau resource yang diminta tidak ditemukan.',
    409: '409 Conflict — request bertentangan dengan keadaan resource saat ini.',
    422: '422 Unprocessable Content — format request dapat dibaca, tetapi nilainya gagal validasi.',
    429: '429 Too Many Requests — terlalu banyak request dalam periode tertentu.',
    500: '500 Internal Server Error — terjadi kegagalan di server.',
    502: '502 Bad Gateway — server perantara menerima response yang tidak valid dari upstream.',
    503: '503 Service Unavailable — layanan sementara tidak siap menerima request.'
  };
  return descriptions[status];
}

class AIServiceError extends Error {
  constructor(status, code, message) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

function reserveAIRequest() {
  const now = Date.now();
  while (aiRequestTimes.length && aiRequestTimes[0] <= now - AI_RATE_WINDOW_MS) {
    aiRequestTimes.shift();
  }
  if (aiRequestTimes.length >= AI_RATE_LIMIT) {
    return Math.ceil((aiRequestTimes[0] + AI_RATE_WINDOW_MS - now) / 1000);
  }
  aiRequestTimes.push(now);
  return 0;
}

async function generateAIReply(message, messages, persona) {
  const apiKey = getAIAPIKey();
  if (!apiKey) {
    throw new AIServiceError(
      503,
      'AI_NOT_CONFIGURED',
      'Pertanyaan ini belum tercakup dalam materi lokal. AI umum belum aktif karena OPENAI_API_KEY belum diatur. Di Vercel, tambahkan key pada Project Settings → Environment Variables, lalu deploy ulang. Jangan masukkan key ke kode frontend atau membagikannya.'
    );
  }

  const retryAfter = reserveAIRequest();
  if (retryAfter > 0) {
    throw new AIServiceError(
      429,
      'AI_RATE_LIMITED',
      `Batas 20 permintaan AI per menit tercapai. Coba lagi dalam ${retryAfter} detik.`
    );
  }

  const baseURL = (process.env.OPENAI_BASE_URL || 'https://generativelanguage.googleapis.com/v1beta/openai/').replace(/\/+$/, '');
  const model = process.env.OPENAI_MODEL || DEFAULT_AI_MODEL;
  const conversation = messages
    .filter(item => item && (item.role === 'user' || item.role === 'assistant') && typeof item.content === 'string')
    .slice(-10)
    .map(item => ({ role: item.role, content: item.content.slice(0, 4000) }));
  conversation.push({ role: 'user', content: message });

  let response;
  try {
    response = await fetch(`${baseURL}/chat/completions`, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${apiKey}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        model,
        max_tokens: 800,
        messages: [
          {
            role: 'system',
            content: `Kamu adalah asisten belajar API RuangAPI. Peran yang diminta: ${String(persona).slice(0, 120)}. Prioritaskan materi praktikum Materi 1–7: Materi 1 pengenalan API dan Postman; Materi 2 autentikasi Bearer token, role, 401/403; Materi 3 paginasi, filter, sorting, dan versi API; Materi 4 kontrak OpenAPI, CRUD, dan integrasi; Materi 5 collection, assertion, pengujian, dan regresi; Materi 6 uji negatif, batas input, validasi, serta laporan cacat; Materi 7 milestone proyek API terpadu (menyamakan OpenAPI dengan implementasi, alur client lengkap, test suite minimal 75% operasi + kasus negatif, peer review, serta target minimal 70% tanpa menaruh token mentah di ekspor koleksi). Jawab akurat, jelas, dan dalam bahasa pengguna (utamakan bahasa Indonesia). Untuk pertanyaan teknis, berikan contoh praktis bila membantu. Sarankan pengujian hanya pada lingkungan yang diizinkan. Jika tidak yakin, jelaskan keterbatasanmu dan jangan mengarang fakta.`
          },
          ...conversation
        ]
      }),
      signal: AbortSignal.timeout(45000)
    });
  } catch (error) {
    if (error.name === 'TimeoutError' || error.name === 'AbortError') {
      throw new AIServiceError(504, 'AI_TIMEOUT', 'AI tidak merespons dalam 45 detik. Coba kirim pertanyaan lagi.');
    }
    throw new AIServiceError(502, 'AI_UNAVAILABLE', 'Tidak dapat menghubungi layanan AI. Periksa koneksi internet dan OPENAI_BASE_URL.');
  }

  if (!response.ok) {
    if (response.status === 401 || response.status === 403) {
      throw new AIServiceError(502, 'AI_AUTH_FAILED', 'Kunci API AI ditolak. Periksa OPENAI_API_KEY di file .env.');
    }
    if (response.status === 429) {
      throw new AIServiceError(429, 'AI_RATE_LIMITED', 'Batas penggunaan API AI tercapai. Periksa kuota atau pengaturan akun penyedia AI.');
    }
    throw new AIServiceError(502, 'AI_REQUEST_FAILED', `Layanan AI mengembalikan kesalahan (HTTP ${response.status}). Periksa model dan konfigurasi API.`);
  }

  let result;
  try {
    result = await response.json();
  } catch {
    throw new AIServiceError(502, 'AI_INVALID_RESPONSE', 'Layanan AI mengirim respons yang tidak dapat dibaca.');
  }

  const reply = result.choices?.[0]?.message?.content;
  if (typeof reply !== 'string' || !reply.trim()) {
    throw new AIServiceError(502, 'AI_EMPTY_RESPONSE', 'Layanan AI tidak mengembalikan jawaban. Coba kirim ulang pertanyaanmu.');
  }
  return reply.trim();
}

async function persistChatTurn(username, botId, userMessage, assistantReply) {
  if (!getSupabaseConfig()) return;
  try {
    await databaseRequest('ruangapi_chat_messages', {
      method: 'POST',
      body: JSON.stringify([
        { username, bot_id: botId, role: 'user', content: userMessage },
        { username, bot_id: botId, role: 'assistant', content: assistantReply }
      ])
    });
  } catch (err) {
    console.error('Gagal menyimpan riwayat chat ke Supabase:', err.message);
  }
}

function parseBotId(value) {
  const trimmed = String(value || '').trim();
  if (!trimmed) return null;
  if (!/^[a-z0-9_-]{1,40}$/i.test(trimmed)) {
    throw new RequestError(400, 'VALIDATION_ERROR', 'Parameter botId tidak valid.');
  }
  return trimmed;
}

function parsePaginationInt(raw, name, { defaultValue, min, max }) {
  if (raw === null || raw === '') return defaultValue;
  if (!/^-?\d+$/.test(raw)) {
    throw new RequestError(400, 'VALIDATION_ERROR', `Parameter ${name} harus berupa bilangan bulat.`);
  }
  const value = Number(raw);
  if (!Number.isSafeInteger(value) || value < min || (max !== undefined && value > max)) {
    const rangeText = max !== undefined ? `${min}–${max}` : `minimal ${min}`;
    throw new RequestError(400, 'VALIDATION_ERROR', `Parameter ${name} harus bernilai ${rangeText}.`);
  }
  return value;
}

function buildOpenAPISpec() {
  const errorSchema = {
    type: 'object',
    required: ['status', 'error', 'message'],
    properties: {
      status: { type: 'integer' },
      error: { type: 'string' },
      message: { type: 'string' }
    }
  };

  return {
    openapi: '3.0.3',
    info: {
      title: 'RuangAPI Learning & Chatbot API',
      version: '1.1.0',
      description: 'Kontrak API praktikum RuangAPI untuk autentikasi, chatbot materi P09–P14, riwayat chat, progres belajar, dan health check Supabase.'
    },
    servers: [{ url: '/' }],
    components: {
      securitySchemes: {
        BearerAuth: {
          type: 'http',
          scheme: 'bearer',
          bearerFormat: 'HMAC-SHA256 Token'
        }
      },
      schemas: {
        ErrorResponse: errorSchema
      }
    },
    paths: {
      '/api/health': {
        get: {
          summary: 'Memeriksa status server, AI, sesi, dan Supabase',
          parameters: [
            {
              name: 'checkDb',
              in: 'query',
              required: false,
              schema: { type: 'string', enum: ['1'] }
            }
          ],
          responses: {
            200: { description: 'Status layanan RuangAPI' }
          }
        }
      },
      '/api/register': {
        post: {
          summary: 'Mendaftarkan akun mahasiswa atau tamu ke Supabase',
          requestBody: {
            required: true,
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  required: ['name', 'username', 'role', 'password'],
                  properties: {
                    name: { type: 'string', minLength: 2, maxLength: 60 },
                    username: { type: 'string', minLength: 3, maxLength: 24 },
                    role: { type: 'string', enum: ['mahasiswa', 'guest', 'tamu'] },
                    password: { type: 'string', minLength: 8, maxLength: 128 }
                  }
                }
              }
            }
          },
          responses: {
            201: { description: 'Pendaftaran berhasil beserta Bearer token' },
            400: { description: 'Validasi gagal' },
            409: { description: 'Username sudah terdaftar' },
            413: { description: 'Payload terlalu besar' },
            503: { description: 'Supabase belum dikonfigurasi' }
          }
        }
      },
      '/api/login': {
        post: {
          summary: 'Login akun admin, mahasiswa, atau tamu',
          requestBody: {
            required: true,
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  required: ['identifier', 'password'],
                  properties: {
                    identifier: { type: 'string' },
                    password: { type: 'string' }
                  }
                }
              }
            }
          },
          responses: {
            200: { description: 'Login berhasil beserta Bearer token' },
            400: { description: 'Format JSON tidak valid' },
            401: { description: 'Kredensial salah' },
            413: { description: 'Payload terlalu besar' },
            503: { description: 'Supabase belum dikonfigurasi untuk akun non-admin' }
          }
        }
      },
      '/api/chat': {
        post: {
          summary: 'Mengirim pesan ke asisten belajar RuangAPI',
          security: [{ BearerAuth: [] }],
          requestBody: {
            required: true,
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  required: ['message'],
                  properties: {
                    message: { type: 'string', minLength: 1, maxLength: 4000 },
                    persona: { type: 'string' },
                    botId: { type: 'string' },
                    messages: { type: 'array', items: { type: 'object' } }
                  }
                }
              }
            }
          },
          responses: {
            200: { description: 'Balasan asisten berhasil dibuat' },
            400: { description: 'Pesan kosong atau JSON tidak valid' },
            401: { description: 'Bearer token hilang atau tidak sah' },
            403: { description: 'Role tidak memiliki izin (misal /server-stats)' },
            413: { description: 'Pesan melebihi 4000 karakter' },
            429: { description: 'Rate limit AI tercapai' },
            503: { description: 'AI eksternal belum dikonfigurasi' }
          }
        }
      },
      '/api/chats': {
        get: {
          summary: 'Mengambil riwayat percakapan pengguna yang login',
          security: [{ BearerAuth: [] }],
          parameters: [
            { name: 'botId', in: 'query', schema: { type: 'string' } },
            { name: 'limit', in: 'query', schema: { type: 'integer', minimum: 1, maximum: 50, default: 20 } },
            { name: 'offset', in: 'query', schema: { type: 'integer', minimum: 0, default: 0 } }
          ],
          responses: {
            200: { description: 'Daftar riwayat percakapan' },
            400: { description: 'Parameter paginasi atau botId tidak valid' },
            401: { description: 'Unauthorized' },
            503: { description: 'Penyimpanan chat belum siap' }
          }
        },
        delete: {
          summary: 'Menghapus riwayat percakapan pengguna yang login',
          security: [{ BearerAuth: [] }],
          parameters: [
            { name: 'botId', in: 'query', schema: { type: 'string' } }
          ],
          responses: {
            200: { description: 'Riwayat berhasil dibersihkan' },
            400: { description: 'Parameter botId tidak valid' },
            401: { description: 'Unauthorized' },
            503: { description: 'Penyimpanan chat belum siap' }
          }
        }
      },
      '/api/progress': {
        get: {
          summary: 'Mengambil daftar progres Materi 1–7 (M1–M7) milik pengguna',
          security: [{ BearerAuth: [] }],
          responses: {
            200: { description: 'Daftar status modul' },
            401: { description: 'Unauthorized' },
            503: { description: 'Penyimpanan progres belum siap' }
          }
        },
        put: {
          summary: 'Memperbarui status penyelesaian Materi 1–7 (M1–M7)',
          security: [{ BearerAuth: [] }],
          requestBody: {
            required: true,
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  required: ['moduleId', 'completed'],
                  properties: {
                    moduleId: { type: 'string', enum: VALID_MODULE_IDS },
                    completed: { type: 'boolean' }
                  }
                }
              }
            }
          },
          responses: {
            200: { description: 'Progres modul tersimpan' },
            400: { description: 'moduleId atau completed tidak valid' },
            401: { description: 'Unauthorized' },
            503: { description: 'Penyimpanan progres belum siap' }
          }
        }
      },
      '/api/openapi.json': {
        get: {
          summary: 'Mengambil dokumen spesifikasi OpenAPI 3.0.3 RuangAPI',
          responses: {
            200: { description: 'Dokumen OpenAPI JSON' }
          }
        }
      }
    }
  };
}

export const server = http.createServer(async (req, res) => {
  if (req.method === 'OPTIONS') {
    res.writeHead(204, {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type, Authorization'
    });
    return res.end();
  }

  let requestUrl;
  try {
    requestUrl = new URL(req.url || '/', 'http://localhost');
  } catch {
    return sendJSON(res, 400, { status: 400, error: 'Bad Request', message: 'URL permintaan tidak valid.' });
  }
  const pathname = requestUrl.pathname;

  if (req.method === 'GET' && pathname === '/api/health') {
    const supabaseConfigured = Boolean(getSupabaseConfig());
    const payload = {
      status: 200,
      aiConfigured: Boolean(getAIAPIKey()),
      localKnowledge: true,
      adminConfigured: Boolean(ADMIN_USER.password),
      sessionConfigured: Boolean(getSessionSecret()),
      supabaseConfigured,
      registrationConfigured: supabaseConfigured,
      model: process.env.OPENAI_MODEL || DEFAULT_AI_MODEL
    };

    if (requestUrl.searchParams.get('checkDb') === '1' && supabaseConfigured) {
      try {
        await databaseRequest('ruangapi_users?select=id&limit=1');
        payload.databaseReachable = true;
      } catch {
        payload.databaseReachable = false;
      }
    }
    return sendJSON(res, 200, payload);
  }

  if (req.method === 'GET' && (pathname === '/api/openapi' || pathname === '/api/openapi.json')) {
    return sendJSON(res, 200, buildOpenAPISpec());
  }

  // Register accounts in persistent Supabase storage; public registration cannot create admins.
  if (req.method === 'POST' && pathname === '/api/register') {
    try {
      const parsed = parseJsonObject(await readRequestBody(req));
      const name = typeof parsed.name === 'string' ? parsed.name.trim() : '';
      const username = typeof parsed.username === 'string' ? parsed.username.trim().toLowerCase() : '';
      const password = typeof parsed.password === 'string' ? parsed.password : '';
      const requestedRole = typeof parsed.role === 'string' ? parsed.role.toLowerCase() : '';
      const role = requestedRole === 'tamu' ? 'guest' : requestedRole;

      if (!/^[a-z0-9][a-z0-9._-]{2,23}$/.test(username)) {
        return sendJSON(res, 400, { status: 400, error: 'VALIDATION_ERROR', message: 'Username harus 3–24 karakter, diawali huruf/angka, dan hanya memakai huruf kecil, angka, titik, garis bawah, atau tanda hubung.' });
      }
      if (name.length < 2 || name.length > 60) {
        return sendJSON(res, 400, { status: 400, error: 'VALIDATION_ERROR', message: 'Nama harus berisi 2–60 karakter.' });
      }
      if (password.length < 8 || password.length > 128) {
        return sendJSON(res, 400, { status: 400, error: 'VALIDATION_ERROR', message: 'Password pendaftaran harus berisi 8–128 karakter.' });
      }
      if (!['mahasiswa', 'guest'].includes(role)) {
        return sendJSON(res, 400, { status: 400, error: 'INVALID_ROLE', message: 'Pilih role mahasiswa atau tamu. Role admin hanya tersedia untuk akun admin.' });
      }
      if (!getSupabaseConfig()) {
        return sendJSON(res, 503, { status: 503, error: 'REGISTRATION_NOT_CONFIGURED', message: 'Pendaftaran belum aktif. Admin perlu menghubungkan database Supabase ke environment server.' });
      }

      const salt = randomBytes(16).toString('hex');
      const passwordHash = await hashPassword(password, salt);
      const inserted = await databaseRequest('ruangapi_users', {
        method: 'POST',
        headers: { Prefer: 'return=representation' },
        body: JSON.stringify({ username, display_name: name, role, password_salt: salt, password_hash: passwordHash })
      });
      const user = { username: inserted[0].username, name: inserted[0].display_name, role: inserted[0].role };
      const token = issueSession(user);
      return sendJSON(res, 201, {
        status: 201,
        message: 'Pendaftaran berhasil.',
        data: { ...user, email: '', avatar: role === 'guest' ? 'T' : 'M', token }
      });
    } catch (err) {
      if (err instanceof RequestError) {
        return sendJSON(res, err.status, { status: err.status, error: err.code, message: err.message });
      }
      if (err.status === 409) {
        return sendJSON(res, 409, { status: 409, error: 'USERNAME_EXISTS', message: 'Username tersebut sudah digunakan.' });
      }
      if (err.message === 'SUPABASE_NOT_CONFIGURED') {
        return sendJSON(res, 503, { status: 503, error: 'REGISTRATION_NOT_CONFIGURED', message: 'Pendaftaran belum aktif. Hubungkan database Supabase pada environment server.' });
      }
      console.error('Pendaftaran akun gagal:', err.message);
      return sendJSON(res, 503, { status: 503, error: 'REGISTRATION_UNAVAILABLE', message: 'Penyimpanan akun belum tersedia. Periksa konfigurasi Supabase.' });
    }
  }

  // Login: admin demo is fixed; student and guest accounts are checked against Supabase.
  if (req.method === 'POST' && pathname === '/api/login') {
    try {
      const parsed = parseJsonObject(await readRequestBody(req));
      const identifier = String(parsed.identifier || parsed.username || parsed.email || '').trim().toLowerCase();
      const password = typeof parsed.password === 'string' ? parsed.password : '';
      let user;

      if ((identifier === ADMIN_USER.email || identifier === ADMIN_USER.username) && password === ADMIN_USER.password && ADMIN_USER.password) {
        user = ADMIN_USER;
      } else {
        if (!getSupabaseConfig()) {
          return sendJSON(res, 503, { status: 503, error: 'AUTH_NOT_CONFIGURED', message: 'Login akun terdaftar belum aktif. Admin perlu menghubungkan database Supabase ke environment server.' });
        }
        const stored = await findRegisteredUser(identifier);
        if (stored) {
          const attempt = Buffer.from(await hashPassword(password, stored.password_salt), 'hex');
          const expected = Buffer.from(stored.password_hash, 'hex');
          if (attempt.length === expected.length && timingSafeEqual(attempt, expected)) {
            user = {
              username: stored.username,
              name: stored.display_name,
              role: stored.role,
              email: ''
            };
          }
        }
      }

      if (!user) {
        return sendJSON(res, 401, { status: 401, error: 'Unauthorized', message: 'Username atau password salah.' });
      }
      const token = issueSession(user);
      return sendJSON(res, 200, {
        status: 200,
        message: 'Login berhasil.',
        data: { username: user.username, email: user.email || '', name: user.name, role: user.role, token, avatar: user.avatar || (user.role === 'guest' ? 'T' : user.role === 'admin' ? 'A' : 'M') }
      });
    } catch (err) {
      if (err instanceof RequestError) {
        return sendJSON(res, err.status, { status: err.status, error: err.code, message: err.message });
      }
      if (err.message === 'SUPABASE_NOT_CONFIGURED' || err.message === 'SESSION_NOT_CONFIGURED') {
        return sendJSON(res, 503, { status: 503, error: 'AUTH_NOT_CONFIGURED', message: 'Konfigurasi sesi belum lengkap. Atur SESSION_SECRET atau Supabase di environment server.' });
      }
      console.error('Login akun gagal:', err.message);
      return sendJSON(res, 503, { status: 503, error: 'AUTH_UNAVAILABLE', message: 'Layanan akun sementara tidak tersedia.' });
    }
  }

  // ENDPOINT CHAT: POST /api/chat
  if (req.method === 'POST' && pathname === '/api/chat') {
    const activeUser = requireAuth(req, res);
    if (!activeUser) return;

    try {
      const parsed = parseJsonObject(await readRequestBody(req, 32000));
      const message = typeof parsed.message === 'string' ? parsed.message.trim() : '';
      const persona = typeof parsed.persona === 'string' ? parsed.persona : 'RuangAPI Assistant';
      const botId = typeof parsed.botId === 'string' && /^[a-z0-9_-]{1,40}$/i.test(parsed.botId.trim())
        ? parsed.botId.trim()
        : 'bot-koding';
      const messages = Array.isArray(parsed.messages) ? parsed.messages : [];

      if (!message) {
        return sendJSON(res, 400, { status: 400, error: 'Bad Request', message: 'Pesan tidak boleh kosong.' });
      }
      if (message.length > 4000) {
        return sendJSON(res, 413, { status: 413, error: 'Payload Too Large', message: 'Pesan maksimal 4000 karakter.' });
      }

      const isServerStatsCommand = message.toLowerCase() === '/server-stats';
      if (isServerStatsCommand) {
        const result = await generateAdminCommandReply(activeUser);
        if (!result.allowed) {
          return sendJSON(res, 403, {
            status: 403,
            error: 'Forbidden',
            role: activeUser.role,
            message: result.reply
          });
        }

        return sendJSON(res, 200, {
          status: 200,
          statusText: 'OK',
          user: activeUser.email || activeUser.sub,
          role: activeUser.role,
          timestamp: new Date().toISOString(),
          reply: result.reply
        });
      }

      const localReply = getLocalReply(message);
      if (localReply !== null) {
        await persistChatTurn(activeUser.sub, botId, message, localReply);
        return sendJSON(res, 200, {
          status: 200,
          statusText: 'OK',
          user: activeUser.email || activeUser.sub,
          role: activeUser.role,
          timestamp: new Date().toISOString(),
          reply: localReply,
          source: 'local'
        });
      }

      const reply = await generateAIReply(message, messages, persona);
      await persistChatTurn(activeUser.sub, botId, message, reply);
      return sendJSON(res, 200, {
        status: 200,
        statusText: 'OK',
        user: activeUser.email || activeUser.sub,
        role: activeUser.role,
        timestamp: new Date().toISOString(),
        reply,
        model: process.env.OPENAI_MODEL || DEFAULT_AI_MODEL
      });
    } catch (err) {
      if (err instanceof RequestError || err instanceof AIServiceError) {
        return sendJSON(res, err.status, { status: err.status, error: err.code, message: err.message });
      }
      console.error('Gagal memproses permintaan chat:', err);
      return sendJSON(res, 500, { status: 500, error: 'Internal Server Error', message: 'Terjadi kesalahan pada server chat.' });
    }
  }

  // ENDPOINT RIWAYAT CHAT: GET & DELETE /api/chats
  if ((req.method === 'GET' || req.method === 'DELETE') && pathname === '/api/chats') {
    const activeUser = requireAuth(req, res);
    if (!activeUser) return;

    try {
      const botId = parseBotId(requestUrl.searchParams.get('botId'));

      if (req.method === 'GET') {
        const limit = parsePaginationInt(requestUrl.searchParams.get('limit'), 'limit', { defaultValue: 20, min: 1, max: 50 });
        const offset = parsePaginationInt(requestUrl.searchParams.get('offset'), 'offset', { defaultValue: 0, min: 0 });

        if (!getSupabaseConfig()) {
          return sendJSON(res, 200, {
            status: 200,
            persisted: false,
            data: [],
            pagination: { limit, offset, count: 0 }
          });
        }

        const query = new URLSearchParams({
          select: 'id,bot_id,role,content,created_at',
          username: `eq.${activeUser.sub}`,
          order: 'created_at.asc',
          limit: String(limit),
          offset: String(offset)
        });
        if (botId) query.set('bot_id', `eq.${botId}`);

        const rows = await databaseRequest(`ruangapi_chat_messages?${query}`);
        return sendJSON(res, 200, {
          status: 200,
          persisted: true,
          data: rows,
          pagination: { limit, offset, count: rows.length }
        });
      }

      // DELETE /api/chats
      if (!getSupabaseConfig()) {
        return sendJSON(res, 200, {
          status: 200,
          persisted: false,
          deleted: 0,
          message: 'Riwayat lokal dibersihkan.'
        });
      }

      const query = new URLSearchParams({ username: `eq.${activeUser.sub}` });
      if (botId) query.set('bot_id', `eq.${botId}`);

      const deletedRows = await databaseRequest(`ruangapi_chat_messages?${query}`, {
        method: 'DELETE',
        headers: { Prefer: 'return=representation' }
      });
      return sendJSON(res, 200, {
        status: 200,
        persisted: true,
        deleted: Array.isArray(deletedRows) ? deletedRows.length : 0,
        message: 'Riwayat percakapan berhasil dihapus.'
      });
    } catch (err) {
      if (err instanceof RequestError) {
        return sendJSON(res, err.status, { status: err.status, error: err.code, message: err.message });
      }
      console.error('Gagal memproses riwayat chat:', err.message);
      return sendJSON(res, 503, { status: 503, error: 'CHAT_STORAGE_UNAVAILABLE', message: 'Penyimpanan riwayat chat belum tersedia. Periksa skema Supabase.' });
    }
  }

  // ENDPOINT PROGRES BELAJAR: GET & PUT /api/progress
  if ((req.method === 'GET' || req.method === 'PUT') && pathname === '/api/progress') {
    const activeUser = requireAuth(req, res);
    if (!activeUser) return;

    try {
      if (req.method === 'GET') {
        if (!getSupabaseConfig()) {
          return sendJSON(res, 200, { status: 200, persisted: false, data: [] });
        }
        const query = new URLSearchParams({
          select: 'module_id,completed,updated_at',
          username: `eq.${activeUser.sub}`,
          order: 'module_id.asc'
        });
        const rows = await databaseRequest(`ruangapi_progress?${query}`);
        return sendJSON(res, 200, { status: 200, persisted: true, data: rows });
      }

      const parsed = parseJsonObject(await readRequestBody(req));
      const moduleId = normalizeModuleId(parsed.moduleId);
      if (!VALID_MODULE_IDS.includes(moduleId)) {
        return sendJSON(res, 400, { status: 400, error: 'VALIDATION_ERROR', message: 'moduleId harus salah satu dari M1 sampai M7 (Materi 1 sampai Materi 7).' });
      }
      if (typeof parsed.completed !== 'boolean') {
        return sendJSON(res, 400, { status: 400, error: 'VALIDATION_ERROR', message: 'Field completed harus bertipe boolean.' });
      }

      if (!getSupabaseConfig()) {
        return sendJSON(res, 200, {
          status: 200,
          persisted: false,
          data: { module_id: moduleId, completed: parsed.completed }
        });
      }

      const saved = await databaseRequest('ruangapi_progress?on_conflict=username,module_id', {
        method: 'POST',
        headers: { Prefer: 'resolution=merge-duplicates,return=representation' },
        body: JSON.stringify({
          username: activeUser.sub,
          module_id: moduleId,
          completed: parsed.completed,
          updated_at: new Date().toISOString()
        })
      });
      return sendJSON(res, 200, {
        status: 200,
        persisted: true,
        data: saved[0] || { module_id: moduleId, completed: parsed.completed }
      });
    } catch (err) {
      if (err instanceof RequestError) {
        return sendJSON(res, err.status, { status: err.status, error: err.code, message: err.message });
      }
      console.error('Gagal memproses progres belajar:', err.message);
      return sendJSON(res, 503, { status: 503, error: 'PROGRESS_STORAGE_UNAVAILABLE', message: 'Penyimpanan progres belajar belum tersedia. Periksa skema Supabase.' });
    }
  }

  // STATIC FILE SERVER (Whitelisted public assets only)
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    return sendJSON(res, 404, { status: 404, error: 'Not Found', message: 'Endpoint tidak ditemukan.' });
  }

  let requestedPath;
  try {
    requestedPath = decodeURIComponent(pathname).replace(/^\/+/, '');
  } catch {
    return sendJSON(res, 400, { status: 400, error: 'Bad Request', message: 'Alamat file tidak valid.' });
  }

  if (!Object.hasOwn(PUBLIC_FILES, requestedPath)) {
    return sendJSON(res, 404, { status: 404, error: 'Not Found', message: 'File atau endpoint tidak ditemukan.' });
  }

  const asset = PUBLIC_FILES[requestedPath];
  const filePath = path.join(__dirname, asset.file);
  fs.readFile(filePath, (error, content) => {
    if (error) {
      sendJSON(res, 404, { status: 404, error: 'Not Found', message: 'File atau endpoint tidak ditemukan.' });
    } else {
      res.writeHead(200, { 'Content-Type': asset.type });
      res.end(req.method === 'HEAD' ? undefined : content);
    }
  });
});

if (process.argv[1] && path.resolve(process.argv[1]) === __filename) {
  server.listen(PORT, '0.0.0.0', () => {
    console.log('====================================================');
    console.log(`Server RuangAPI berjalan di http://localhost:${PORT}`);
    console.log('====================================================');
  });
}
