# Menyiapkan Supabase & MCP untuk RuangAPI

Project **RuangAPI** menggunakan Supabase untuk menyimpan tiga hal secara persisten:
1. `public.ruangapi_users` — akun **Mahasiswa** dan **Tamu** yang mendaftar.
2. `public.ruangapi_chat_messages` — riwayat percakapan chatbot per pengguna dan persona bot.
3. `public.ruangapi_progress` — progres penyelesaian modul praktikum (`P09`–`P14`).

> **Catatan keamanan:** Jangan pernah menaruh `SUPABASE_SECRET_KEY` (atau `service_role` key) di `app.js`, `index.html`, atau variabel berawalan `NEXT_PUBLIC_` / `VITE_`.

---

## 1. Cek Koneksi dari Terminal (Node.js)

Jalankan perintah berikut dari folder aplikasi (`chatbot-api-project-v2/chatbot-api-project-v2`):

```bash
npm run db:check
```

Perintah ini memeriksa file `.env`, menampilkan status konfigurasi (dengan key disamarkan), dan menguji apakah ketiga tabel di Supabase sudah dapat diakses.

---

## 2. Menghubungkan via Supabase MCP (Direkomendasikan untuk Antigravity)

MCP Server resmi Supabase (`https://mcp.supabase.com/mcp`) sudah dikonfigurasi di:
`C:\Users\user\.gemini\config\mcp_config.json`

Untuk mengaktifkannya:
1. Reload atau buka ulang Antigravity agar konfigurasi `mcp_config.json` dimuat.
2. Saat diminta autentikasi OAuth 2.1 di browser, login ke akun Supabase Anda dan pilih organisasi/project target.
3. Setelah terhubung, agent dapat langsung membantu menjalankan migrasi SQL, memeriksa tabel, serta melihat log/status project Supabase melalui MCP.

---

## 3. Membuat Tabel via Supabase SQL Editor (Paling Praktis)

1. Buat project baru atau buka project Anda di [supabase.com](https://supabase.com/).
2. Masuk ke **SQL Editor**, salin seluruh isi file `supabase/schema.sql`, lalu klik **Run**.
3. Masuk ke **Project Settings → API** (atau **API Keys**), lalu salin:
   - **Project URL** → isi ke `SUPABASE_URL` di `.env`
   - **Secret API key** (`sb_secret_...`) → isi ke `SUPABASE_SECRET_KEY` di `.env`
4. Isi juga `SESSION_SECRET` dengan string acak yang kuat dan `ADMIN_PASSWORD=123` (atau password admin pilihan Anda).
5. Jalankan `npm run db:check` di terminal untuk memastikan semua tabel terbaca (`OK`).

---

## 4. Menggunakan Supabase CLI di Terminal

Paket `supabase` sudah terpasang di `devDependencies` dan file `supabase/config.toml` serta `supabase/migrations/20261211000000_init_ruangapi.sql` sudah disiapkan.

Perintah CLI yang tersedia di `package.json`:

```bash
npm run db:login
npx supabase link --project-ref <PROJECT_REF_ANDA>
npm run db:push
```

> **Catatan Windows Smart App Control / Application Control:**
> Pada sebagian sistem Windows 11 yang mengaktifkan *Smart App Control* atau *Application Control policy*, biner `node_modules/@supabase/cli-windows-x64/bin/supabase.exe` dapat diblokir oleh OS (`An Application Control policy has blocked this file`). Jika hal tersebut terjadi pada perangkat Anda, gunakan **Cara 2 (Supabase MCP)** atau **Cara 3 (Supabase SQL Editor)** untuk membuat/memigrasikan tabel, lalu gunakan `npm run db:check` di terminal untuk memverifikasi koneksi.

---

## 5. Verifikasi Endpoint API & Deploy Vercel

1. Di Vercel buka **Project → Settings → Environment Variables**, tambahkan:
   - `SUPABASE_URL`
   - `SUPABASE_SECRET_KEY`
   - `ADMIN_PASSWORD` (mis. `123`)
   - `SESSION_SECRET`
   - `OPENAI_API_KEY`, `OPENAI_BASE_URL`, `OPENAI_MODEL` (opsional)
2. Setelah server berjalan (lokal `npm start` atau Vercel), periksa:
   - `GET /api/health?checkDb=1` → pastikan `supabaseConfigured: true`, `registrationConfigured: true`, dan `databaseReachable: true`.
   - `GET /api/openapi.json` → melihat kontrak OpenAPI 3.0.3 seluruh endpoint RuangAPI.
