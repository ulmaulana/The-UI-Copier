# UI Copier

Browser extension (Chrome, Manifest V3) yang menyalin UI dari website mana pun menjadi **HTML + CSS bersih yang langsung pakai**. Pilih satu elemen atau salin seluruh halaman, lalu tempel hasilnya ke file dan langsung jalan.

> Prinsip inti: extension membaca **DOM yang sudah dirender** lewat `getComputedStyle`, bukan source code asli. Karena itu website berbasis React, Vue, Svelte, atau Next.js justru kondisi terbaik, bukan masalah. Class acak dari CSS-in-JS dan Tailwind terselesaikan otomatis karena output memakai nilai final, bukan nama class.

## Fitur

- **Pilih elemen.** Aktifkan picker, arahkan kursor (muncul highlight), klik untuk menyalin satu elemen beserta isinya. Output berupa dokumen HTML lengkap yang sudah menautkan `styles.css`, plus CSS terkurasi terpisah. Pseudo-element (`::before`/`::after`) dan `@keyframes` ikut tersalin bila ada.
- **Copy seluruh halaman.** Salin seluruh halaman menjadi satu file HTML self-contained. CSS asli halaman disematkan ke dokumen (class asli dipertahankan) sehingga layout presisi, dan URL aset relatif dikonversi jadi absolut. Bagian halaman yang tersembunyi menunggu reveal animation JS (owl-carousel, AOS, WOW, dsb) dipaksa tampil agar hasil copy tidak berlubang.
- **Panel output.** Hasil HTML dan CSS tampil terpisah dengan tombol copy masing-masing dan syntax highlighting ringan (tanpa dependency).
- **Riwayat copy.** Hasil copy terakhir disimpan via `chrome.storage`, bisa dibuka lagi tanpa mengulang.
- **Aman dan privat.** Tidak ada backend dan tidak ada LLM untuk proses copy. Semua diproses di dalam browser, data tidak keluar.

## Cara kerja

Tiga bagian berkomunikasi lewat message passing:

```
Side panel (UI)  <--->  Content script (di halaman)  --->  Service worker (background)
   tampil hasil          baca computed style                  buka side panel
```

- **Content script**: di-inject ke halaman aktif. Berisi picker overlay dan seluruh logika ekstraksi.
- **Side panel**: menampilkan output, tombol copy, dan riwayat.
- **Service worker**: minimal, tugasnya membuka side panel saat ikon diklik.

Logika ekstraksi inti (pure dan teruji) hidup di package terpisah `@ui-copier/core`, terpisah dari glue `chrome.*` di aplikasi extension.

## Tech stack

- [WXT](https://wxt.dev) sebagai framework extension (Manifest V3, build, hot reload).
- TypeScript (strict) untuk seluruh kode.
- Vanilla DOM API untuk ekstraksi. Tanpa dependency berat.
- Vitest + happy-dom untuk unit test fungsi pure.
- Monorepo pnpm workspaces.

## Struktur

```
ui-copier/                       # root monorepo (pnpm workspaces)
  apps/
    extension/                   # @ui-copier/extension (aplikasi WXT)
      entrypoints/               # background, content, sidepanel
      lib/                       # picker, messages, history (glue chrome/DOM)
  packages/
    core/                        # @ui-copier/core (engine ekstraksi, pure + teruji)
      src/                       # props, serialize, extract, fullpage, urls, highlight
      test/                      # unit test
    config/                      # @ui-copier/config (tsconfig bersama)
```

## Menjalankan

Butuh Node 22+ dan pnpm 10+. Jalankan dari root monorepo.

```bash
pnpm install      # pasang dependency
pnpm dev          # jalankan dengan hot reload, auto-load ke browser
pnpm build        # build produksi -> apps/extension/.output/chrome-mv3
pnpm zip          # paket untuk upload ke Web Store
pnpm test         # unit test fungsi pure di packages/core
```

Memuat manual di Chrome: buka `chrome://extensions`, aktifkan Developer mode, klik **Load unpacked**, pilih folder `apps/extension/.output/chrome-mv3` (hasil `pnpm build`).

## Penggunaan

**Pilih elemen:**

1. Buka website target, klik ikon extension (side panel terbuka).
2. Klik **Pilih elemen**.
3. Arahkan kursor ke elemen (highlight mengikuti), lalu klik untuk menyalin.
4. Untuk elemen yang perlu dibuka dulu (mis. dropdown/menu): **Alt+klik** untuk berinteraksi tanpa menyalin, baru klik biasa pada bagian yang sudah terbuka. **Esc** membatalkan.
5. Tempel pane HTML ke `index.html` dan pane CSS ke `styles.css` di folder yang sama. Keduanya sudah tertaut otomatis.

**Copy seluruh halaman:**

1. Klik **Copy seluruh halaman**.
2. Simpan hasil HTML sebagai satu file `.html` (sudah self-contained).

## Batasan yang diketahui

Hal-hal berikut adalah batasan browser, bukan bug:

- `@keyframes` dan CSS dari stylesheet lintas-origin (CDN domain lain) terblokir CORS, tidak bisa di-embed. Untuk full page, stylesheet semacam itu tetap dirujuk lewat `<link>` (berlaku saat online).
- Konten lazy-load atau tersembunyi (modal/dropdown yang belum terbuka) tidak terambil bila belum dirender saat copy. Pengecualian: elemen in-flow yang sudah menempati ruang layout tapi masih menunggu reveal animation ikut dipaksa tampil pada mode full page.
- UI berbasis `<canvas>`/WebGL tidak punya struktur HTML/CSS untuk disalin.
- Shadow DOM (terutama mode closed) butuh penanganan khusus dan di luar cakupan saat ini.
- Style state (hover/focus/active) hanya tertangkap pada kondisi saat copy.
- Output adalah snapshot statis: logika yang digerakkan JavaScript situs tidak ikut karena seluruh script halaman dibuang. Pengecualian: output full page menyematkan satu runtime kecil (uic-dotnav-runtime) yang membuat dot navigation carousel tetap bisa diklik untuk dua pola umum, yaitu item ber-translate seragam (mis. galeri apple.com) dan tukar class aktif. Di luar dua pola itu (panah, autoplay, drag, tab kompleks) kontrol tampil tapi tidak berfungsi; aktifkan dulu state yang diinginkan di halaman asli sebelum copy.

## Status

Fase 1 sampai 5 selesai (scaffold, pick element, panel output, full page, highlighting, riwayat). Konversi ke React/Vue/Tailwind via LLM (Fase 6) sengaja di luar cakupan dan akan memerlukan backend.

Bukan tools untuk menyalin website pixel-perfect 100%; beberapa hal di luar jangkauan HTML/CSS memang tidak bisa disalin.
