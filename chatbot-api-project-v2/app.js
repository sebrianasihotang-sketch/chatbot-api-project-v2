// State Kontak Asisten AI yang aktif
let currentBot = {
  id: 'bot-koding',
  name: 'RuangAPI AI',
  persona: 'Asisten belajar API yang ramah dan jelas',
  avatar: '✳'
};
const conversationHistory = new Map();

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

// Format jam HH:MM ala aplikasi chat
function getCurrentTime() {
  const now = new Date();
  return now.toTimeString().slice(0, 5);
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
  appendMessage('bot', `Kamu sekarang berbicara dengan **${currentBot.name}**. Tanyakan apa saja yang ingin kamu pelajari.`);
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

    const result = await response.json();
    if (!response.ok) {
      showLoginError(result.message || 'Gagal login!');
      return;
    }

    startSession(result.data);
  } catch (err) {
    showLoginError('Server tidak dapat dihubungi. Pastikan fungsi API sudah ter-deploy.');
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
    const result = await response.json();
    if (!response.ok) {
      showLoginError(result.message || 'Pendaftaran gagal.');
      return;
    }
    startSession(result.data);
  } catch {
    showLoginError('Server pendaftaran tidak dapat dihubungi. Periksa deploy Vercel dan konfigurasi database.');
  }
});

function showLoginError(msg) {
  loginAlert.textContent = msg;
  loginAlert.classList.remove('hidden');
}

function startSession(userData) {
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
  updateAIConnectionStatus();

  chatMessages.innerHTML = '';
  appendMessage(
    'bot',
    `Halo **${userData.name}**! Selamat datang di **RuangAPI**. Tanyakan materi P09–P14 atau coba perintah \`/help\` dan \`/materi\`.`,
    {
      endpoint: 'POST /api/login',
      status: '200 OK'
    }
  );
}

// Tombol Logout
btnLogout.addEventListener('click', () => {
  sessionStorage.removeItem('sapateman_session');
  conversationHistory.clear();
  setAuthMode('login');
  closeChat();
  chatLauncher.classList.add('hidden');
  dashboardScreen.classList.add('hidden');
  chatScreen.classList.add('hidden');
  loginScreen.classList.remove('hidden');
  passwordInput.value = '';
  registerPasswordInput.value = '';
  registerPasswordConfirmInput.value = '';
});

// Bersihkan Chat
btnClearChat.addEventListener('click', () => {
  conversationHistory.delete(currentBot.id);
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
    chatForm.dispatchEvent(new Event('submit'));
  });
});

// Efek "Sedang mengetik .." di kontak kiri & ruang chat (persis gambar SapaTeman)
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
  const text = chatInput.value.trim();
  if (!text) return;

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
  await new Promise(r => setTimeout(r, 480));

  try {
    const response = await fetch('/api/chat', {
      method: 'POST',
      headers: requestHeaders,
      body: JSON.stringify(requestPayload)
    });

    const data = await response.json();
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

    if (connectionMode.value === 'local') {
      updateHttpBadge(503, false);
      appendMessage(
        'bot',
        'Gagal terhubung ke http://localhost:3000. Pastikan kamu sudah menyalakan `Jalankan_Server.bat` atau `node server.mjs`.',
        { error: err.message },
        true
      );
      return;
    }

    updateHttpBadge(503, false);
    appendMessage(
      'bot',
      'Tidak dapat terhubung ke server RuangAPI. Jalankan Jalankan_Server.bat, lalu coba lagi.',
      { error: err.message },
      true
    );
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

// Render balon chat dengan jam & tanda centang biru ala SapaTeman
function appendMessage(sender, text, rawMeta = null, isError = false) {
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
      <span>${getCurrentTime()}</span>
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
        startSession(userData);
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
  try {
    const response = await fetch('/api/health');
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const health = await response.json();
    aiConnectionStatus.lastElementChild.textContent = health.aiConfigured
      ? `AI aktif · ${health.model}`
      : health.localKnowledge
        ? 'Materi lokal aktif · AI opsional'
        : 'API key AI belum diatur';
    aiConnectionStatus.classList.toggle('error', !health.aiConfigured && !health.localKnowledge);
  } catch {
    aiConnectionStatus.lastElementChild.textContent = 'Server AI tidak tersedia';
    aiConnectionStatus.classList.add('error');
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
