// State Kontak Asisten AI yang aktif
let currentBot = {
  id: 'bot-koding',
  name: 'RuangAPI AI',
  persona: 'Asisten belajar API yang ramah dan jelas',
  avatar: '✳'
};
const conversationHistory = new Map();
const completedModules = new Set();
const ALL_MODULES = ['M1', 'M2', 'M3', 'M4', 'M5', 'M6', 'M7'];
const LEGACY_MODULE_MAP = {
  P09: 'M1',
  P10: 'M2',
  P11: 'M3',
  P12: 'M4',
  P13: 'M5',
  P14: 'M6',
  P15: 'M7'
};
let currentUser = null;
let isSending = false;

// Elemen DOM
const loginScreen = document.getElementById('login-screen');
const dashboardScreen = document.getElementById('dashboard-screen');
const chatScreen = document.getElementById('chat-screen');
const chatLauncher = document.getElementById('btn-open-chat');
const loginForm = document.getElementById('login-form');
const registerForm = document.getElementById('register-form');
const loginAlert = document.getElementById('login-alert');
const identifierInput = document.getElementById('identifier');
const passwordInput = document.getElementById('password');
const registerNameInput = document.getElementById('register-name');
const registerUsernameInput = document.getElementById('register-username');
const registerRoleInput = document.getElementById('register-role');
const registerPasswordInput = document.getElementById('register-password');
const registerPasswordConfirmInput = document.getElementById('register-password-confirm');
const authTabLogin = document.getElementById('auth-tab-login');
const authTabRegister = document.getElementById('auth-tab-register');
const authEyebrow = document.getElementById('auth-eyebrow');
const authTitle = document.getElementById('auth-title');
const authDescription = document.getElementById('auth-description');
const userAvatarIcon = document.getElementById('user-avatar-icon');
const infoUser = document.getElementById('info-user');
const infoRole = document.getElementById('info-role');
const activeTokenInput = document.getElementById('active-token');
const connectionMode = document.getElementById('connection-mode');
const httpStatusIndicator = document.getElementById('http-status-indicator');
const supabaseStatusIndicator = document.getElementById('supabase-status-indicator');
const apiConfigDrawer = document.getElementById('api-config-drawer');
const btnToggleApi = document.getElementById('btn-toggle-api');

const botSelector = document.getElementById('bot-selector');
const activeBotAvatar = document.getElementById('active-bot-avatar');
const activeBotName = document.getElementById('active-bot-name');
const activeBotStatus = document.getElementById('active-bot-status');
const aiConnectionStatus = document.getElementById('ai-connection-status');

const chatMessages = document.getElementById('chat-messages');
const typingIndicator = document.getElementById('typing-indicator');
const typingText = document.getElementById('typing-text');
const chatForm = document.getElementById('chat-form');
const chatInput = document.getElementById('chat-input');
const btnClearChat = document.getElementById('btn-clear-chat');
const btnLogout = document.getElementById('btn-logout');
const btnQuickEmoji = document.getElementById('btn-quick-emoji');
const btnInspectLast = document.getElementById('btn-inspect-last');

const progressText = document.getElementById('progress-text');
const progressPercent = document.getElementById('progress-percent');
const progressFill = document.getElementById('progress-fill');

const pageHome = document.getElementById('page-home');
const pageMateri = document.getElementById('page-materi');
const pageModuleDetail = document.getElementById('page-module-detail');
const breadcrumbCurrent = document.getElementById('breadcrumb-current');
const btnContinueModule = document.getElementById('btn-continue-module');
const btnHomeOpenChat = document.getElementById('btn-home-open-chat');

const MODULE_LABELS = {
  M1: 'Materi 1',
  M2: 'Materi 2',
  M3: 'Materi 3',
  M4: 'Materi 4',
  M5: 'Materi 5',
  M6: 'Materi 6',
  M7: 'Materi 7'
};

const MODULE_TITLES = {
  M1: 'Postman & pengenalan API',
  M2: 'Autentikasi token & hak akses',
  M3: 'Paginasi, filter & versi API',
  M4: 'OpenAPI & integrasi data',
  M5: 'Testing & inspeksi API',
  M6: 'Uji negatif & keamanan dasar',
  M7: 'Milestone proyek API terpadu'
};

function normalizeClientModuleId(raw) {
  const cleaned = String(raw || '').trim().toUpperCase().replace(/\s+/g, '');
  if (!cleaned) return '';
  if (ALL_MODULES.includes(cleaned)) return cleaned;
  if (Object.hasOwn(LEGACY_MODULE_MAP, cleaned)) return LEGACY_MODULE_MAP[cleaned];
  const numMatch = cleaned.match(/^(?:MATERI)?([1-7])$/);
  if (numMatch) return `M${numMatch[1]}`;
  return '';
}

function getModuleNumber(moduleId) {
  return moduleId.replace(/^M/, '');
}

function parseHashRoute() {
  const cleaned = window.location.hash.replace(/^#\/?/, '').trim();
  if (!cleaned || cleaned.toLowerCase() === 'beranda') return 'beranda';
  if (cleaned.toLowerCase() === 'materi') return 'materi';
  const moduleMatch = cleaned.match(/^materi\/(.+)$/i);
  if (moduleMatch) {
    const normalizedId = normalizeClientModuleId(moduleMatch[1]);
    if (normalizedId) return `materi/${getModuleNumber(normalizedId)}`;
  }
  return 'beranda';
}

function renderRoute(route = 'beranda', { updateHash = false, scrollTop = true } = {}) {
  const rawSegment = typeof route === 'string' && route.startsWith('materi/')
    ? normalizeClientModuleId(route.slice('materi/'.length))
    : '';
  const normalizedRoute = rawSegment
    ? `materi/${getModuleNumber(rawSegment)}`
    : route === 'materi'
      ? 'materi'
      : 'beranda';

  if (pageHome) pageHome.classList.toggle('hidden', normalizedRoute !== 'beranda');
  if (pageMateri) pageMateri.classList.toggle('hidden', normalizedRoute !== 'materi');
  if (pageModuleDetail) pageModuleDetail.classList.toggle('hidden', !rawSegment);

  document.querySelectorAll('.dashboard-nav .nav-link[data-nav-group]').forEach(link => {
    const isActive = normalizedRoute === 'beranda'
      ? link.dataset.navGroup === 'beranda'
      : link.dataset.navGroup === 'materi';
    link.classList.toggle('active', isActive);
  });

  if (rawSegment) {
    document.querySelectorAll('.module-page[data-page-module]').forEach(page => {
      page.classList.toggle('hidden', page.dataset.pageModule !== rawSegment);
    });
    document.querySelectorAll('.module-switcher-link[data-switcher-module]').forEach(link => {
      link.classList.toggle('active', link.dataset.switcherModule === rawSegment);
    });
    if (breadcrumbCurrent) {
      breadcrumbCurrent.textContent = `${MODULE_LABELS[rawSegment] || rawSegment} — ${MODULE_TITLES[rawSegment] || ''}`;
    }
  }

  if (updateHash) {
    const targetHash = `#/${normalizedRoute}`;
    if (window.location.hash !== targetHash) {
      history.replaceState(null, '', targetHash);
    }
  }
  if (scrollTop) {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }
}

document.addEventListener('click', (event) => {
  const routeEl = event.target.closest('[data-route]');
  if (!routeEl || !currentUser) return;
  event.preventDefault();
  const targetRoute = routeEl.dataset.route;
  const targetHash = `#/${targetRoute}`;
  if (window.location.hash !== targetHash) {
    window.location.hash = targetHash;
  } else {
    renderRoute(targetRoute, { updateHash: false, scrollTop: true });
  }
});

window.addEventListener('hashchange', () => {
  if (!currentUser) return;
  renderRoute(parseHashRoute(), { updateHash: false, scrollTop: true });
});

if (btnHomeOpenChat) {
  btnHomeOpenChat.addEventListener('click', () => openChat());
}

// Format jam HH:MM ala aplikasi chat
function getCurrentTime(isoString = null) {
  const date = isoString ? new Date(isoString) : new Date();
  if (Number.isNaN(date.getTime())) return new Date().toTimeString().slice(0, 5);
  return date.toTimeString().slice(0, 5);
}

async function safeReadJSON(response) {
  const text = await response.text();
  if (!text) return {};
  try {
    return JSON.parse(text);
  } catch {
    return { message: `Server mengembalikan respons non-JSON (HTTP ${response.status}).` };
  }
}

function getProgressStorageKey(username) {
  return `ruangapi_progress_${username || 'guest'}`;
}

function saveLocalProgress(username) {
  try {
    localStorage.setItem(getProgressStorageKey(username), JSON.stringify([...completedModules]));
  } catch {
    // Abaikan jika penyimpanan lokal dibatasi browser
  }
}

function loadLocalProgress(username) {
  completedModules.clear();
  try {
    const raw = localStorage.getItem(getProgressStorageKey(username));
    if (!raw) return;
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      for (const id of parsed) {
        const normalizedId = normalizeClientModuleId(id);
        if (normalizedId) completedModules.add(normalizedId);
      }
    }
  } catch {
    // Abaikan data penyimpanan rusak
  }
}

function renderModuleProgress() {
  const count = completedModules.size;
  const total = ALL_MODULES.length;
  const pct = Math.round((count / total) * 100);
  const progressLabel = `${count}/${total} Modul Selesai`;

  if (progressText) progressText.textContent = progressLabel;
  if (progressPercent) progressPercent.textContent = `${pct}%`;
  if (progressFill) progressFill.style.width = `${pct}%`;

  document.querySelectorAll('.progress-text-mirror').forEach(el => {
    el.textContent = progressLabel;
  });
  document.querySelectorAll('.progress-percent-mirror').forEach(el => {
    el.textContent = `${pct}%`;
  });
  document.querySelectorAll('.progress-fill-mirror').forEach(el => {
    el.style.width = `${pct}%`;
  });

  document.querySelectorAll('.module-catalog-card[data-module], .module-page[data-module]').forEach(card => {
    const moduleId = card.dataset.module;
    const isDone = completedModules.has(moduleId);
    card.classList.toggle('completed', isDone);

    const badge = card.querySelector('.course-badge');
    if (badge) badge.textContent = isDone ? 'Selesai' : '';

    const btn = card.querySelector('.module-complete-btn');
    if (btn) {
      btn.setAttribute('aria-pressed', String(isDone));
      btn.classList.toggle('active', isDone);
      btn.textContent = isDone ? '✓ Modul selesai' : 'Tandai modul selesai';
    }
  });

  document.querySelectorAll('.home-module-link[data-module]').forEach(link => {
    const isDone = completedModules.has(link.dataset.module);
    link.classList.toggle('completed', isDone);
    const statusBadge = link.querySelector('.quick-status-badge');
    if (statusBadge) statusBadge.textContent = isDone ? '✓ Selesai' : 'Belum selesai';
  });

  document.querySelectorAll('.module-switcher-link[data-switcher-module]').forEach(link => {
    link.classList.toggle('completed', completedModules.has(link.dataset.switcherModule));
  });

  if (btnContinueModule) {
    const nextModule = ALL_MODULES.find(id => !completedModules.has(id));
    if (nextModule) {
      const label = MODULE_LABELS[nextModule] || nextModule;
      btnContinueModule.dataset.route = `materi/${getModuleNumber(nextModule)}`;
      btnContinueModule.textContent = count === 0 ? `Mulai dari ${label} →` : `Lanjutkan: ${label} →`;
    } else {
      btnContinueModule.dataset.route = 'materi/1';
      btnContinueModule.textContent = 'Ulas kembali: Materi 1 →';
    }
  }
}

async function loadModuleProgress() {
  const token = activeTokenInput.value.trim();
  const username = currentUser?.username || 'guest';
  loadLocalProgress(username);
  renderModuleProgress();

  if (!token) return;
  try {
    const response = await fetch('/api/progress', {
      headers: { Authorization: `Bearer ${token}` }
    });
    if (!response.ok) return;
    const result = await safeReadJSON(response);
    if (result.persisted && Array.isArray(result.data)) {
      completedModules.clear();
      for (const item of result.data) {
        const normalizedId = item.completed ? normalizeClientModuleId(item.module_id) : '';
        if (normalizedId) {
          completedModules.add(normalizedId);
        }
      }
      saveLocalProgress(username);
      renderModuleProgress();
    }
  } catch {
    // Gunakan fallback lokal saat offline
  }
}

async function toggleModuleCompletion(moduleId) {
  if (!ALL_MODULES.includes(moduleId)) return;
  const nextCompleted = !completedModules.has(moduleId);
  if (nextCompleted) {
    completedModules.add(moduleId);
  } else {
    completedModules.delete(moduleId);
  }
  const username = currentUser?.username || 'guest';
  saveLocalProgress(username);
  renderModuleProgress();

  const token = activeTokenInput.value.trim();
  if (!token) return;
  try {
    const response = await fetch('/api/progress', {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`
      },
      body: JSON.stringify({ moduleId, completed: nextCompleted })
    });
    if (response.ok) {
      updateHttpBadge(response.status, true);
    }
  } catch {
    // Tetap simpan secara lokal jika server sementara tidak terjangkau
  }
}

async function loadBotConversation(botId, authMeta = null) {
  const token = activeTokenInput.value.trim();
  chatMessages.innerHTML = '';

  let loadedFromServer = false;
  if (token) {
    try {
      const response = await fetch(`/api/chats?botId=${encodeURIComponent(botId)}&limit=30&offset=0`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      if (response.ok) {
        const result = await safeReadJSON(response);
        if (result.persisted && Array.isArray(result.data) && result.data.length > 0) {
          loadedFromServer = true;
          const history = [];
          for (const item of result.data) {
            const sender = item.role === 'user' ? 'user' : 'bot';
            appendMessage(sender, item.content, null, false, item.created_at);
            history.push({ role: item.role, content: item.content });
          }
          conversationHistory.set(botId, history.slice(-10));
        }
      }
    } catch {
      // Abaikan kegagalan jaringan saat memuat riwayat awal
    }
  }

  if (!loadedFromServer) {
    const localHistory = conversationHistory.get(botId) || [];
    if (localHistory.length > 0) {
      for (const item of localHistory) {
        appendMessage(item.role === 'user' ? 'user' : 'bot', item.content);
      }
      return;
    }

    const userName = currentUser?.name || 'Pengguna';
    if (authMeta) {
      appendMessage(
        'bot',
        `Halo **${userName}**! Selamat datang di **RuangAPI**. Tanyakan **Materi 1–7** atau coba perintah \`/help\` dan \`/materi\`.`,
        authMeta
      );
    } else {
      appendMessage(
        'bot',
        `Kamu sekarang berbicara dengan **${currentBot.name}**. Tanyakan apa saja yang ingin kamu pelajari.`
      );
    }
  }
}

// Buka/tutup laci konfigurasi Token API
btnToggleApi.addEventListener('click', () => {
  apiConfigDrawer.classList.toggle('hidden');
});

botSelector.addEventListener('change', () => {
  const selectedBot = botSelector.selectedOptions[0];
  currentBot = {
    id: selectedBot.value,
    name: selectedBot.dataset.name,
    persona: selectedBot.dataset.persona,
    avatar: selectedBot.dataset.avatar
  };
  activeBotAvatar.textContent = currentBot.avatar;
  activeBotName.textContent = currentBot.name;
  activeBotStatus.textContent = currentBot.persona;
  loadBotConversation(currentBot.id);
});

// Proses Login ke Endpoint POST /api/login
loginForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  loginAlert.classList.add('hidden');

  const identifier = identifierInput.value.trim().toLowerCase();
  const password = passwordInput.value;

  try {
    const response = await fetch('/api/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ identifier, password })
    });

    const result = await safeReadJSON(response);
    if (!response.ok) {
      showLoginError(result.message || 'Gagal login!');
      return;
    }

    startSession(result.data, { endpoint: 'POST /api/login', status: '200 OK' });
  } catch {
    showLoginError('Server tidak dapat dihubungi. Pastikan server lokal (node server.mjs) atau fungsi API Vercel aktif.');
  }
});

function setAuthMode(mode) {
  const isRegister = mode === 'register';
  loginForm.classList.toggle('hidden', isRegister);
  registerForm.classList.toggle('hidden', !isRegister);
  authTabLogin.classList.toggle('active', !isRegister);
  authTabRegister.classList.toggle('active', isRegister);
  authTabLogin.setAttribute('aria-selected', String(!isRegister));
  authTabRegister.setAttribute('aria-selected', String(isRegister));
  authEyebrow.textContent = isRegister ? 'MULAI BELAJAR API' : 'SELAMAT DATANG';
  authTitle.textContent = isRegister ? 'Buat akun RuangAPI' : 'Masuk ke RuangAPI';
  authDescription.textContent = isRegister
    ? 'Daftar sebagai mahasiswa atau tamu untuk mulai belajar.'
    : 'Masuk dengan username dan password akunmu.';
  loginAlert.classList.add('hidden');
}

authTabLogin.addEventListener('click', () => setAuthMode('login'));
authTabRegister.addEventListener('click', () => setAuthMode('register'));

registerForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  loginAlert.classList.add('hidden');
  if (registerPasswordInput.value !== registerPasswordConfirmInput.value) {
    showLoginError('Password dan konfirmasi password tidak sama.');
    registerPasswordConfirmInput.focus();
    return;
  }

  try {
    const response = await fetch('/api/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: registerNameInput.value.trim(),
        username: registerUsernameInput.value.trim(),
        role: registerRoleInput.value,
        password: registerPasswordInput.value
      })
    });
    const result = await safeReadJSON(response);
    if (!response.ok) {
      showLoginError(result.message || 'Pendaftaran gagal.');
      return;
    }
    startSession(result.data, { endpoint: 'POST /api/register', status: '201 Created' });
  } catch {
    showLoginError('Server pendaftaran tidak dapat dihubungi. Pastikan server lokal atau fungsi API Vercel aktif.');
  }
});

function showLoginError(msg) {
  loginAlert.textContent = msg;
  loginAlert.classList.remove('hidden');
}

function startSession(userData, authMeta = { endpoint: 'POST /api/login', status: '200 OK' }) {
  currentUser = userData;
  sessionStorage.setItem('sapateman_session', JSON.stringify(userData));
  userAvatarIcon.textContent = userData.avatar || '🎓';
  infoUser.textContent = userData.name;
  infoRole.textContent = userData.role === 'guest' ? 'tamu' : userData.role;
  activeTokenInput.value = userData.token;

  loginScreen.classList.add('hidden');
  dashboardScreen.classList.remove('hidden');
  chatScreen.classList.add('hidden');
  chatLauncher.classList.remove('hidden');
  chatLauncher.setAttribute('aria-expanded', 'false');
  renderRoute(parseHashRoute(), { updateHash: true, scrollTop: false });
  updateAIConnectionStatus();
  loadModuleProgress();
  loadBotConversation(currentBot.id, authMeta);
}

// Tombol Logout
btnLogout.addEventListener('click', () => {
  sessionStorage.removeItem('sapateman_session');
  conversationHistory.clear();
  completedModules.clear();
  currentUser = null;
  renderModuleProgress();
  setAuthMode('login');
  closeChat();
  chatLauncher.classList.add('hidden');
  dashboardScreen.classList.add('hidden');
  chatScreen.classList.add('hidden');
  loginScreen.classList.remove('hidden');
  if (window.location.hash) {
    history.replaceState(null, '', `${window.location.pathname}${window.location.search}`);
  }
  passwordInput.value = '';
  registerPasswordInput.value = '';
  registerPasswordConfirmInput.value = '';
});

// Bersihkan Chat
btnClearChat.addEventListener('click', async () => {
  conversationHistory.delete(currentBot.id);
  const token = activeTokenInput.value.trim();
  if (token) {
    try {
      await fetch(`/api/chats?botId=${encodeURIComponent(currentBot.id)}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` }
      });
    } catch {
      // Tetap bersihkan tampilan lokal
    }
  }
  chatMessages.innerHTML = '';
  appendMessage('bot', 'Riwayat percakapan telah dibersihkan. Silakan mulai obrolan baru!');
});

// Tombol Emoji Cepat & Buka Semua JSON
btnQuickEmoji.addEventListener('click', () => {
  chatInput.value += ' 😱🔥👍';
  chatInput.focus();
});

btnInspectLast.addEventListener('click', () => {
  document.querySelectorAll('.raw-inspector').forEach(el => el.classList.toggle('hidden'));
});

// Klik Chip Prompt Cepat
document.querySelectorAll('.chip').forEach(chip => {
  chip.addEventListener('click', () => {
    chatInput.value = chip.dataset.prompt;
    chatForm.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
  });
});

// Tombol selesai & tanya AI pada tiap kartu modul
document.querySelectorAll('.module-complete-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    toggleModuleCompletion(btn.dataset.module);
  });
});

document.querySelectorAll('.module-ask-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    openChat(btn.dataset.prompt || '');
  });
});

// Efek "Sedang mengetik .."
function setBotTyping(isTyping) {
  if (isTyping) {
    typingText.textContent = `${currentBot.name} sedang mengetik ..`;
    typingIndicator.classList.remove('hidden');
  } else {
    typingIndicator.classList.add('hidden');
  }
}

// Kirim Pesan ke Endpoint POST /api/chat
chatForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  if (isSending) return;

  const text = chatInput.value.trim();
  if (!text) return;

  isSending = true;
  chatInput.value = '';
  appendMessage('user', text);

  const bot = { ...currentBot };
  const currentToken = activeTokenInput.value.trim();
  const requestPayload = {
    message: text,
    persona: bot.persona,
    botId: bot.id,
    messages: conversationHistory.get(bot.id) || []
  };
  const requestHeaders = {
    'Content-Type': 'application/json',
    'Authorization': currentToken ? `Bearer ${currentToken}` : ''
  };

  setBotTyping(true);
  await new Promise(r => setTimeout(r, 320));

  try {
    const response = await fetch('/api/chat', {
      method: 'POST',
      headers: requestHeaders,
      body: JSON.stringify(requestPayload)
    });

    const data = await safeReadJSON(response);
    setBotTyping(false);
    updateHttpBadge(response.status, response.ok);

    const replyMsg = data.reply || data.message || 'Server tidak mengembalikan jawaban.';
    if (response.ok && typeof data.reply === 'string') {
      conversationHistory.set(bot.id, [
        ...requestPayload.messages,
        { role: 'user', content: text },
        { role: 'assistant', content: data.reply }
      ].slice(-10));
    }
    appendMessage(
      'bot',
      replyMsg,
      {
        requestHeaders,
        requestBody: requestPayload,
        status: response.status,
        responseBody: data
      },
      !response.ok
    );
  } catch (err) {
    setBotTyping(false);
    updateHttpBadge(503, false);

    if (connectionMode.value === 'local') {
      appendMessage(
        'bot',
        'Gagal terhubung ke http://localhost:3000. Pastikan kamu sudah menyalakan `Jalankan_Server.bat` atau `node server.mjs`.',
        { error: err.message },
        true
      );
    } else {
      appendMessage(
        'bot',
        'Tidak dapat terhubung ke server RuangAPI. Pastikan server lokal atau deploy Vercel berjalan, lalu coba lagi.',
        { error: err.message },
        true
      );
    }
  } finally {
    isSending = false;
  }
});

function updateHttpBadge(status, isOk) {
  httpStatusIndicator.textContent = `HTTP ${status}`;
  if (isOk) {
    httpStatusIndicator.classList.remove('error');
  } else {
    httpStatusIndicator.classList.add('error');
  }
}

// Render balon chat dengan jam & tanda centang
function appendMessage(sender, text, rawMeta = null, isError = false, timestamp = null) {
  const row = document.createElement('div');
  row.className = `msg-row ${sender} ${isError ? 'error' : ''}`;

  const bubble = document.createElement('div');
  bubble.className = 'msg-bubble';

  const escapedText = String(text).replace(/[&<>"']/g, char => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  })[char]);
  const formattedText = escapedText
    .replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>')
    .replace(/\*(.*?)\*/g, '<em>$1</em>')
    .replace(/`(.*?)`/g, '<code>$1</code>');

  const checkMark = sender === 'user' ? '<span class="check-icon">✓</span>' : '';
  bubble.innerHTML = `
    <div>${formattedText}</div>
    <div class="bubble-meta">
      <span>${getCurrentTime(timestamp)}</span>
      ${checkMark}
    </div>
  `;

  row.appendChild(bubble);

  if (rawMeta) {
    const toggleBtn = document.createElement('button');
    toggleBtn.className = 'raw-toggle';
    toggleBtn.textContent = '{ } Lihat Detail HTTP & JSON';

    const inspector = document.createElement('pre');
    inspector.className = 'raw-inspector hidden';
    inspector.textContent = JSON.stringify(rawMeta, null, 2);

    toggleBtn.addEventListener('click', () => {
      inspector.classList.toggle('hidden');
    });

    row.appendChild(toggleBtn);
    row.appendChild(inspector);
  }

  chatMessages.appendChild(row);
  chatMessages.scrollTop = chatMessages.scrollHeight;
}

window.addEventListener('DOMContentLoaded', () => {
  const saved = sessionStorage.getItem('sapateman_session');
  if (saved) {
    try {
      const userData = JSON.parse(saved);
      if (typeof userData.token === 'string' && userData.token.includes('.')) {
        startSession(userData, { endpoint: 'Session restored', status: '200 OK' });
      } else {
        sessionStorage.removeItem('sapateman_session');
      }
    } catch {
      sessionStorage.removeItem('sapateman_session');
    }
  }
});

async function updateAIConnectionStatus() {
  aiConnectionStatus.classList.remove('error');
  aiConnectionStatus.lastElementChild.textContent = 'Memeriksa layanan AI...';
  if (supabaseStatusIndicator) {
    supabaseStatusIndicator.classList.remove('error', 'ok');
    supabaseStatusIndicator.textContent = 'Memeriksa...';
  }

  try {
    const response = await fetch('/api/health?checkDb=1');
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const health = await safeReadJSON(response);

    aiConnectionStatus.lastElementChild.textContent = health.aiConfigured
      ? `AI aktif · ${health.model}`
      : health.localKnowledge
        ? 'Materi lokal aktif · AI opsional'
        : 'API key AI belum diatur';
    aiConnectionStatus.classList.toggle('error', !health.aiConfigured && !health.localKnowledge);

    if (supabaseStatusIndicator) {
      if (health.supabaseConfigured) {
        if (health.databaseReachable === true) {
          supabaseStatusIndicator.textContent = 'Supabase terhubung';
          supabaseStatusIndicator.classList.add('ok');
        } else if (health.databaseReachable === false) {
          supabaseStatusIndicator.textContent = 'Tabel/koneksi belum siap';
          supabaseStatusIndicator.classList.add('error');
        } else {
          supabaseStatusIndicator.textContent = 'Terkonfigurasi';
          supabaseStatusIndicator.classList.add('ok');
        }
      } else {
        supabaseStatusIndicator.textContent = 'Belum dikonfigurasi';
        supabaseStatusIndicator.classList.add('error');
      }
    }
  } catch {
    aiConnectionStatus.lastElementChild.textContent = 'Server AI tidak tersedia';
    aiConnectionStatus.classList.add('error');
    if (supabaseStatusIndicator) {
      supabaseStatusIndicator.textContent = 'Server tidak terjangkau';
      supabaseStatusIndicator.classList.add('error');
    }
  }
}

function openChat(prompt = '') {
  chatScreen.classList.remove('hidden');
  chatLauncher.setAttribute('aria-expanded', 'true');
  if (prompt) {
    chatInput.value = prompt;
    chatForm.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
  } else {
    chatInput.focus();
  }
}

function closeChat() {
  chatScreen.classList.add('hidden');
  chatLauncher.setAttribute('aria-expanded', 'false');
}

chatLauncher.addEventListener('click', () => openChat());
document.getElementById('btn-close-chat').addEventListener('click', closeChat);

window.addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && !chatScreen.classList.contains('hidden')) {
    closeChat();
  }
});

function initModuleQuizzes() {
  document.querySelectorAll('.module-quiz').forEach(quiz => {
    const questions = Array.from(quiz.querySelectorAll('.quiz-question'));
    const scorePill = quiz.querySelector('.quiz-score-pill');
    const checkBtn = quiz.querySelector('.quiz-check-btn');
    const resetBtn = quiz.querySelector('.quiz-reset-btn');
    if (!questions.length || !scorePill || !checkBtn || !resetBtn) return;

    function clearQuizState(resetSelection = false) {
      questions.forEach(question => {
        question.querySelectorAll('.quiz-option').forEach(option => {
          option.classList.remove('correct', 'wrong', 'reveal-correct');
          if (resetSelection) {
            const input = option.querySelector('input[type="radio"]');
            if (input) input.checked = false;
          }
        });
        const feedback = question.querySelector('.quiz-feedback');
        if (feedback) {
          feedback.classList.add('hidden');
          feedback.classList.remove('ok', 'err');
          feedback.textContent = '';
        }
      });
      if (resetSelection) {
        scorePill.classList.remove('pass', 'warn');
        scorePill.textContent = 'Belum dinilai';
      }
    }

    checkBtn.addEventListener('click', () => {
      const answeredCount = questions.filter(q => q.querySelector('input[type="radio"]:checked')).length;
      if (answeredCount < questions.length) {
        scorePill.classList.remove('pass');
        scorePill.classList.add('warn');
        scorePill.textContent = `Jawab semua soal dulu (${answeredCount}/${questions.length})`;
        return;
      }

      clearQuizState(false);
      let correctCount = 0;

      questions.forEach(question => {
        const expected = question.dataset.answer;
        const selected = question.querySelector('input[type="radio"]:checked');
        const selectedLabel = selected?.closest('.quiz-option');
        const feedback = question.querySelector('.quiz-feedback');
        const explanation = feedback?.dataset.explanation || '';

        if (selected && selected.value === expected) {
          correctCount += 1;
          selectedLabel?.classList.add('correct');
          if (feedback) {
            feedback.textContent = `✓ Benar — ${explanation}`;
            feedback.classList.add('ok');
            feedback.classList.remove('hidden');
          }
        } else {
          selectedLabel?.classList.add('wrong');
          const correctInput = question.querySelector(`input[type="radio"][value="${expected}"]`);
          correctInput?.closest('.quiz-option')?.classList.add('reveal-correct');
          if (feedback) {
            feedback.textContent = `✕ Kurang tepat — ${explanation}`;
            feedback.classList.add('err');
            feedback.classList.remove('hidden');
          }
        }
      });

      scorePill.classList.remove('pass', 'warn');
      if (correctCount === questions.length) {
        scorePill.classList.add('pass');
        scorePill.textContent = `Skor ${correctCount}/${questions.length} · Sangat baik!`;
      } else {
        scorePill.classList.add('warn');
        scorePill.textContent = `Skor ${correctCount}/${questions.length} · Tinjau lagi`;
      }
    });

    resetBtn.addEventListener('click', () => {
      clearQuizState(true);
    });
  });
}

initModuleQuizzes();

function initInteractiveNightSky() {
  const canvas = document.getElementById('starfield-canvas');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const moonEl = document.getElementById('sky-moon');
  const cloudsEl = document.getElementById('sky-clouds');
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const STAR_COLORS = ['#f4f8ff', '#cfe8ff', '#b6d4ff', '#e8e3ff', '#fff4d4'];

  const stars = Array.from({ length: 190 }, (_, index) => {
    const seedA = Math.sin((index + 1) * 12.9898) * 43758.5453;
    const seedB = Math.sin((index + 1) * 78.233) * 24634.6345;
    const seedC = Math.sin((index + 1) * 45.164) * 19341.1234;
    const frac = value => value - Math.floor(value);

    const isMajor = index % 13 === 0;
    return {
      bx: frac(seedA),
      by: frac(seedB) * 0.92,
      r: isMajor ? 1.75 + frac(seedC) * 0.65 : 0.65 + frac(seedC) * 0.9,
      isMajor,
      color: STAR_COLORS[index % STAR_COLORS.length],
      depth: 0.35 + ((index * 11) % 19) / 18 * 0.9,
      twinklePhase: frac(seedC) * Math.PI * 2,
      twinkleSpeed: 0.012 + (index % 7) * 0.0035,
      baseAlpha: isMajor ? 0.85 : 0.45 + frac(seedA) * 0.4,
      ox: 0,
      oy: 0,
      vx: 0,
      vy: 0
    };
  });

  const clickSparks = [];
  let width = window.innerWidth || 1;
  let height = window.innerHeight || 1;
  let dpr = Math.min(window.devicePixelRatio || 1, 2);

  let targetNormX = 0;
  let targetNormY = 0;
  let smoothNormX = 0;
  let smoothNormY = 0;
  let pointerX = width * 0.5;
  let pointerY = height * 0.5;
  let pointerActive = false;

  function resizeCanvas() {
    width = window.innerWidth || 1;
    height = window.innerHeight || 1;
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.floor(width * dpr);
    canvas.height = Math.floor(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function drawStarShape(x, y, radius, color, alpha, isMajor) {
    ctx.globalAlpha = Math.max(0.08, Math.min(1, alpha));
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.fill();

    if (isMajor) {
      const arm = radius * 3.8;
      ctx.strokeStyle = color;
      ctx.lineWidth = 0.75;
      ctx.globalAlpha = Math.max(0.05, alpha * 0.45);
      ctx.beginPath();
      ctx.moveTo(x - arm, y);
      ctx.lineTo(x + arm, y);
      ctx.moveTo(x, y - arm);
      ctx.lineTo(x, y + arm);
      ctx.stroke();

      ctx.globalAlpha = Math.max(0.04, alpha * 0.18);
      ctx.beginPath();
      ctx.arc(x, y, radius * 3.2, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function renderFrame(timeStep) {
    ctx.clearRect(0, 0, width, height);

    if (!reducedMotion) {
      smoothNormX += (targetNormX - smoothNormX) * 0.065;
      smoothNormY += (targetNormY - smoothNormY) * 0.065;

      if (moonEl) {
        moonEl.style.translate = `${(smoothNormX * 14).toFixed(1)}px ${(smoothNormY * 10).toFixed(1)}px`;
      }
      if (cloudsEl) {
        cloudsEl.style.translate = `${(smoothNormX * 26).toFixed(1)}px ${(smoothNormY * 14).toFixed(1)}px`;
      }
    }

    const pullRadius = 210;

    for (const star of stars) {
      if (!reducedMotion) {
        star.twinklePhase += star.twinkleSpeed;
        // Spring + damping for click ripple motion
        star.vx = (star.vx - star.ox * 0.032) * 0.91;
        star.vy = (star.vy - star.oy * 0.032) * 0.91;
        star.ox += star.vx;
        star.oy += star.vy;
      }

      const parallaxX = smoothNormX * 110 * star.depth;
      const parallaxY = smoothNormY * 85 * star.depth;
      let sx = star.bx * width + parallaxX + star.ox;
      let sy = star.by * height + parallaxY + star.oy;

      if (pointerActive && !reducedMotion) {
        const dx = pointerX - sx;
        const dy = pointerY - sy;
        const dist = Math.hypot(dx, dy);
        if (dist > 0 && dist < pullRadius) {
          const pull = (1 - dist / pullRadius) * 0.16 * star.depth;
          sx += dx * pull;
          sy += dy * pull;
        }
      }

      const twinkle = reducedMotion ? 1 : 0.72 + Math.sin(star.twinklePhase + timeStep * 0.0005) * 0.28;
      drawStarShape(sx, sy, star.r, star.color, star.baseAlpha * twinkle, star.isMajor);
    }

    for (let i = clickSparks.length - 1; i >= 0; i -= 1) {
      const spark = clickSparks[i];
      spark.x += spark.vx;
      spark.y += spark.vy;
      spark.vx *= 0.94;
      spark.vy *= 0.94;
      spark.life -= 0.018;
      if (spark.life <= 0) {
        clickSparks.splice(i, 1);
        continue;
      }
      drawStarShape(spark.x, spark.y, spark.r * spark.life, spark.color, spark.life * 0.85, false);
    }

    ctx.globalAlpha = 1;
  }

  resizeCanvas();
  window.addEventListener('resize', () => {
    resizeCanvas();
    if (reducedMotion) renderFrame(0);
  });

  if (reducedMotion) {
    renderFrame(0);
    return;
  }

  window.addEventListener('pointermove', (event) => {
    pointerActive = true;
    pointerX = event.clientX;
    pointerY = event.clientY;
    targetNormX = event.clientX / width - 0.5;
    targetNormY = event.clientY / height - 0.5;
  }, { passive: true });

  window.addEventListener('pointerdown', (event) => {
    const clickX = event.clientX;
    const clickY = event.clientY;
    const rippleRadius = 260;

    for (const star of stars) {
      const sx = star.bx * width + smoothNormX * 110 * star.depth + star.ox;
      const sy = star.by * height + smoothNormY * 85 * star.depth + star.oy;
      const dx = sx - clickX;
      const dy = sy - clickY;
      const dist = Math.hypot(dx, dy);

      if (dist > 0 && dist < rippleRadius) {
        const force = (1 - dist / rippleRadius) * (2.6 + star.depth * 1.4);
        const angle = Math.atan2(dy, dx);
        star.vx += Math.cos(angle) * force - Math.sin(angle) * force * 0.35;
        star.vy += Math.sin(angle) * force + Math.cos(angle) * force * 0.35;
      }
    }

    for (let i = 0; i < 12; i += 1) {
      const angle = (Math.PI * 2 * i) / 12 + (i % 2) * 0.2;
      const speed = 1.1 + (i % 4) * 0.45;
      clickSparks.push({
        x: clickX,
        y: clickY,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        r: 1.5 + (i % 3) * 0.5,
        color: STAR_COLORS[i % STAR_COLORS.length],
        life: 1
      });
    }
  }, { passive: true });

  document.addEventListener('mouseleave', () => {
    pointerActive = false;
    targetNormX = 0;
    targetNormY = 0;
  });

  function loop(now) {
    renderFrame(now);
    window.requestAnimationFrame(loop);
  }
  window.requestAnimationFrame(loop);
}

initInteractiveNightSky();
