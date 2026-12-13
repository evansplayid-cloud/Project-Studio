# Project Studio + Project Studio AI

Workspace manajemen proyek pengembangan aplikasi pribadi bertema **Midnight Navy**, menggunakan ikon vektor **Lucide**, penghitungan progres berbobot tugas, dan asisten **Project Studio AI** berbasis **Gemini API**.

## Cara Deploy ke GitHub & Netlify
1. Ekstrak isi file ZIP ini ke folder repositori GitHub Anda (pastikan `package.json`, `index.html`, `netlify.toml`, dan folder `src/` berada di root repositori, bukan di dalam subfolder).
2. Hubungkan repositori ke **Netlify** (`npm run build` -> `dist`).
3. Tambahkan `VITE_GEMINI_API_KEY` di **Netlify -> Project configuration -> Environment variables** lalu *redeploy* (atau isi langsung di menu **Pengaturan** aplikasi).
