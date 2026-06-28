# Spec Desain: UI Copier (Fase 1-5)

| | |
|---|---|
| Tanggal | 2026-06-28 |
| Status | Disetujui untuk implementasi |
| Sumber | CLAUDE.md, docs/PRD.md |
| Scope | Fase 1 sampai 5 (tanpa Fase 6 backend/LLM) |

## 1. Tujuan

Browser extension (Chrome, Manifest V3) yang menyalin UI website mana pun menjadi HTML + CSS bersih siap pakai, dengan membaca DOM hasil render lewat `getComputedStyle`. Dua fitur utama: Pick Element dan Full Page. Tanpa backend, tanpa LLM, tanpa scraping source asli.

## 2. Keputusan desain (dikonfirmasi)

- **Ekstraksi Pick Element: subtree.** Salin elemen terpilih beserta keturunannya, tiap node diberi class generated (`uic-0`, `uic-1`, ...), CSS dikumpulkan terpisah. Alasan: kriteria sukses PRD menuntut hasil tampil mirip aslinya saat ditempel, yang butuh styling anak (ikon, gambar, teks).
- **Syntax highlighting: custom tanpa dependency.** Highlighter regex ringan untuk HTML dan CSS. Alasan: aturan "hindari dependency berat" di CLAUDE.md.
- **Package manager: pnpm.** Sesuai perintah di CLAUDE.md (`pnpm dev/build/zip`).
- **Side panel: vanilla TS + HTML + CSS.** Naik ke React hanya jika benar-benar perlu (tidak untuk fase ini).
- **Struktur: monorepo pnpm workspaces (WAJIB).** Extension di `apps/extension`, jantung ekstraksi di `packages/core`. Sesuai CLAUDE.md.

## 3. Arsitektur

Tiga bagian, komunikasi lewat message passing:

```
Side panel (UI)  <--->  Content script (di halaman)  --->  Service worker (background)
   tampil hasil          baca computed style                  buka side panel
```

- **Content script**: satu-satunya yang bisa baca DOM target. Berisi picker overlay + seluruh logika ekstraksi. Pakai guard re-injeksi `window.__uiCopierInjected`.
- **Side panel**: tampilkan output HTML/CSS terpisah, tombol copy, riwayat. Perintah ke content via `chrome.tabs.sendMessage`, terima hasil via `chrome.runtime.onMessage`.
- **Service worker**: minimal. Set `openPanelOnActionClick` agar side panel terbuka saat ikon diklik.

## 4. Struktur direktori (monorepo pnpm workspaces)

WAJIB monorepo (sesuai CLAUDE.md). Aplikasi extension di `apps/extension`, jantung ekstraksi (pure, teruji, reusable) di `packages/core`.

```
ui-copier/                       # root monorepo
  pnpm-workspace.yaml            # workspace: apps/*, packages/*
  package.json                   # script root (dev/build/zip/test) delegasi ke workspace
  tsconfig.base.json             # config TS dasar, di-extend tiap package
  apps/
    extension/                   # @ui-copier/extension (WXT)
      wxt.config.ts              # manifest: sidePanel, scripting, host <all_urls>
      package.json
      tsconfig.json
      entrypoints/
        background.ts            # service worker: buka side panel
        content.ts               # guard re-injeksi, router pesan, orkestrasi picker + ekstraksi
        sidepanel/
          index.html
          main.ts
          style.css
      lib/                       # glue khusus extension (coupling chrome.* / event DOM)
        picker.ts                # overlay highlight + event hover/click/Esc
        messages.ts              # tipe pesan (discriminated union) + type guard
        history.ts               # simpan/baca riwayat via chrome.storage (Fase 5)
  packages/
    core/                        # @ui-copier/core (pure, teruji)
      package.json
      tsconfig.json
      src/
        index.ts                 # barrel export
        types.ts                 # ExtractResult, tipe bersama
        props.ts                 # VISUAL_PROPS allowlist + deteksi nilai default per tag
        serialize.ts             # bangun string HTML & CSS dari node + peta class uic-N
        extract.ts               # ekstraksi 1 elemen + subtree -> ExtractResult {html, css}
        fullpage.ts              # ekstraksi seluruh halaman -> HTML self-contained
        urls.ts                  # konversi URL relatif -> absolut
        highlight.ts             # syntax highlighter HTML/CSS (Fase 5)
      test/                      # unit test fungsi pure (vitest + happy-dom)
    config/                      # @ui-copier/config (tsconfig bersama)
```

Pembagian: fungsi **pure dan reusable** (`extract`, `serialize`, `props`, `urls`, `highlight`, `fullpage`) di `packages/core`, tanpa chrome.\*. Logika **event DOM dan coupling chrome** (`picker`, `history`, `content`, entrypoints) di `apps/extension`. Extension mengimpor core lewat `@ui-copier/core`.

## 5. Modul inti dan kontrak

Catatan path: subbagian di bawah memakai nama lama `lib/*.ts`. Lokasi sebenarnya (bagian 4): fungsi pure di `packages/core/src/` (`props`, `serialize`, `extract`, `fullpage`, `urls`, `highlight`, `types`); glue di `apps/extension/lib/` (`picker`, `messages`, `history`).

### 5.1 `lib/props.ts`

- `VISUAL_PROPS: string[]`: allowlist properti visual relevan. Kelompok: layout/box (`display`, `position`, `width`, `height`, `margin*`, `padding*`, `box-sizing`, `overflow`), flex/grid (`flex*`, `justify-*`, `align-*`, `gap`, `grid-*`), tipografi (`color`, `font-*`, `line-height`, `letter-spacing`, `text-*`, `white-space`), visual (`background*`, `border*`, `border-radius`, `box-shadow`, `opacity`, `outline*`, `filter`, `backdrop-filter`), efek/gerak (`transform`, `transition`, `animation`, `cursor`, `object-fit`, dst).
- `getDefaultStyles(tag: string): Map<string, string>`: buat elemen referensi off-screen untuk `tag` (sekali, di-cache per tag), `getComputedStyle`, simpan nilai default. Dipakai untuk membuang properti yang nilainya sama dengan default tag tersebut (mis. `display:block` pada `<div>` dibuang, `display:flex` dipertahankan).
- `curate(el, pseudo?): Record<string, string>`: ambil computed style, saring ke `VISUAL_PROPS`, buang yang sama dengan default tag, buang nilai kosong/`none` yang tidak bermakna. Output map properti -> nilai final.

Catatan akurasi: elemen referensi dibuat dengan tag sama dan ditaruh di container off-screen netral (di luar pengaruh CSS halaman semaksimal mungkin) untuk mendekati nilai default user-agent. Ini batasan yang diterima: nilai default tidak selalu 100% identik dengan UA stylesheet, tapi cukup untuk membuang noise umum.

### 5.2 `lib/serialize.ts`

- `buildSnippet(root: Element): ExtractResult`: traversal subtree dari `root`. Tiap elemen diberi class `uic-N` (counter). Bangun string HTML (tag + atribut relevan: `href`, `src`, `alt`, `type`, `aria-*`; buang `class`/`id`/`style`/atribut framework) dengan class generated. Untuk tiap node kumpulkan blok CSS dari `curate()`. Sertakan aturan pseudo (`.uic-N::before { ... }`) dan `@keyframes` yang terpakai. Output `{ html, css }`.
- Batasi kedalaman/jumlah node dengan ambang wajar (mis. maksimum beberapa ratus node) agar tidak meledak pada subtree raksasa; jika terlampaui, potong dan tetap hasilkan output (tidak crash).
- Teks node ikut diserialisasi. Elemen `script`/`style`/`noscript`/komentar dilewati.

### 5.3 `lib/extract.ts`

- `extractElement(el: Element): ExtractResult`: orkestrasi: kumpulkan `@keyframes` relevan dari `document.styleSheets` (cari `CSSKeyframesRule` yang namanya cocok `animation-name` node mana pun di subtree, bungkus try/catch untuk lewati lintas-origin), panggil `buildSnippet`, gabungkan keyframes ke CSS. Output siap tampil.
- `extractPseudo(el, which)`: baca `getComputedStyle(el, which)`, skip jika `content` `none`/`normal`.

### 5.4 `lib/fullpage.ts`

- `extractFullPage(doc?, baseUrl?): string`: clone `document.documentElement`, buang `script`, lalu ganti tiap `<style>`/`<link rel=stylesheet>` yang bisa dibaca DI TEMPAT dengan `<style>` berisi aturan CSS aslinya (urutan cascade terjaga, berlaku saat offline). Stylesheet lintas-origin dibiarkan sebagai `<link>` (URL diabsolutkan, berlaku saat online). Class asli dipertahankan. Konversi URL relatif (`src`, `srcset`, `href`, dan `url(...)` di CSS) jadi absolut via `urls.ts`. Hasil satu string HTML self-contained dengan `<!doctype html>`. Catatan: pendekatan ini menggantikan rancangan awal "inline computed style ke tiap elemen" yang membekukan dimensi piksel dan merusak layout (lihat git history full-page).
- Batasan diterima sesuai PRD: konten lazy/tersembunyi yang belum dirender tidak terambil; keyframes lintas-origin terlewati.

### 5.5 `lib/urls.ts`

- `toAbsolute(url: string, base: string): string`: `new URL(url, base).href`, dengan guard untuk `data:`, `blob:`, `#`, dan URL yang sudah absolut.
- `absolutizeSrcset(srcset, base)`: tangani format `srcset` (pasangan url + deskriptor).
- `absolutizeCssUrls(cssText, base)`: regex `url(...)` di nilai CSS.

### 5.6 `lib/picker.ts`

- `startPicker(onPick: (el: Element) => void, onCancel: () => void)`: pasang overlay highlight absolute mengikuti bounding box elemen saat `mousemove`. `click` -> `onPick(target)` (cegah default + stopPropagation). `Esc` -> `onCancel`. Sediakan `stopPicker()` untuk bersih-bersih listener + overlay.
- Overlay: satu `div` posisi `fixed`, `pointer-events:none`, `z-index` sangat tinggi, garis + tint semi-transparan. Diperbarui tiap hover.

### 5.7 `lib/messages.ts`

Discriminated union, contoh:

```ts
type PanelToContent =
  | { type: 'START_PICKER' }
  | { type: 'CANCEL_PICKER' }
  | { type: 'COPY_FULLPAGE' };

type ContentToPanel =
  | { type: 'PICK_RESULT'; html: string; css: string }
  | { type: 'FULLPAGE_RESULT'; html: string }
  | { type: 'PICKER_CANCELLED' }
  | { type: 'ERROR'; reason: string };
```

Plus type guard sederhana. Semua pesan bertipe eksplisit (TypeScript strict).

### 5.8 `lib/highlight.ts` (Fase 5)

- `highlightHtml(code): string` dan `highlightCss(code): string`: regex ringan -> string HTML ber-`<span class="...">`. Token: tag/atribut/string/komentar untuk HTML; selektor/properti/nilai/angka/warna/komentar untuk CSS. Output di-escape dulu agar aman dari XSS (snippet target tidak dieksekusi). Nol dependency.

### 5.9 `lib/history.ts` (Fase 5)

- `saveEntry(entry)`: simpan ke `chrome.storage.local`, ring buffer N terakhir (mis. 20). Field: `id`, `ts`, `kind` (`element`|`fullpage`), `html`, `css?`, label ringkas (tag + ukuran).
- `loadHistory(): Promise<Entry[]>`, `clearHistory()`.

## 6. Side panel UI

- Dua aksi utama: tombol "Pilih elemen" dan "Copy seluruh halaman".
- Area output: tab/section HTML dan CSS terpisah, masing-masing punya tombol Copy (pakai `navigator.clipboard.writeText`) dengan feedback "Tersalin".
- Status bar: pesan ("Arahkan ke elemen lalu klik", "Halaman ini tidak bisa diakses", dll).
- Highlighting diterapkan ke area output (Fase 5).
- Panel riwayat: daftar entri terakhir, klik untuk muat ulang ke area output (Fase 5).
- Teks UI Bahasa Indonesia. Tanpa karakter em dash.

## 7. Manifest dan permissions (`wxt.config.ts`)

- `permissions`: `sidePanel`, `scripting`, `storage`, `activeTab`.
- `host_permissions`: `<all_urls>` (agar content script bisa ekstraksi di halaman mana pun).
- Content script match `<all_urls>`, `run_at` default.
- Service worker set `chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true })`.

## 8. Penanganan error (syarat PRD 7)

- Halaman terlarang (`chrome://`, `chrome.google.com/webstore`, `edge://`, `about:`): side panel deteksi URL tab aktif; jika terlarang, tampilkan pesan jelas dan nonaktifkan tombol aksi. Tidak crash.
- `chrome.tabs.sendMessage` gagal (content script belum ada): tangkap error, tampilkan pesan ramah ("Muat ulang halaman lalu coba lagi") alih-alih lempar.
- Akses `sheet.cssRules` lintas-origin: selalu try/catch, skip diam-diam.
- Clipboard gagal: fallback pesan + biarkan user select manual.

## 9. Batasan diketahui (bukan bug, sesuai PRD/CLAUDE.md)

Keyframes lintas-origin terblokir CORS; konten lazy/tersembunyi tak terambil; canvas/WebGL tak punya struktur; Shadow DOM (closed) butuh penanganan khusus dan di luar scope fase ini; state hover/focus hanya tertangkap saat copy; URL relatif full page ditangani lewat konversi absolut.

## 10. Strategi pengujian

- Unit test fungsi pure dengan vitest + happy-dom (lingkungan rekomendasi WXT): `urls.ts` (konversi), `props.ts` (kurasi membuang default), `serialize.ts` (penamaan class + struktur), `highlight.ts` (escape + token). Input DOM dibuat via `document.createElement` di lingkungan test.
- Verifikasi manual end-to-end: load unpacked di Chrome, uji pick element pada beberapa situs React/Next.js, cek output tertempel mirip.
- Logika DOM event (`picker.ts`, `content.ts`) diverifikasi manual; fokus unit test pada fungsi pure.

## 11. Urutan build (milestone)

Sesuai fase CLAUDE.md, dikerjakan berurutan:

1. **M1 (Fase 1)**: scaffold monorepo (`pnpm-workspace.yaml`, `package.json` root, `tsconfig.base.json`, `packages/core` + `apps/extension`), `wxt.config.ts`, `background.ts` buka side panel, side panel kosong tampil. Verifikasi `pnpm dev` jalan.
2. **M2 (Fase 2)**: `messages.ts`, `props.ts`, `serialize.ts`, `extract.ts`, `picker.ts`, `content.ts`. Pick element menghasilkan `{html, css}` (sementara log ke console / kirim ke panel mentah).
3. **M3 (Fase 3)**: side panel tampilkan HTML & CSS terpisah + tombol copy + status + penanganan halaman terlarang.
4. **M4 (Fase 4)**: `urls.ts`, `fullpage.ts`, aksi "Copy seluruh halaman".
5. **M5 (Fase 5)**: `highlight.ts` + `history.ts` + UI riwayat.

Tiap milestone: build harus hijau (`pnpm build`) dan unit test fungsi pure (jika ada di milestone itu) lulus sebelum lanjut.

## 12. Non-goals (sesuai PRD)

Bukan cloner pixel-perfect; bukan pengunduh seluruh aset; tidak menyalin JavaScript/logika; konversi framework (React/Vue/Tailwind) lewat LLM adalah Fase 6 dan di luar scope ini.
