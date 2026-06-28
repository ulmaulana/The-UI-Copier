# PRD: UI Copier - TheUICopier

Dokumen acuan produk untuk browser extension UI Copier.

| | |
|---|---|
| Status | Draft |
| Versi | 0.1 |
| Platform | Browser extension (Chrome, Manifest V3) |
| Stack | WXT + TypeScript |

## 1. Masalah

Developer dan desainer sering menemukan elemen UI atau tampilan website yang ingin mereka pelajari, tiru, atau jadikan referensi. Cara yang ada sekarang merepotkan:

- "View source" menampilkan HTML mentah sebelum JavaScript jalan, sehingga kosong untuk website modern berbasis React/Vue/Next.js.
- "Inspect element" menampilkan style tapi bercampur class acak (CSS-in-JS, Tailwind compiled) yang tidak portable dan sulit disalin rapi.
- Menyalin manual properti satu per satu lambat dan rawan salah.

Dibutuhkan cara cepat untuk menyalin UI menjadi HTML + CSS bersih yang langsung pakai.

## 2. Tujuan

- Menyalin satu elemen UI (termasuk animasinya) menjadi HTML + CSS bersih dalam beberapa klik.
- Menyalin seluruh tampilan halaman menjadi satu file HTML self-contained.
- Output akurat karena memakai nilai computed (final), bukan tebakan.
- Bekerja baik pada website modern berbasis JavaScript, bukan hanya HTML statis.
- Tanpa backend untuk fitur inti, sehingga ringan dan privat (data tidak keluar dari browser user).

## 3. Target Pengguna

Frontend developer dan UI designer yang terbiasa dengan HTML/CSS dan ekosistem JavaScript modern. Paham cara load unpacked extension dan membaca kode.

## 4. Prinsip Produk

Extension membaca **DOM yang sudah dirender** lewat `getComputedStyle`, bukan source code asli. Konsekuensinya:

- React, Vue, Svelte, Next.js semua didukung penuh, karena setelah dirender semuanya jadi DOM biasa.
- Class acak dari CSS-in-JS dan Tailwind terselesaikan otomatis (output pakai nilai final, bukan nama class).
- Tidak perlu scraping, tidak perlu LLM, tidak perlu server untuk proses copy.

## 5. Fitur

### F1: Pick Element (Prioritas 1)

User mengaktifkan picker, mengarahkan kursor ke elemen (muncul highlight overlay), lalu klik untuk menyalin. Extension mengekstrak:

- HTML elemen tersebut.
- Computed style yang relevan (kurasi properti visual, buang nilai default).
- Pseudo-element `::before` dan `::after` jika ada.
- Definisi `@keyframes` jika elemen punya animasi (selama stylesheet bisa diakses).

Output tampil di side panel, bisa dicopy ke clipboard.

### F2: Full Page (Prioritas 2)

User klik satu tombol, extension menyalin seluruh halaman menjadi satu HTML dengan menyematkan CSS asli halaman (stylesheet di-embed ke dalam dokumen, class asli dipertahankan) agar layout presisi. Aset dengan URL relatif dikonversi menjadi absolut agar tidak rusak.

### F3: Output Panel (Prioritas 1)

Side panel menampilkan hasil HTML dan CSS terpisah, masing-masing dengan tombol copy. Idealnya dengan syntax highlighting (boleh menyusul).

### F4: Riwayat Copy (Opsional)

Menyimpan hasil copy terakhir via `chrome.storage` agar bisa dibuka lagi tanpa mengulang.

### F5: Konversi & Cleanup via LLM (Opsional, Butuh Backend)

Mengubah output mentah menjadi komponen React/Vue/Tailwind, atau merapikan dan memberi nama class yang masuk akal. Ini satu-satunya fitur yang memerlukan backend dan LLM, dan sengaja dipisah dari proses copy inti.

## 6. Alur Pengguna

**Pick element:**
1. User buka website target.
2. Klik ikon extension, side panel terbuka.
3. Klik "Pilih elemen".
4. Hover ke elemen (highlight muncul), klik elemen.
5. HTML + CSS tampil di panel, user klik copy.

**Full page:**
1. User buka website target.
2. Klik ikon extension, side panel terbuka.
3. Klik "Copy seluruh halaman".
4. File HTML tampil di panel, user copy atau simpan.

## 7. Kebutuhan Fungsional

- Picker harus menampilkan highlight akurat mengikuti bounding box elemen saat hover.
- Esc membatalkan mode picker.
- Output CSS hanya berisi properti visual yang relevan, bukan seluruh computed style.
- Akses stylesheet lintas-origin yang gagal harus ditangani diam-diam (skip, tidak crash).
- Extension tidak boleh crash di halaman yang tidak bisa diakses (chrome://, web store), tampilkan pesan yang jelas.

## 8. Non-Goals

- Bukan tools untuk menyalin website secara pixel-perfect 100%. Beberapa hal di luar jangkauan HTML/CSS (canvas/WebGL, animasi lintas-origin, konten belum dirender) memang tidak bisa disalin.
- Bukan website cloner penuh yang mengunduh semua aset dan dependency.
- Tidak menyalin logika/JavaScript website, hanya tampilan (HTML/CSS).
- Fase awal tidak menyediakan konversi framework (itu fitur opsional belakangan).

## 9. Batasan Teknis

Batasan berikut melekat di browser, bukan kekurangan implementasi:

- Keyframes dari stylesheet lintas-origin terblokir CORS.
- Konten lazy-load/tersembunyi tidak terambil jika belum dirender.
- UI berbasis canvas/WebGL tidak punya struktur untuk disalin.
- Shadow DOM butuh penanganan khusus.
- Style state (hover/focus) hanya tertangkap pada kondisi saat copy.

## 10. Kriteria Sukses

- Pick element pada tombol/kartu standar menghasilkan HTML + CSS yang, saat ditempel ke file kosong, tampil mirip aslinya.
- Bekerja pada minimal beberapa website React/Next.js populer tanpa error.
- Dari klik "Pilih elemen" sampai hasil tampil di panel kurang dari 2 detik.
- Output CSS terbaca rapi (puluhan baris relevan, bukan ratusan baris noise).

## 11. Roadmap

| Milestone | Isi |
|---|---|
| M1 | Setup WXT, struktur dasar, side panel terbuka saat ikon diklik |
| M2 | Fitur pick element lengkap (picker + ekstraksi + pseudo + keyframes) |
| M3 | Output panel dengan tombol copy |
| M4 | Fitur full page dengan penanganan URL aset |
| M5 | Syntax highlighting dan riwayat copy (opsional) |
| M6 | Konversi/cleanup via LLM dengan backend (opsional) |
