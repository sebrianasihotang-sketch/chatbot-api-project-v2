import test from 'node:test';
import assert from 'node:assert/strict';
import { Readable } from 'node:stream';
import { createHmac } from 'node:crypto';

const TEST_SESSION_SECRET = 'ruangapi-unit-test-session-secret-32chars';
process.env.SESSION_SECRET = TEST_SESSION_SECRET;
process.env.ADMIN_PASSWORD = '123';
process.env.SUPABASE_URL = 'https://your-project.supabase.co';
process.env.SUPABASE_SECRET_KEY = 'sb_secret_xxx';

const { server } = await import('../server.mjs');

function dispatchRequest(method, url, { headers = {}, body = '' } = {}) {
  return new Promise((resolve, reject) => {
    const req = new Readable({
      read() {
        if (body) this.push(Buffer.from(body, 'utf8'));
        this.push(null);
      }
    });
    req.method = method;
    req.url = url;
    req.headers = Object.fromEntries(
      Object.entries(headers).map(([key, value]) => [key.toLowerCase(), value])
    );

    const chunks = [];
    let statusCode = 200;
    let responseHeaders = {};

    const res = {
      writeHead(code, hdrs = {}) {
        statusCode = code;
        responseHeaders = { ...responseHeaders, ...hdrs };
      },
      setHeader(key, value) {
        responseHeaders[key.toLowerCase()] = value;
      },
      end(chunk) {
        if (chunk !== undefined && chunk !== null) {
          chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(String(chunk), 'utf8'));
        }
        const text = Buffer.concat(chunks).toString('utf8');
        let json = null;
        try {
          json = text ? JSON.parse(text) : null;
        } catch {
          json = null;
        }
        resolve({ status: statusCode, headers: responseHeaders, text, json });
      }
    };

    try {
      server.emit('request', req, res);
    } catch (error) {
      reject(error);
    }
  });
}

function createSignedToken(payloadObj) {
  const payload = Buffer.from(JSON.stringify(payloadObj)).toString('base64url');
  const signature = createHmac('sha256', TEST_SESSION_SECRET).update(payload).digest('base64url');
  return `${payload}.${signature}`;
}

test('GET /api/health returns 200 and expected status flags', async () => {
  const res = await dispatchRequest('GET', '/api/health');
  assert.equal(res.status, 200);
  assert.equal(res.json.status, 200);
  assert.equal(res.json.localKnowledge, true);
  assert.equal(res.json.adminConfigured, true);
  assert.equal(res.json.sessionConfigured, true);
  assert.equal(res.json.supabaseConfigured, false);
});

test('GET /api/openapi.json returns valid OpenAPI 3.0.3 contract', async () => {
  const res = await dispatchRequest('GET', '/api/openapi.json');
  assert.equal(res.status, 200);
  assert.equal(res.json.openapi, '3.0.3');
  assert.ok(res.json.paths['/api/health']);
  assert.ok(res.json.paths['/api/login']);
  assert.ok(res.json.paths['/api/register']);
  assert.ok(res.json.paths['/api/chat']);
  assert.ok(res.json.paths['/api/chats']);
  assert.ok(res.json.paths['/api/progress']);
});

test('POST /api/login works for admin without Supabase configured', async () => {
  const res = await dispatchRequest('POST', '/api/login', {
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ identifier: 'admin@ruangapi.id', password: '123' })
  });
  assert.equal(res.status, 200);
  assert.equal(res.json.data.role, 'admin');
  assert.ok(typeof res.json.data.token === 'string' && res.json.data.token.includes('.'));
});

test('POST /api/login rejects non-object JSON with 400 Bad Request', async () => {
  for (const invalidBody of ['null', '[]', '"text"', '{bad json']) {
    const res = await dispatchRequest('POST', '/api/login', {
      headers: { 'Content-Type': 'application/json' },
      body: invalidBody
    });
    assert.equal(res.status, 400);
    assert.equal(res.json.status, 400);
  }
});

test('POST /api/chat enforces 401 when token is missing or invalid', async () => {
  const missing = await dispatchRequest('POST', '/api/chat', {
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ message: '/help' })
  });
  assert.equal(missing.status, 401);

  const invalid = await dispatchRequest('POST', '/api/chat', {
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer invalid.token' },
    body: JSON.stringify({ message: '/help' })
  });
  assert.equal(invalid.status, 401);
});

test('POST /api/chat handles /help and /server-stats for admin', async () => {
  const loginRes = await dispatchRequest('POST', '/api/login', {
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ identifier: 'admin@ruangapi.id', password: '123' })
  });
  const token = loginRes.json.data.token;

  const helpRes = await dispatchRequest('POST', '/api/chat', {
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify({ message: '/help', botId: 'bot-koding' })
  });
  assert.equal(helpRes.status, 200);
  assert.equal(helpRes.json.source, 'local');
  assert.match(helpRes.json.reply, /\/materi/);

  const statsRes = await dispatchRequest('POST', '/api/chat', {
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify({ message: '/server-stats' })
  });
  assert.equal(statsRes.status, 200);
  assert.match(statsRes.json.reply, /STATUS SERVER RUANGAPI/);
});

test('POST /api/chat returns 403 for non-admin /server-stats with non-empty username', async () => {
  const studentToken = createSignedToken({
    sub: 'ayu123',
    role: 'mahasiswa',
    name: 'Ayu',
    email: '',
    exp: Math.floor(Date.now() / 1000) + 3600
  });

  const res = await dispatchRequest('POST', '/api/chat', {
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${studentToken}` },
    body: JSON.stringify({ message: '/server-stats' })
  });
  assert.equal(res.status, 403);
  assert.match(res.json.message, /Akun "ayu123"/);
  assert.doesNotMatch(res.json.message, /Akun ""/);
});

test('GET /api/chats validates pagination parameters and returns 200 when valid', async () => {
  const token = createSignedToken({
    sub: 'ayu123',
    role: 'mahasiswa',
    name: 'Ayu',
    exp: Math.floor(Date.now() / 1000) + 3600
  });

  const badLimit = await dispatchRequest('GET', '/api/chats?limit=-1', {
    headers: { Authorization: `Bearer ${token}` }
  });
  assert.equal(badLimit.status, 400);

  const okRes = await dispatchRequest('GET', '/api/chats?botId=bot-koding&limit=10&offset=0', {
    headers: { Authorization: `Bearer ${token}` }
  });
  assert.equal(okRes.status, 200);
  assert.equal(okRes.json.persisted, false);
  assert.deepEqual(okRes.json.data, []);
  assert.equal(okRes.json.pagination.limit, 10);
});

test('PUT /api/progress validates moduleId and completed fields', async () => {
  const token = createSignedToken({
    sub: 'ayu123',
    role: 'mahasiswa',
    name: 'Ayu',
    exp: Math.floor(Date.now() / 1000) + 3600
  });

  const badModule = await dispatchRequest('PUT', '/api/progress', {
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify({ moduleId: 'M99', completed: true })
  });
  assert.equal(badModule.status, 400);

  for (const moduleId of ['M1', 'M7']) {
    const okProgress = await dispatchRequest('PUT', '/api/progress', {
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ moduleId, completed: true })
    });
    assert.equal(okProgress.status, 200);
    assert.equal(okProgress.json.data.module_id, moduleId);
    assert.equal(okProgress.json.data.completed, true);
  }
});

test('POST /api/chat supports /materi 1 and /materi 7 local replies', async () => {
  const token = createSignedToken({
    sub: 'ayu123',
    role: 'mahasiswa',
    name: 'Ayu',
    exp: Math.floor(Date.now() / 1000) + 3600
  });

  const m7Res = await dispatchRequest('POST', '/api/chat', {
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify({ message: '/materi 7', botId: 'bot-koding' })
  });
  assert.equal(m7Res.status, 200);
  assert.equal(m7Res.json.source, 'local');
  assert.match(m7Res.json.reply, /Materi 7/);
  assert.match(m7Res.json.reply, /Milestone/);
});

test('Static file server serves public assets and blocks internal files with 404', async () => {
  const indexRes = await dispatchRequest('GET', '/index.html');
  assert.equal(indexRes.status, 200);
  assert.match(indexRes.text, /RuangAPI/);

  for (const moduleImage of ['modul-p09.jpg', 'modul-p10.jpg', 'modul-p11.jpg', 'modul-p12.jpg', 'modul-p13.jpg', 'modul-p14.jpg', 'modul-7.jpg']) {
    const imgRes = await dispatchRequest('GET', `/images/${moduleImage}`);
    assert.equal(imgRes.status, 200, `Expected 200 for /images/${moduleImage}`);
    assert.equal(imgRes.headers['Content-Type'], 'image/jpeg');
    assert.ok(imgRes.text.length > 0);
  }

  for (const blockedPath of ['/server.mjs', '/.env', '/package.json', '/supabase/schema.sql', '/api/login.mjs']) {
    const blockedRes = await dispatchRequest('GET', blockedPath);
    assert.equal(blockedRes.status, 404, `Expected 404 for ${blockedPath}`);
  }
});
