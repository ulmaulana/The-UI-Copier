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
const EMPTY_VALUES = new Set(["none", "normal", "auto", "0px", "rgba(0, 0, 0, 0)", "0s"]);

// Cache default per tag. Elemen referensi dibuat off-screen agar mendekati
// nilai user-agent tanpa terlalu terpengaruh CSS halaman.
const defaultCache = new Map<string, Map<string, string>>();

export function getDefaultStyles(tag: string): Map<string, string> {
  const cached = defaultCache.get(tag);
  if (cached) return cached;

  const ref = document.createElement(tag);
  const sandbox = document.createElement("div");
  sandbox.style.cssText = "position:absolute;left:-99999px;top:-99999px;width:auto;height:auto;";
  sandbox.appendChild(ref);
  document.body.appendChild(sandbox);

  const cs = getComputedStyle(ref);
  const map = new Map<string, string>();
  for (const prop of VISUAL_PROPS) map.set(prop, cs.getPropertyValue(prop));

  sandbox.remove();
  defaultCache.set(tag, map);
  return map;
}

// Ambil computed style elemen (atau pseudo), saring ke allowlist, buang
// nilai yang sama dengan default tag dan nilai kosong yang tidak bermakna.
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
    out[prop] = value;
  }
  return out;
}
