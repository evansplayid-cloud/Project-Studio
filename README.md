# Project Studio + Project Studio AI

Pusat kendali proyek pengembangan aplikasi pribadi dengan tema **Midnight Navy**, ikon vektor **Lucide**, penghitungan progres berbasis bobot tugas, dan asisten **Project Studio AI** berbasis **Gemini API**.

## Struktur Folder
- `index.html` — Entry HTML & konfigurasi font (`Inter` & `JetBrains Mono`)
- `src/styles.css` — Tema Midnight Navy, border tipis, dan komponen layout
- `src/store.js` — Manajemen state lokal, kalkulasi progres berbasis bobot tugas, snapshot, & helper aman tanpa error saat kosong
- `src/gemini.js` — Koneksi ke Gemini API (`gemini-4-hydrogen` / `gemini-4-neon`), pembacaan konteks proyek aktif, dan generator *Action Cards* yang membutuhkan persetujuan pengguna
- `src/app.js` — Render antarmuka seluruh halaman, tab proyek, modal, dan panel AI

## Cara Menghubungkan ke Environment Variable Netlify
1. Buka dashboard **Netlify** -> pilih situs Anda -> **Site configuration** -> **Environment variables**.
2. Tambahkan variabel `VITE_GEMINI_API_KEY` dengan nilai API Key Gemini Anda (opsional: `VITE_GEMINI_MODEL` dengan nilai `gemini-4-hydrogen` atau `gemini-4-neon`).
3. Lakukan **Deploy / Redeploy** agar variabel terbaca saat proses build.
4. Anda juga tetap bisa mengisi atau menimpa API Key secara manual di menu **Settings** di dalam aplikasi jika menguji secara lokal.

> Catatan keamanan: Karena ini berjalan di sisi browser untuk workspace pribadi, variabel `VITE_*` akan masuk ke bundle frontend. Untuk penggunaan publik multi-user, pindahkan pemanggilan API ke server/serverless function.
