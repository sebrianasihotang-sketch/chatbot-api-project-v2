# Menyiapkan pendaftaran RuangAPI

Akun mahasiswa dan tamu disimpan di Supabase agar tetap ada saat fungsi Vercel berhenti atau berjalan di instance lain.

1. Buat project Supabase di [supabase.com](https://supabase.com/).
2. Buka **SQL Editor**, jalankan isi `supabase/schema.sql`.
3. Dari project Supabase, salin **Project URL** dan buat/salin **Secret API key**. Jangan gunakan publishable key untuk variabel server.
4. Di Vercel buka **Project → Settings → Environment Variables**, lalu tambahkan:

   - `SUPABASE_URL` = Project URL Supabase
   - `SUPABASE_SECRET_KEY` = Secret API key Supabase
   - `ADMIN_PASSWORD` = `123` (sesuai akun admin yang diminta)

5. Redeploy Vercel. Endpoint `/api/health` akan menunjukkan `registrationConfigured: true` jika konfigurasi terbaca.

Pengunjung dapat mendaftar sebagai **Mahasiswa** atau **Tamu** dengan username dan password. Role admin tidak dapat dipilih di form. Login admin adalah `admin@ruangapi.id` dengan password `123`.

Jangan masukkan Secret API key ke `app.js`, HTML, atau nilai yang diawali `NEXT_PUBLIC_`/`VITE_`. Vercel dan Supabase menyediakan paket gratis dengan batas penggunaan; project Supabase gratis dapat dijeda jika tidak aktif selama beberapa waktu.
