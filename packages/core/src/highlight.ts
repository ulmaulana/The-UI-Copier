// Highlighter ringan tanpa dependency. Input selalu di-escape dulu agar
// snippet target tidak pernah dieksekusi (aman dari XSS).
export function escapeHtml(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

const span = (cls: string, text: string): string => `<span class="tok-${cls}">${text}</span>`;

// HTML: warnai komentar, tag, atribut, dan string. Bekerja pada teks yang
// SUDAH di-escape, jadi kita cocokkan &lt; ... &gt; bukan < ... >.
export function highlightHtml(code: string): string {
  let out = escapeHtml(code);
  out = out.replace(/(&lt;!--[\s\S]*?--&gt;)/g, (m) => span("comment", m));
  out = out.replace(/(&lt;\/?)([a-zA-Z][\w-]*)/g, (_m, lt, name) => `${lt}${span("tag", name)}`);
  out = out.replace(/([a-zA-Z-]+)(=)(&quot;[^&]*&quot;)/g, (_m, attr, eq, val) =>
    `${span("attr", attr)}${eq}${span("string", val)}`);
  return out;
}

// CSS: warnai komentar, properti, angka, dan warna hex.
export function highlightCss(code: string): string {
  let out = escapeHtml(code);
  out = out.replace(/(\/\*[\s\S]*?\*\/)/g, (m) => span("comment", m));
  out = out.replace(/([a-z-]+)(\s*:\s*)/gi, (_m, prop, sep) => `${span("prop", prop)}${sep}`);
  out = out.replace(/(#[0-9a-fA-F]{3,8})\b/g, (m) => span("num", m));
  out = out.replace(/\b(-?\d*\.?\d+(px|em|rem|%|deg|s|ms|vh|vw)?)\b/g, (m) => span("num", m));
  return out;
}
