import { curate } from "./props";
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

// Salin seluruh halaman jadi satu HTML self-contained. Style ter-inline
// (computed dari elemen live), URL relatif jadi absolut, script dibuang.
export function extractFullPage(doc: Document = document, baseUrl: string = location.href): string {
  const clone = doc.documentElement.cloneNode(true) as HTMLElement;

  // Inline computed styles SEBELUM script dibuang dari clone agar indeks
  // liveEls dan cloneEls tetap selaras 1:1. Loop sudah skip SCRIPT/STYLE/NOSCRIPT
  // untuk styling, jadi script hanya perlu ada agar panjang array sama.
  const liveEls = [doc.documentElement, ...Array.from(doc.documentElement.querySelectorAll("*"))];
  const cloneEls = [clone, ...Array.from(clone.querySelectorAll("*"))];
  for (let i = 0; i < liveEls.length && i < cloneEls.length; i++) {
    const live = liveEls[i];
    const c = cloneEls[i];
    if (!live || !c) continue;
    if (["SCRIPT", "STYLE", "NOSCRIPT"].includes(live.tagName)) continue;
    const styles = curate(live);
    const decl = Object.entries(styles).map(([k, v]) => `${k}:${v}`).join(";");
    if (decl) c.setAttribute("style", decl);
  }

  // Baru buang script setelah style ter-inline
  for (const s of Array.from(clone.querySelectorAll("script"))) s.remove();

  // Absolutize url() di dalam teks <style> yang tersisa di clone.
  for (const styleEl of Array.from(clone.querySelectorAll("style"))) {
    if (styleEl.textContent) {
      styleEl.textContent = absolutizeCssUrls(styleEl.textContent, baseUrl);
    }
  }

  for (const el of Array.from(clone.querySelectorAll("*"))) fixUrls(el, baseUrl);

  return `<!doctype html>\n${clone.outerHTML}`;
}
