import { toAbsolute, absolutizeSrcset, absolutizeCssUrls } from "./urls";
import { uicRuntimeSource } from "./runtime";

function fixUrls(el: Element, base: string): void {
  const src = el.getAttribute("src");
  if (src) el.setAttribute("src", toAbsolute(src, base));
  const href = el.getAttribute("href");
  if (href) el.setAttribute("href", toAbsolute(href, base));
  const srcset = el.getAttribute("srcset");
  if (srcset) el.setAttribute("srcset", absolutizeSrcset(srcset, base));
  const style = el.getAttribute("style");
  if (style) el.setAttribute("style", absolutizeCssUrls(style, base));
}

// Baca seluruh aturan dari sebuah stylesheet menjadi teks CSS. Mengembalikan ""
// jika lintas-origin (akses cssRules melempar SecurityError) atau tak terbaca.
function readSheet(sheet: CSSStyleSheet | null): string {
  if (!sheet) return "";
  try {
    let css = "";
    for (const rule of Array.from(sheet.cssRules)) css += rule.cssText + "\n";
    return css;
  } catch {
    return ""; // stylesheet lintas-origin, lewati
  }
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

// Banyak tema baru menginisialisasi carousel, lazy image, dan reveal animation
// saat elemennya mendekati viewport. Panggil ini SEBELUM extractFullPage:
// gulir bertahap dari atas sampai dasar halaman supaya semua inisialisasi
// terpicu, lalu kembalikan posisi scroll semula. Jumlah langkah dibatasi agar
// halaman infinite scroll tidak membuat proses berjalan tanpa henti. Jeda per
// langkah sengaja di atas 250ms: plugin deteksi viewport (jquery.appear dkk)
// umumnya menunda pengecekan sampai scroll berhenti sejenak.
export async function settlePage(win: Window = window, stepDelayMs = 350, settleMs = 600): Promise<void> {
  const originalY = win.scrollY;
  const step = win.innerHeight || 800;
  const max = win.document.documentElement.scrollHeight;
  const steps = Math.min(Math.ceil(max / step), 40);
  win.scrollTo(0, 0);
  for (let i = 1; i <= steps; i++) {
    win.scrollTo(0, Math.min(i * step, max));
    await sleep(stepDelayMs);
  }
  await sleep(settleMs);
  win.scrollTo(0, originalY);
  await sleep(stepDelayMs);
}

// Elemen yang menempati ruang layout tapi tak terlihat (opacity 0 / visibility
// hidden) hampir pasti sedang menunggu reveal animation berbasis JS
// (owl-carousel, appear-animation, AOS, WOW, dsb). Script dibuang saat copy,
// jadi tanpa perlakuan khusus bagian ini jadi area kosong permanen di hasil.
// Hanya elemen in-flow (static/relative) yang dipaksa tampil; elemen
// absolute/fixed (dropdown, overlay hover, modal) memang sengaja disembunyikan.
export function shouldForceReveal(
  style: Pick<CSSStyleDeclaration, "opacity" | "visibility" | "display" | "position">,
  rect: Pick<DOMRect, "width" | "height">,
): boolean {
  if (style.opacity !== "0" && style.visibility !== "hidden") return false;
  if (style.display === "none") return false;
  if (style.position === "absolute" || style.position === "fixed" || style.position === "sticky") return false;
  return rect.width >= 8 && rect.height >= 8;
}

// Terapkan shouldForceReveal: baca kondisi rendered dari live document, tulis
// override inline (!important agar menang atas rule stylesheet) ke clone.
// Dipanggil SEBELUM script dibuang agar urutan node live dan clone identik.
function forceRevealHidden(doc: Document, clone: HTMLElement): void {
  const view = doc.defaultView;
  if (!view) return;
  const liveAll = Array.from(doc.documentElement.querySelectorAll("*"));
  const cloneAll = Array.from(clone.querySelectorAll("*"));
  for (let i = 0; i < liveAll.length && i < cloneAll.length; i++) {
    const live = liveAll[i]!;
    const cs = view.getComputedStyle(live);
    if (!shouldForceReveal(cs, live.getBoundingClientRect())) continue;
    const target = cloneAll[i] as HTMLElement;
    target.style.setProperty("opacity", "1", "important");
    target.style.setProperty("visibility", "visible", "important");
    // Transform pre-state animasi (mis. translateY sebelum fade-up) ikut
    // dinetralkan supaya elemen tidak muncul bergeser dari posisi akhirnya.
    if (cs.transform !== "none") target.style.setProperty("transform", "none", "important");
  }
}

// Salin seluruh halaman jadi satu HTML self-contained dengan MEMPERTAHANKAN CSS
// asli halaman (jauh lebih presisi daripada inline computed style). Tiap
// <style>/<link rel=stylesheet> yang bisa dibaca diganti DI TEMPAT dengan
// <style> berisi aturan aslinya, sehingga urutan cascade terjaga dan halaman
// tetap bergaya saat offline. Stylesheet lintas-origin dibiarkan sebagai <link>
// yang URL-nya diabsolutkan (tetap dimuat browser saat online). Class asli
// dipertahankan; URL aset relatif jadi absolut; script dibuang.
export function extractFullPage(doc: Document = document, baseUrl: string = location.href): string {
  const clone = doc.documentElement.cloneNode(true) as HTMLElement;
  forceRevealHidden(doc, clone);
  for (const s of Array.from(clone.querySelectorAll("script"))) s.remove();

  // Nodes stylesheet di live document dan clone berurutan sama (cloneNode
  // mempertahankan urutan; menghapus <script> tidak menggeser urutan style/link).
  const liveNodes = Array.from(doc.querySelectorAll('style, link[rel~="stylesheet"]'));
  const cloneNodes = Array.from(clone.querySelectorAll('style, link[rel~="stylesheet"]'));

  for (let i = 0; i < liveNodes.length && i < cloneNodes.length; i++) {
    const live = liveNodes[i] as HTMLStyleElement | HTMLLinkElement;
    const cloneNode = cloneNodes[i]!;
    const css = readSheet(live.sheet);
    if (css) {
      const styleTag = doc.createElement("style");
      // url() relatif di CSS harus di-resolve terhadap lokasi stylesheet-nya
      // sendiri (mis. /themes/sig/css/skin.css), bukan lokasi halaman.
      styleTag.textContent = absolutizeCssUrls(css, live.sheet?.href || baseUrl);
      cloneNode.replaceWith(styleTag);
    } else if (cloneNode.tagName === "STYLE" && cloneNode.textContent) {
      // Tidak terbaca lewat .sheet (mis. lingkungan tanpa CSSOM penuh):
      // setidaknya absolutkan url() pada teks <style> aslinya.
      cloneNode.textContent = absolutizeCssUrls(cloneNode.textContent, baseUrl);
    }
    // <link> lintas-origin dibiarkan; href-nya diabsolutkan di bawah.
  }

  for (const el of Array.from(clone.querySelectorAll("*"))) fixUrls(el, baseUrl);

  // Script situs dibuang, tapi sematkan satu runtime kecil milik kita supaya
  // interaksi dasar (dot carousel, hover video) tetap hidup di hasil copy.
  const runtime = doc.createElement("script");
  runtime.textContent = uicRuntimeSource();
  (clone.querySelector("body") ?? clone).appendChild(runtime);

  return `<!doctype html>\n${clone.outerHTML}`;
}
