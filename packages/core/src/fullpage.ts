import { toAbsolute, absolutizeSrcset, absolutizeCssUrls } from "./urls";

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

// Salin seluruh halaman jadi satu HTML self-contained dengan MEMPERTAHANKAN CSS
// asli halaman (jauh lebih presisi daripada inline computed style). Tiap
// <style>/<link rel=stylesheet> yang bisa dibaca diganti DI TEMPAT dengan
// <style> berisi aturan aslinya, sehingga urutan cascade terjaga dan halaman
// tetap bergaya saat offline. Stylesheet lintas-origin dibiarkan sebagai <link>
// yang URL-nya diabsolutkan (tetap dimuat browser saat online). Class asli
// dipertahankan; URL aset relatif jadi absolut; script dibuang.
export function extractFullPage(doc: Document = document, baseUrl: string = location.href): string {
  const clone = doc.documentElement.cloneNode(true) as HTMLElement;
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
      styleTag.textContent = absolutizeCssUrls(css, baseUrl);
      cloneNode.replaceWith(styleTag);
    } else if (cloneNode.tagName === "STYLE" && cloneNode.textContent) {
      // Tidak terbaca lewat .sheet (mis. lingkungan tanpa CSSOM penuh):
      // setidaknya absolutkan url() pada teks <style> aslinya.
      cloneNode.textContent = absolutizeCssUrls(cloneNode.textContent, baseUrl);
    }
    // <link> lintas-origin dibiarkan; href-nya diabsolutkan di bawah.
  }

  for (const el of Array.from(clone.querySelectorAll("*"))) fixUrls(el, baseUrl);

  return `<!doctype html>\n${clone.outerHTML}`;
}
