import type { ExtractResult } from "./types";
import { curate } from "./props";
import { toAbsolute, absolutizeSrcset } from "./urls";

const KEEP_ATTRS = ["href", "src", "srcset", "alt", "type", "value", "placeholder", "title", "role"];
const SKIP_TAGS = new Set(["SCRIPT", "STYLE", "NOSCRIPT", "TEMPLATE"]);
const VOID_TAGS = new Set(["area", "base", "br", "col", "embed", "hr", "img", "input", "link", "meta", "param", "source", "track", "wbr"]);
const DEFAULT_MAX_NODES = 400;

function escapeAttr(v: string): string {
  return v.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");
}
function escapeText(v: string): string {
  return v.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

function styleBlock(selector: string, styles: Record<string, string>): string {
  const decls = Object.entries(styles).map(([k, v]) => `  ${k}: ${v};`).join("\n");
  if (!decls) return "";
  return `${selector} {\n${decls}\n}\n`;
}

// Absolutkan nilai atribut URL (src/href/srcset) jika baseUrl tersedia, supaya
// snippet tetap menunjuk aset asli saat ditempel ke file di origin berbeda.
// Tanpa ini, URL relatif seperti "/_next/image?..." pecah saat dibuka lokal.
function resolveAttr(name: string, value: string, baseUrl: string | undefined): string {
  if (!baseUrl) return value;
  if (name === "src" || name === "href") return toAbsolute(value, baseUrl);
  if (name === "srcset") return absolutizeSrcset(value, baseUrl);
  return value;
}

// Bangun snippet HTML + CSS dari subtree. Class asli dibuang, diganti uic-N.
export function buildSnippet(root: Element, opts: { maxNodes?: number; baseUrl?: string } = {}): ExtractResult {
  const maxNodes = opts.maxNodes ?? DEFAULT_MAX_NODES;
  const baseUrl = opts.baseUrl;
  let counter = 0;
  const cssParts: string[] = [];

  function walk(el: Element): string {
    if (SKIP_TAGS.has(el.tagName)) return "";
    if (counter >= maxNodes) return "";

    const cls = `uic-${counter++}`;
    const tag = el.tagName.toLowerCase();

    cssParts.push(styleBlock(`.${cls}`, curate(el)));
    for (const pseudo of ["::before", "::after"] as const) {
      const ps = curate(el, pseudo);
      if (ps.content && ps.content !== "none" && ps.content !== "normal") {
        cssParts.push(styleBlock(`.${cls}${pseudo}`, ps));
      }
    }

    const attrs = [`class="${cls}"`];
    for (const name of KEEP_ATTRS) {
      const raw = el.getAttribute(name);
      if (raw != null) attrs.push(`${name}="${escapeAttr(resolveAttr(name, raw, baseUrl))}"`);
    }

    let inner = "";
    for (const node of Array.from(el.childNodes)) {
      if (node.nodeType === Node.TEXT_NODE) {
        inner += escapeText(node.textContent ?? "");
      } else if (node.nodeType === Node.ELEMENT_NODE) {
        inner += walk(node as Element);
      }
    }

    if (VOID_TAGS.has(tag)) return `<${tag} ${attrs.join(" ")}>`;
    return `<${tag} ${attrs.join(" ")}>${inner}</${tag}>`;
  }

  const html = walk(root);
  const css = cssParts.filter(Boolean).join("\n");
  return { html, css };
}

// Bungkus snippet jadi dokumen HTML lengkap yang otomatis menautkan file CSS
// eksternal (default "styles.css"), supaya pasangan index.html + styles.css
// langsung terhubung tanpa perlu menambah <link> manual.
export function wrapDocument(bodyHtml: string, cssHref = "styles.css"): string {
  return [
    "<!doctype html>",
    '<html lang="id">',
    "<head>",
    '  <meta charset="utf-8">',
    '  <meta name="viewport" content="width=device-width, initial-scale=1">',
    `  <link rel="stylesheet" href="${cssHref}">`,
    "</head>",
    "<body>",
    bodyHtml,
    "</body>",
    "</html>",
    "",
  ].join("\n");
}
