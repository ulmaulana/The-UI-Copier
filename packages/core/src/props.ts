// Allowlist properti visual relevan. Sengaja dikurasi: getComputedStyle
// mengembalikan ratusan properti, kita hanya ambil yang memengaruhi tampilan.
export const VISUAL_PROPS: readonly string[] = [
  // box / layout
  "display", "position", "top", "right", "bottom", "left", "z-index",
  "box-sizing", "width", "height", "min-width", "min-height", "max-width", "max-height",
  "margin-top", "margin-right", "margin-bottom", "margin-left",
  "padding-top", "padding-right", "padding-bottom", "padding-left",
  "overflow", "overflow-x", "overflow-y",
  // flex / grid
  "flex-direction", "flex-wrap", "flex-grow", "flex-shrink", "flex-basis",
  "justify-content", "align-items", "align-content", "align-self", "gap",
  "grid-template-columns", "grid-template-rows", "grid-auto-flow", "place-items",
  // typography
  "color", "font-family", "font-size", "font-weight", "font-style",
  "line-height", "letter-spacing", "text-align", "text-decoration",
  "text-transform", "white-space", "text-shadow", "word-break",
  // visual / paint
  "background-color", "background-image", "background-size", "background-position",
  "background-repeat", "background-clip", "-webkit-background-clip",
  "border-top-width", "border-right-width", "border-bottom-width", "border-left-width",
  "border-top-style", "border-right-style", "border-bottom-style", "border-left-style",
  "border-top-color", "border-right-color", "border-bottom-color", "border-left-color",
  "border-top-left-radius", "border-top-right-radius",
  "border-bottom-right-radius", "border-bottom-left-radius",
  "box-shadow", "opacity", "outline-width", "outline-style", "outline-color",
  "filter", "backdrop-filter", "-webkit-text-fill-color",
  // motion / misc
  "transform", "transform-origin", "transition", "animation",
  "cursor", "object-fit", "object-position", "visibility", "content",
];

// Nilai yang dianggap "kosong" dan aman dibuang walau tidak persis default.
// CATATAN: "none" sengaja TIDAK di sini. "none" bermakna pada beberapa properti
// (terutama display:none yang menyembunyikan elemen). Nilai "none" yang memang
// default (mis. background-image:none, transform:none) tetap terbuang lewat
// pencocokan default per-tag, bukan lewat daftar buta ini.
const EMPTY_VALUES = new Set(["normal", "auto", "0px", "rgba(0, 0, 0, 0)", "0s"]);

// Karakter yang dapat memecah blok CSS jika masuk ke nilai deklarasi.
// Nilai computed style yang sah tidak mengandung karakter ini (kecuali `content`
// yang memang dikuotasi, namun kita tetap buang demi keamanan).
const UNSAFE_VALUE_RE = /[{}<>]/;

// --- Isolasi default style ---
//
// Masalah: jika elemen referensi dimasukkan ke document.body, aturan global
// halaman (misalnya `* { box-sizing: border-box }`) mencemari nilai "default"
// yang kita tangkap sehingga curate() membuang/menyimpan properti yang salah.
//
// Solusi: baca default dari elemen di dalam iframe about:blank (dokumen segar
// tanpa stylesheet halaman) sehingga nilai mendekati default user-agent.
// Iframe dibuat sekali dan digunakan ulang (lazy cache).
//
// Fallback: happy-dom (lingkungan unit test) tidak mendukung iframe
// contentDocument/contentWindow. Jika iframe tidak tersedia atau
// contentWindow.getComputedStyle melempar error, kita jatuh kembali ke
// pendekatan lama (elemen off-screen di body halaman).

let iframeDoc: Document | null = null;
let iframeReady = false;

function getIframeDoc(): Document | null {
  if (iframeReady) return iframeDoc;
  iframeReady = true;
  try {
    const iframe = document.createElement("iframe");
    iframe.setAttribute("aria-hidden", "true");
    iframe.style.cssText = "position:absolute;width:0;height:0;border:0;left:-99999px;top:-99999px;";
    document.body.appendChild(iframe);
    const cd = iframe.contentDocument;
    const win = iframe.contentWindow;
    if (!cd || !win) return null;
    // Dokumen segar dan stabil TANPA menyetel src. `src="about:blank"` memicu
    // navigasi yang melepaskan referensi contentDocument di Chrome, sehingga
    // getComputedStyle mengembalikan default yang salah (mis. display jadi
    // "none") dan curate() malah membuang display:none yang sah.
    cd.open();
    cd.write("<!doctype html><html><head></head><body></body></html>");
    cd.close();
    // Sanity check: <div> baru WAJIB computed display:block. Jika iframe tidak
    // me-render dengan benar, nilai default akan salah dan menghapus properti
    // penting seperti display:none. Pada kasus itu iframe dianggap tidak andal
    // dan getDefaultStyles memakai fallback in-page yang pasti benar.
    const probe = cd.createElement("div");
    cd.body.appendChild(probe);
    const ok = win.getComputedStyle(probe).getPropertyValue("display") === "block";
    cd.body.removeChild(probe);
    if (!ok) return null;
    iframeDoc = cd;
  } catch {
    iframeDoc = null;
  }
  return iframeDoc;
}

// Cache default per tag per dokumen sumber (iframe vs in-page).
const defaultCache = new Map<string, Map<string, string>>();

export function getDefaultStyles(tag: string): Map<string, string> {
  const cached = defaultCache.get(tag);
  if (cached) return cached;

  const cd = getIframeDoc();

  let ref: Element;
  let cleanup: (() => void) | null = null;

  if (cd) {
    // Jalur utama: gunakan iframe about:blank (terisolasi dari CSS halaman).
    ref = cd.createElement(tag);
    cd.body.appendChild(ref);
    const cs = cd.defaultView?.getComputedStyle(ref);
    const map = new Map<string, string>();
    if (cs) {
      for (const prop of VISUAL_PROPS) map.set(prop, cs.getPropertyValue(prop));
    }
    cd.body.removeChild(ref);
    defaultCache.set(tag, map);
    return map;
  }

  // Fallback: iframe tidak tersedia (happy-dom / lingkungan tanpa iframe).
  // Gunakan elemen off-screen di body halaman seperti implementasi sebelumnya.
  ref = document.createElement(tag);
  const sandbox = document.createElement("div");
  sandbox.style.cssText = "position:absolute;left:-99999px;top:-99999px;width:auto;height:auto;";
  sandbox.appendChild(ref);
  document.body.appendChild(sandbox);
  cleanup = () => sandbox.remove();

  const cs = getComputedStyle(ref);
  const map = new Map<string, string>();
  for (const prop of VISUAL_PROPS) map.set(prop, cs.getPropertyValue(prop));

  cleanup();
  defaultCache.set(tag, map);
  return map;
}

// Ambil computed style elemen (atau pseudo), saring ke allowlist, buang
// nilai yang sama dengan default tag dan nilai kosong yang tidak bermakna.
// Nilai yang mengandung karakter tidak aman ({, }, <, >) dibuang untuk
// mencegah CSS injection pada output yang dihasilkan.
export function curate(el: Element, pseudo: string | null = null): Record<string, string> {
  const cs = getComputedStyle(el, pseudo ?? undefined);
  const tag = el.tagName.toLowerCase();
  const defaults = getDefaultStyles(tag);
  const out: Record<string, string> = {};

  for (const prop of VISUAL_PROPS) {
    const value = cs.getPropertyValue(prop);
    if (!value) continue;
    if (value === defaults.get(prop)) continue;
    if (EMPTY_VALUES.has(value)) continue;
    // Buang nilai yang dapat memecah blok CSS (CSS injection guard).
    if (UNSAFE_VALUE_RE.test(value)) continue;
    out[prop] = value;
  }
  return out;
}
