# Project Studio + Project Studio AI

Workspace manajemen proyek pengembangan aplikasi pribadi bertema **Midnight Navy**, menggunakan ikon vektor **Lucide**, penghitungan progres berbobot tugas, dan asisten **Project Studio AI** berbasis **Gemini API**.

## Cara Deploy ke GitHub & Netlify
1. Ekstrak seluruh isi file ZIP ini ke folder repositori GitHub Anda (pastikan `package.json`, `index.html`, `netlify.toml`, dan folder `src/` berada di root repositori, bukan di dalam subfolder bersarang).
2. Push ke GitHub, lalu hubungkan repositori tersebut ke **Netlify**.
3. Pastikan Build command adalah `npm run build` dan Publish directory adalah `dist` (sudah diatur di `netlify.toml`).
4. Pada dashboard **Netlify** -> **Site configuration** -> **Environment variables**, tambahkan `VITE_GEMINI_API_KEY` (dan opsional `VITE_GEMINI_MODEL`), lalu jalankan **Deploy / Redeploy**.
