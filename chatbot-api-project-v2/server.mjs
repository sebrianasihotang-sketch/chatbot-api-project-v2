import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PORT = Number(process.env.PORT) || 3000;
const AI_RATE_LIMIT = 20;
const AI_RATE_WINDOW_MS = 60_000;
const aiRequestTimes = [];

const COURSE_MODULES = {
  P09: {
    title: 'Pengenalan API dengan Postman',
    summary: 'Memahami alur request–response, endpoint, metode HTTP, header, body, dan status response. Di Postman, pilih metode dan URL, atur Params atau header/body bila perlu, tekan Send, lalu periksa status, waktu, dan JSON. Simpan request yang sudah benar ke collection.'
  },
  P10: {
    title: 'Autentikasi token dan hak akses API',
    summary: 'Autentikasi membuktikan siapa pengguna; otorisasi menentukan tindakan yang boleh dilakukan. Kirim token pada header `Authorization: Bearer <token>`. `401` berarti identitas/token belum sah, sedangkan `403` berarti identitas dikenal tetapi tidak memiliki izin. Terapkan hak minimum untuk setiap role.'
  },
  P11: {
    title: 'Paginasi, filter, dan versi API',
    summary: '`limit` membatasi jumlah item dan `offset` menentukan posisi awal, misalnya `?limit=10&offset=0`. Filter menyaring hasil dan sorting mengatur urutannya. Cursor cocok untuk daftar yang sering berubah. Versi seperti `/api/v1/books` membantu perubahan API tetap kompatibel dengan client lama.'
  },
  P12: {
    title: 'OpenAPI dan integrasi',
    summary: 'OpenAPI adalah kontrak API yang mendokumentasikan `paths`, metode, `parameters`, `requestBody`, `responses`, autentikasi, dan `components/schemas`. CRUD umumnya memakai POST untuk membuat, GET untuk membaca, PUT/PATCH untuk mengubah, dan DELETE untuk menghapus. Cocokkan kontrak dengan response nyata saat mengintegrasikan frontend.'
  },
  P13: {
    title: 'API Testing',
    summary: 'Susun kasus uji dari kontrak untuk alur sukses dan gagal. Di Postman, kelompokkan request dalam collection dan tambahkan assertion untuk status, tipe konten, field wajib, serta bentuk data. Periksa request dan response saat tes gagal; setelah perbaikan, jalankan tes terkait lagi sebagai uji regresi.'
  },
  P14: {
    title: 'Uji negatif',
    summary: 'Uji input tidak valid dan nilai batas, misalnya jika rentang yang sah 1–10, periksa 1, 10, 0, dan 11. Pastikan error memiliki status dan JSON konsisten tanpa membocorkan detail internal. Catat langkah reproduksi, hasil harapan dan aktual, serta bukti yang aman; lakukan hanya pada lingkungan yang diizinkan dan jalankan regresi setelah perbaikan.'
  }
};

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

// Database pengguna & hak akses token (Role-Based Access Control)
const USERS = {
  admin: {
    username: 'admin',
    email: 'admin@sapateman.id',
    password: '123',
    name: 'Sebriana (Admin)',
    role: 'admin',
    token: 'tok_secret_admin_99x',
    avatar: '👩‍💻'
  },
  mahasiswa: {
    username: 'mahasiswa',
    email: 'sebriana@polinela.ac.id',
    password: '123',
    name: 'Sebriana (Mahasiswa)',
    role: 'mahasiswa',
    token: 'tok_mhs_polinela_01',
    avatar: '🎓'
  },
  tamu: {
    username: 'tamu',
    email: 'tamu@sapateman.id',
    password: '123',
    name: 'Pengunjung Tamu',
    role: 'guest',
    token: 'tok_guest_expired_00',
    avatar: '👤'
  }
};

function sendJSON(res, statusCode, payload) {
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization'
  });
  res.end(JSON.stringify(payload, null, 2));
}

function generateAdminCommandReply(user) {
  if (user.role !== 'admin') {
    return {
      allowed: false,
      reply: `Akses ditolak (403 Forbidden). Akun "${user.email}" memiliki role "${user.role}", sedangkan perintah "/server-stats" membutuhkan hak akses "admin".`
    };
  }
  return {
    allowed: true,
    reply: `**[STATUS SERVER RUANGAPI]**\n• Status Node: Online (Port ${PORT})\n• Uptime: ${Math.floor(process.uptime())} detik\n• Role Terverifikasi: ADMIN\n• Semua endpoint API berjalan normal.`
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
      return 'Perintah yang tersedia:\n• `/help` — tampilkan bantuan.\n• `/materi` — daftar modul P09–P14.\n• `/materi P09` sampai `/materi P14` — ringkasan modul.\n• `/http 401` — arti status HTTP (ganti 401 dengan kode lain).\n• `/contoh GET` — contoh penggunaan metode HTTP.\n• `/server-stats` — status server (khusus admin).\n\nKamu juga bisa bertanya biasa, misalnya “apa beda 401 dan 403?” atau “jelaskan limit dan offset”.';
    }

    if (name === 'materi') {
      const requestedModule = argument.toUpperCase().replace(/\s/g, '');
      if (requestedModule && COURSE_MODULES[requestedModule]) {
        const module = COURSE_MODULES[requestedModule];
        return `**${requestedModule} — ${module.title}**\n${module.summary}`;
      }
      if (requestedModule) {
        return 'Modul tidak ditemukan. Gunakan `/materi` untuk melihat daftar modul P09–P14.';
      }
      return Object.entries(COURSE_MODULES)
        .map(([id, module]) => `• **${id}:** ${module.title}`)
        .join('\n') + '\n\nKetik `/materi P09` untuk membaca ringkasan modul.';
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

  const moduleMatch = normalized.match(/(?:^|\s)p\s?0?(9|1[0-4])(?:\s|$)/);
  if (moduleMatch) {
    const moduleId = `P${moduleMatch[1]}`;
    const module = COURSE_MODULES[moduleId];
    return `**${moduleId} — ${module.title}**\n${module.summary}`;
  }

  if (/\b401\b/.test(normalized) && /\b403\b/.test(normalized)) {
    return '**401 Unauthorized** berarti identitas/token belum sah atau tidak ada. **403 Forbidden** berarti identitas sudah dikenali, tetapi tidak memiliki izin untuk tindakan tersebut.';
  }

  if (/\b(401|403|200|201|204|400|404|409|422|429|500|502|503)\b/.test(normalized)) {
    const status = normalized.match(/\b(401|403|200|201|204|400|404|409|422|429|500|502|503)\b/)[1];
    return getHttpStatusReply(status);
  }

  if (/\b(authentication|authorization|autentikasi|otorisasi|bearer|token|role|hak akses)\b/.test(normalized)) {
    return COURSE_MODULES.P10.summary;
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
    return 'Halo! Saya bisa membantu menjelaskan REST API, Postman, metode HTTP, JSON, autentikasi, database/SQL, pengujian, dan materi P09–P14. Apa yang ingin kamu pelajari?';
  }
  if (/\b(rest|crud|metode http|http method|\bget\b|\bpost\b|\bput\b|\bpatch\b|\bdelete\b)\b/.test(normalized)) {
    return 'REST API menyediakan resource melalui endpoint HTTP. Contoh resource buku: `GET /books` membaca daftar, `GET /books/1` membaca satu buku, `POST /books` membuat, `PATCH /books/1` mengubah sebagian, dan `DELETE /books/1` menghapus. Response umum: 200 untuk berhasil, 201 untuk dibuat, 400 untuk input salah, 401/403 untuk masalah akses, dan 404 jika resource tidak ditemukan.';
  }
  if (/\b(paginasi|pagination|limit|offset|cursor|filter|sorting|sort|versi api|versioning)\b/.test(normalized)) {
    return COURSE_MODULES.P11.summary;
  }
  if (/\b(openapi|swagger|kontrak api|crud|integrasi|schema|paths)\b/.test(normalized)) {
    return COURSE_MODULES.P12.summary;
  }
  if (/\b(testing|pengujian|assertion|collection|regresi|regression|kasus uji)\b/.test(normalized)) {
    return COURSE_MODULES.P13.summary;
  }
  if (/\b(uji negatif|negative test|boundary|batas input|validasi|laporan cacat|bug report)\b/.test(normalized)) {
    return COURSE_MODULES.P14.summary;
  }
  if (/\b(postman|request|response|endpoint|metode http|rest api|api itu|apa itu api)\b/.test(normalized)) {
    return COURSE_MODULES.P09.summary;
  }
  if (/\b(perintah|command|bantuan|help|modul|materi)\b/.test(normalized)) {
    return 'Ketik `/help` untuk daftar perintah atau `/materi` untuk melihat enam modul P09–P14.';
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
  const model = process.env.OPENAI_MODEL || 'gemini-4-hydrogen';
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
            content: `Kamu adalah asisten belajar API RuangAPI. Peran yang diminta: ${String(persona).slice(0, 120)}. Prioritaskan materi praktikum P09–P14: P09 pengenalan API dan Postman; P10 autentikasi Bearer token, role, 401/403; P11 paginasi, filter, sorting, dan versi API; P12 kontrak OpenAPI, CRUD, dan integrasi; P13 collection, assertion, pengujian, dan regresi; P14 uji negatif, batas input, validasi, serta laporan cacat. Jawab akurat, jelas, dan dalam bahasa pengguna (utamakan bahasa Indonesia). Untuk pertanyaan teknis, berikan contoh praktis bila membantu. Sarankan pengujian hanya pada lingkungan yang diizinkan. Jika tidak yakin, jelaskan keterbatasanmu dan jangan mengarang fakta.`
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

export const server = http.createServer((req, res) => {
  if (req.method === 'OPTIONS') {
    res.writeHead(204, {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type, Authorization'
    });
    return res.end();
  }

  if (req.method === 'GET' && req.url === '/api/health') {
    return sendJSON(res, 200, {
      status: 200,
      aiConfigured: Boolean(getAIAPIKey()),
      localKnowledge: true,
      model: process.env.OPENAI_MODEL || 'gemini-4-hydrogen'
    });
  }

  // 1. ENDPOINT LOGIN: POST /api/login
  if (req.method === 'POST' && req.url === '/api/login') {
    let body = '';
    req.on('data', chunk => { body += chunk.toString(); });
    req.on('end', () => {
      try {
        const { identifier, username, email, password } = JSON.parse(body || '{}');
        const rawInput = (identifier || username || email || '').toLowerCase().trim();

        const foundUser = Object.values(USERS).find(
          u => u.username === rawInput || u.email.toLowerCase() === rawInput
        );

        if (!foundUser || foundUser.password !== password) {
          return sendJSON(res, 401, {
            status: 401,
            error: 'Unauthorized',
            message: 'Email/Username atau password salah!'
          });
        }

        return sendJSON(res, 200, {
          status: 200,
          message: 'Login berhasil',
          data: {
            username: foundUser.username,
            email: foundUser.email,
            name: foundUser.name,
            role: foundUser.role,
            token: foundUser.token,
            avatar: foundUser.avatar
          }
        });
      } catch (err) {
        return sendJSON(res, 400, { status: 400, error: 'Bad Request', message: 'Format JSON tidak valid' });
      }
    });
    return;
  }

  // 2. ENDPOINT CHAT: POST /api/chat
  if (req.method === 'POST' && req.url === '/api/chat') {
    const authHeader = req.headers['authorization'] || '';
    let body = '';
    let bodyTooLarge = false;

    req.on('data', chunk => {
      if (bodyTooLarge) return;
      body += chunk.toString();
      if (Buffer.byteLength(body, 'utf8') > 32000) {
        body = '';
        bodyTooLarge = true;
      }
    });
    req.on('end', async () => {
      if (bodyTooLarge) {
        return sendJSON(res, 413, { status: 413, error: 'Payload Too Large', message: 'Ukuran permintaan chat terlalu besar.' });
      }

      if (!authHeader.startsWith('Bearer ')) {
        return sendJSON(res, 401, {
          status: 401,
          error: 'Unauthorized',
          message: 'Header Authorization: Bearer <token> tidak ditemukan.'
        });
      }

      const token = authHeader.replace('Bearer ', '').trim();
      const activeUser = Object.values(USERS).find(u => u.token === token);

      if (!activeUser || activeUser.role === 'guest') {
        return sendJSON(res, 401, {
          status: 401,
          error: 'Unauthorized',
          message: 'Token tidak valid atau sudah kedaluwarsa (401 Unauthorized).'
        });
      }

      try {
        const parsed = JSON.parse(body || '{}');
        const message = typeof parsed.message === 'string' ? parsed.message.trim() : '';
        const persona = typeof parsed.persona === 'string' ? parsed.persona : 'RuangAPI Assistant';
        const messages = Array.isArray(parsed.messages) ? parsed.messages : [];

        if (!message) {
          return sendJSON(res, 400, { status: 400, error: 'Bad Request', message: 'Pesan tidak boleh kosong.' });
        }
        if (message.length > 4000) {
          return sendJSON(res, 413, { status: 413, error: 'Payload Too Large', message: 'Pesan maksimal 4000 karakter.' });
        }

        const isServerStatsCommand = message.toLowerCase() === '/server-stats';
        if (isServerStatsCommand) {
          const result = generateAdminCommandReply(activeUser);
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
            user: activeUser.email,
            role: activeUser.role,
            timestamp: new Date().toISOString(),
            reply: result.reply
          });
        }

        const localReply = getLocalReply(message);
        if (localReply !== null) {
          return sendJSON(res, 200, {
            status: 200,
            statusText: 'OK',
            user: activeUser.email,
            role: activeUser.role,
            timestamp: new Date().toISOString(),
            reply: localReply,
            source: 'local'
          });
        }

        const reply = await generateAIReply(message, messages, persona);
        return sendJSON(res, 200, {
          status: 200,
          statusText: 'OK',
          user: activeUser.email,
          role: activeUser.role,
          timestamp: new Date().toISOString(),
          reply,
          model: process.env.OPENAI_MODEL || 'gemini-4-hydrogen'
        });
      } catch (err) {
        if (err instanceof SyntaxError) {
          return sendJSON(res, 400, { status: 400, error: 'Bad Request', message: 'Format JSON tidak valid.' });
        }
        if (err instanceof AIServiceError) {
          return sendJSON(res, err.status, { status: err.status, error: err.code, message: err.message });
        }
        console.error('Gagal memproses permintaan chat:', err);
        return sendJSON(res, 500, { status: 500, error: 'Internal Server Error', message: 'Terjadi kesalahan pada server chat.' });
      }
    });
    return;
  }

  // 3. STATIC FILE SERVER
  let requestedPath;
  try {
    requestedPath = decodeURIComponent(new URL(req.url, 'http://localhost').pathname).replace(/^\/+/, '');
  } catch {
    return sendJSON(res, 400, { status: 400, error: 'Bad Request', message: 'Alamat file tidak valid.' });
  }
  const filePath = path.resolve(__dirname, requestedPath || 'index.html');
  const relativePath = path.relative(__dirname, filePath);
  if (
    relativePath.startsWith('..')
    || path.isAbsolute(relativePath)
    || relativePath.split(path.sep).some(segment => segment.startsWith('.'))
  ) {
    return sendJSON(res, 404, { status: 404, error: 'Not Found', message: 'File tidak ditemukan.' });
  }
  const extname = String(path.extname(filePath)).toLowerCase();
  const mimeTypes = {
    '.html': 'text/html',
    '.js': 'text/javascript',
    '.css': 'text/css',
    '.json': 'application/json',
    '.png': 'image/png',
    '.jpg': 'image/jpg'
  };

  const contentType = mimeTypes[extname] || 'application/octet-stream';

  fs.readFile(filePath, (error, content) => {
    if (error) {
      sendJSON(res, 404, { status: 404, error: 'Not Found', message: 'File atau endpoint tidak ditemukan' });
    } else {
      res.writeHead(200, { 'Content-Type': contentType });
      res.end(content, 'utf-8');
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
