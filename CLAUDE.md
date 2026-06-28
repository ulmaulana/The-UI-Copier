# CLAUDE.md

Panduan untuk asisten AI (Claude Code) yang mengerjakan project ini. Baca dokumen ini sebelum menulis atau mengubah kode.

## Ringkasan Project

UI Copier adalah browser extension (Chrome, Manifest V3) yang menyalin UI dari website mana pun menjadi HTML + CSS bersih yang langsung pakai. Dua fitur utama:

1. **Pick element**: user memilih satu elemen di halaman (tombol, kartu, elemen beranimasi), extension menyalin HTML + CSS-nya.
2. **Full page**: menyalin seluruh UI halaman menjadi satu file HTML self-contained.

Prinsip inti: extension membaca **DOM yang sudah dirender** lewat `getComputedStyle`, bukan source code asli website. Karena itu UI berbasis React/Vue/Svelte/Next.js justru kondisi terbaik, bukan masalah. Tidak ada scraping, tidak ada backend untuk fitur inti, tidak ada LLM untuk proses copy.

## Tech Stack

- **WXT** (https://wxt.dev) sebagai framework extension. Menangani Manifest V3, build, dan hot reload.
- **TypeScript** untuk seluruh kode.
- **Vanilla TS + DOM API** untuk logika ekstraksi (jantung project). Tidak perlu framework untuk ini.
- **Side panel UI**: mulai dengan vanilla/HTML. Boleh naik ke React hanya jika UI panel jadi kompleks (tab, riwayat, settings).
- **Tidak ada backend** di fase awal. `chrome.storage` untuk penyimpanan lokal jika dibutuhkan.
- **Struktur monorepo (pnpm workspaces): WAJIB.** Semua kode ditata sebagai monorepo agar rapih. Aplikasi extension ada di `apps/extension`, logika ekstraksi inti (pure dan teruji) jadi package terpisah `packages/core`. Detail di bagian Struktur Direktori.

## Arsitektur

Tiga bagian yang berkomunikasi lewat message passing:

```
Side panel (UI)  <--->  Content script (di halaman)  --->  Service worker (background)
   tampil hasil          baca computed style                  buka side panel
```

- **Content script**: di-inject ke halaman aktif. Berisi picker overlay dan seluruh logika ekstraksi. Ini satu-satunya bagian yang bisa membaca DOM halaman target.
- **Side panel**: menampilkan output HTML/CSS, tombol copy. Memerintah content script lewat `chrome.tabs.sendMessage`, menerima hasil lewat `chrome.runtime.onMessage`.
- **Service worker**: minimal. Tugas utamanya membuka side panel saat ikon diklik.

## Struktur Direktori (Monorepo pnpm workspaces)

WAJIB: semua kode mengikuti struktur monorepo ini. Jangan menaruh kode aplikasi di root.

```
ui-copier/                       # root monorepo
  pnpm-workspace.yaml            # daftar workspace: apps/*, packages/*
  package.json                   # script root (dev/build/zip/test) delegasi ke workspace
  tsconfig.base.json             # config TypeScript dasar, di-extend tiap package
  apps/
    extension/                   # @ui-copier/extension (aplikasi WXT)
      wxt.config.ts
      package.json
      tsconfig.json
      entrypoints/
        background.ts            # service worker: buka side panel
        content.ts               # content script: guard re-injeksi + router pesan
        sidepanel/
          index.html
          main.ts
          style.css
      lib/                       # glue khusus extension (coupling chrome.* / event DOM)
        picker.ts                # overlay highlight + event hover/click/Esc
        messages.ts              # tipe pesan antar-script (discriminated union)
        history.ts               # riwayat copy via chrome.storage
  packages/
    core/                        # @ui-copier/core (jantung: pure, teruji, reusable)
      package.json
      tsconfig.json
      src/
        index.ts                 # barrel export
        types.ts                 # ExtractResult, tipe bersama
        props.ts                 # VISUAL_PROPS + deteksi nilai default per tag
        serialize.ts             # subtree -> {html, css} + peta class uic-N
        extract.ts               # orkestrasi ekstraksi 1 elemen + pseudo + keyframes
        fullpage.ts              # ekstraksi seluruh halaman -> HTML self-contained
        urls.ts                  # konversi URL relatif -> absolut
        highlight.ts             # syntax highlighter HTML/CSS (pure)
      test/                      # unit test fungsi pure (vitest + happy-dom)
    config/                      # @ui-copier/config (tsconfig bersama)
```

Aturan pembagian: fungsi **pure dan reusable** (ekstraksi, serialisasi, kurasi, URL, highlight) wajib di `packages/core`. Kode yang **coupling ke chrome.\* atau event DOM langsung** (picker, history, entrypoints) di `apps/extension`. Extension mengimpor core lewat `@ui-copier/core`.

## Konsep Teknis Penting

**Computed style, bukan source asli.** Selalu gunakan `getComputedStyle(el)` untuk mendapat nilai final yang sudah dirender (misal `var(--blue)` jadi `rgb(45, 120, 220)`). Ini yang membuat output portable dan menyelesaikan masalah class acak dari CSS-in-JS dan Tailwind secara otomatis.

**Jangan dump semua properti.** `getComputedStyle` mengembalikan ~350 properti. Kurasi hanya properti visual yang relevan (lihat `lib/props.ts`), lalu buang nilai default/noise. Output harus bersih dan terbaca, bukan ratusan baris tak terpakai.

**Keyframes butuh try/catch.** Akses `sheet.cssRules` pada stylesheet lintas-origin melempar `SecurityError`. Selalu bungkus dengan try/catch dan skip yang gagal. Telusuri `document.styleSheets`, cari `CSSRule.KEYFRAMES_RULE` yang namanya cocok dengan `animation-name`.

**Pseudo-element terpisah.** `::before` dan `::after` dibaca lewat `getComputedStyle(el, '::before')`, tidak ikut di elemen utama. Skip jika `content` bernilai `none`/`normal`.

**Guard re-injeksi.** Content script bisa di-inject berkali-kali. Pakai flag global (`window.__uiCopierInjected`) agar listener tidak menumpuk.

## Konvensi Kode

- TypeScript strict. Beri tipe eksplisit pada pesan antar-script (definisikan di `lib/messages.ts`).
- Fungsi ekstraksi harus pure dan teruji: input elemen, output string CSS/HTML. Pisahkan dari logika DOM event.
- Komentar dan teks UI boleh Bahasa Indonesia. Nama variabel/fungsi tetap Bahasa Inggris.
- Hindari dependency berat. Logika inti cukup pakai DOM API bawaan.
- JANGAN gunakan karakter em dash ("—") di output teks mana pun, termasuk komentar dan teks UI.
- WAJIB ikuti struktur folder monorepo (pnpm workspaces). Fungsi ekstraksi pure di `packages/core`, glue chrome/DOM di `apps/extension`. Jangan campur keduanya dalam satu file.

## Perintah

Jalankan dari root monorepo. Script root delegasi ke `apps/extension` lewat pnpm filter.

```bash
pnpm dev          # jalankan dengan hot reload (auto-load ke browser)
pnpm build        # build produksi
pnpm zip          # paket untuk upload ke Web Store
pnpm test         # unit test fungsi pure di packages/core
```

## Batasan yang Diketahui (Bukan Bug)

Jangan habiskan waktu "memperbaiki" hal-hal ini, semuanya batasan browser:

- Animasi keyframes dari stylesheet lintas-origin (CDN domain lain) terblokir CORS, tidak terbaca.
- Konten lazy-load atau tersembunyi (modal/dropdown belum terbuka) tidak terambil jika belum dirender saat copy.
- UI berbasis `<canvas>`/WebGL tidak punya struktur HTML/CSS, tidak bisa disalin.
- Shadow DOM (terutama mode closed) butuh penanganan khusus.
- Style state (hover/focus/active) hanya tertangkap pada kondisi saat itu.
- Full page: aset dengan URL relatif rusak begitu lepas dari domain asli, perlu dikonversi ke absolut.

## Fase Pengembangan

Kerjakan berurutan, jangan lompat:

1. **Fase 1**: setup WXT + struktur dasar. Service worker buka side panel.
2. **Fase 2**: fitur pick element (picker overlay + ekstraksi computed style + pseudo + keyframes). Ini prioritas utama, hasilnya paling jelas.
3. **Fase 3**: side panel menampilkan output dengan tombol copy.
4. **Fase 4**: fitur full page (embed CSS asli halaman ke dokumen, tangani URL relatif jadi absolut).
5. **Fase 5 (opsional)**: syntax highlighting, riwayat copy via `chrome.storage`.
6. **Fase 6 (opsional, butuh backend)**: konversi ke React/Vue/Tailwind atau cleanup via LLM.

## Yang TIDAK Dilakukan

- Jangan tambah backend atau LLM untuk proses copy inti. Copy = murni programatik.
- Jangan baca source asli website (View Source). Selalu baca DOM hasil render.
- Jangan dump seluruh computed style tanpa kurasi.
- Jangan over-engineer UI side panel sebelum fitur inti jalan.
