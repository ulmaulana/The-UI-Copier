# UI Copier (Fase 1-5) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a Chrome MV3 browser extension (WXT + TypeScript) that copies any rendered UI into clean, ready-to-use HTML + CSS via `getComputedStyle`, with Pick Element and Full Page features, an output side panel, syntax highlighting, and copy history.

**Architecture:** pnpm-workspaces monorepo. `packages/core` holds the pure, tested extraction engine (no `chrome.*`). `apps/extension` is the WXT app: content script (picker + orchestration), side panel (output UI), service worker (opens panel). They talk via message passing.

**Tech Stack:** WXT, TypeScript (strict), vanilla DOM API, vitest + happy-dom for unit tests, pnpm 10, Node 22.

## Global Constraints

(Every task implicitly includes these. Verbatim from CLAUDE.md / spec.)

- Monorepo pnpm workspaces is MANDATORY. Pure reusable functions go in `packages/core`; `chrome.*`/DOM-event glue goes in `apps/extension`. Never mix the two in one file.
- TypeScript strict. Message types defined explicitly in `apps/extension/lib/messages.ts`.
- NO em dash character ("—") anywhere in output, including comments and UI text. Use a regular hyphen.
- Comments and UI text may be Bahasa Indonesia. Variable/function names stay English.
- Read the RENDERED DOM via `getComputedStyle` only. Never read page source. No backend, no LLM for copy.
- Do not dump all computed style. Curate via `VISUAL_PROPS` allowlist, then drop values equal to the tag default.
- Wrap every `sheet.cssRules` / cross-origin stylesheet access in try/catch and skip on failure.
- Content script re-injection guard: `window.__uiCopierInjected`.
- Avoid heavy dependencies. Core extraction uses built-in DOM API only. Syntax highlighting is a custom dependency-free function.
- Node 22, pnpm 10. Extension is Chrome, Manifest V3.

---

## File Structure

```
ui-copier/
  pnpm-workspace.yaml
  package.json                       # root scripts delegate via pnpm --filter
  tsconfig.base.json
  packages/
    config/package.json              # @ui-copier/config (holds tsconfig.base reference)
    core/
      package.json                   # @ui-copier/core
      tsconfig.json
      vitest.config.ts
      src/
        index.ts                     # barrel: re-exports public API
        types.ts                     # ExtractResult, PageResult
        props.ts                     # VISUAL_PROPS, getDefaultStyles, curate
        serialize.ts                 # buildSnippet
        extract.ts                   # extractElement, collectKeyframes
        urls.ts                      # toAbsolute, absolutizeSrcset, absolutizeCssUrls
        fullpage.ts                  # extractFullPage
        highlight.ts                 # escapeHtml, highlightHtml, highlightCss
      test/
        props.test.ts  serialize.test.ts  extract.test.ts
        urls.test.ts  fullpage.test.ts  highlight.test.ts
  apps/
    extension/
      package.json                   # @ui-copier/extension (deps: wxt, @ui-copier/core)
      tsconfig.json
      wxt.config.ts
      entrypoints/
        background.ts
        content.ts
        sidepanel/index.html  main.ts  style.css
      lib/
        messages.ts                  # PanelToContent, ContentToPanel, type guards
        picker.ts                    # startPicker, stopPicker
        history.ts                   # saveEntry, loadHistory, clearHistory
```

---

# Milestone M1: Monorepo scaffold + side panel opens

## Task 1.1: Root monorepo scaffold

**Files:**
- Create: `pnpm-workspace.yaml`, `package.json`, `tsconfig.base.json`, `packages/config/package.json`

**Interfaces:**
- Produces: workspace root with scripts `dev`, `build`, `zip`, `test` delegating to `@ui-copier/extension` / `@ui-copier/core`.

- [ ] **Step 1: Create `pnpm-workspace.yaml`**

```yaml
packages:
  - "apps/*"
  - "packages/*"
```

- [ ] **Step 2: Create root `package.json`**

```json
{
  "name": "ui-copier",
  "private": true,
  "version": "0.1.0",
  "type": "module",
  "scripts": {
    "dev": "pnpm --filter @ui-copier/extension dev",
    "build": "pnpm --filter @ui-copier/extension build",
    "zip": "pnpm --filter @ui-copier/extension zip",
    "test": "pnpm --filter @ui-copier/core test",
    "typecheck": "pnpm -r --if-present typecheck"
  },
  "devDependencies": {
    "typescript": "^5.6.0"
  }
}
```

- [ ] **Step 3: Create `tsconfig.base.json`**

```json
{
  "compilerOptions": {
    "target": "ES2022",
    "module": "ESNext",
    "moduleResolution": "Bundler",
    "strict": true,
    "noUncheckedIndexedAccess": true,
    "esModuleInterop": true,
    "skipLibCheck": true,
    "forceConsistentCasingInFileNames": true,
    "lib": ["ES2022", "DOM", "DOM.Iterable"]
  }
}
```

- [ ] **Step 4: Create `packages/config/package.json`**

```json
{
  "name": "@ui-copier/config",
  "version": "0.1.0",
  "private": true,
  "files": ["tsconfig.base.json"]
}
```

- [ ] **Step 5: Commit**

```bash
git add pnpm-workspace.yaml package.json tsconfig.base.json packages/config
git commit -m "chore: scaffold pnpm-workspaces monorepo root"
```

## Task 1.2: `packages/core` skeleton + vitest

**Files:**
- Create: `packages/core/package.json`, `packages/core/tsconfig.json`, `packages/core/vitest.config.ts`, `packages/core/src/index.ts`, `packages/core/src/types.ts`, `packages/core/test/smoke.test.ts`

**Interfaces:**
- Produces: `@ui-copier/core` package with `exports` pointing at `./src/index.ts` (consumed by the extension via Vite source transpile). Public type `ExtractResult`.

- [ ] **Step 1: Create `packages/core/package.json`**

```json
{
  "name": "@ui-copier/core",
  "version": "0.1.0",
  "private": true,
  "type": "module",
  "main": "./src/index.ts",
  "module": "./src/index.ts",
  "types": "./src/index.ts",
  "exports": { ".": "./src/index.ts" },
  "scripts": {
    "test": "vitest run",
    "test:watch": "vitest",
    "typecheck": "tsc --noEmit"
  },
  "devDependencies": {
    "vitest": "^2.1.0",
    "happy-dom": "^15.0.0",
    "typescript": "^5.6.0"
  }
}
```

- [ ] **Step 2: Create `packages/core/tsconfig.json`**

```json
{
  "extends": "../../tsconfig.base.json",
  "compilerOptions": { "types": ["vitest/globals"] },
  "include": ["src", "test"]
}
```

- [ ] **Step 3: Create `packages/core/vitest.config.ts`**

```ts
import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    environment: "happy-dom",
    globals: true,
  },
});
```

- [ ] **Step 4: Create `packages/core/src/types.ts`**

```ts
// Hasil ekstraksi satu elemen atau subtree: HTML bersih + CSS terkurasi.
export interface ExtractResult {
  html: string;
  css: string;
}

// Hasil ekstraksi seluruh halaman: satu dokumen HTML self-contained.
export interface PageResult {
  html: string;
}
```

- [ ] **Step 5: Create `packages/core/src/index.ts`**

```ts
export type { ExtractResult, PageResult } from "./types";
```

- [ ] **Step 6: Create `packages/core/test/smoke.test.ts`**

```ts
import { describe, it, expect } from "vitest";
import type { ExtractResult } from "../src/index";

describe("core smoke", () => {
  it("happy-dom provides a document", () => {
    const el = document.createElement("div");
    expect(el.tagName).toBe("DIV");
  });

  it("ExtractResult shape is usable", () => {
    const r: ExtractResult = { html: "<div></div>", css: "" };
    expect(r.html).toContain("div");
  });
});
```

- [ ] **Step 7: Install + run tests**

Run: `pnpm install` then `pnpm --filter @ui-copier/core test`
Expected: 2 passing tests.

- [ ] **Step 8: Commit**

```bash
git add packages/core pnpm-lock.yaml
git commit -m "chore: scaffold @ui-copier/core with vitest + happy-dom"
```

## Task 1.3: `apps/extension` WXT scaffold + side panel opens

**Files:**
- Create: `apps/extension/package.json`, `apps/extension/tsconfig.json`, `apps/extension/wxt.config.ts`, `apps/extension/entrypoints/background.ts`, `apps/extension/entrypoints/sidepanel/index.html`, `apps/extension/entrypoints/sidepanel/main.ts`, `apps/extension/entrypoints/sidepanel/style.css`

**Interfaces:**
- Consumes: `@ui-copier/core` (workspace dep).
- Produces: working extension where clicking the toolbar icon opens the side panel.

- [ ] **Step 1: Create `apps/extension/package.json`**

```json
{
  "name": "@ui-copier/extension",
  "version": "0.1.0",
  "private": true,
  "type": "module",
  "scripts": {
    "dev": "wxt",
    "build": "wxt build",
    "zip": "wxt zip",
    "postinstall": "wxt prepare",
    "typecheck": "tsc --noEmit"
  },
  "dependencies": {
    "@ui-copier/core": "workspace:*"
  },
  "devDependencies": {
    "wxt": "^0.19.0",
    "typescript": "^5.6.0"
  }
}
```

- [ ] **Step 2: Create `apps/extension/tsconfig.json`**

```json
{
  "extends": "../../tsconfig.base.json",
  "include": ["."],
  "compilerOptions": {
    "types": ["wxt/browser", "chrome"]
  }
}
```

Note: WXT generates its own `.wxt/tsconfig.json`. After the first `wxt prepare`, prefer `"extends": "./.wxt/tsconfig.json"` if path aliases (`@/`) are needed for editor/typecheck.

- [ ] **Step 3: Create `apps/extension/wxt.config.ts`**

```ts
import { defineConfig } from "wxt";

export default defineConfig({
  manifest: {
    name: "UI Copier",
    description: "Salin UI website jadi HTML + CSS bersih.",
    permissions: ["sidePanel", "scripting", "storage", "activeTab"],
    host_permissions: ["<all_urls>"],
    action: {},
    side_panel: { default_path: "sidepanel.html" },
  },
});
```

- [ ] **Step 4: Create `apps/extension/entrypoints/background.ts`**

```ts
export default defineBackground(() => {
  // Buka side panel saat ikon toolbar diklik.
  chrome.sidePanel
    .setPanelBehavior({ openPanelOnActionClick: true })
    .catch((err) => console.error("[ui-copier] setPanelBehavior gagal:", err));
});
```

- [ ] **Step 5: Create `apps/extension/entrypoints/sidepanel/index.html`**

```html
<!doctype html>
<html lang="id">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>UI Copier</title>
    <link rel="stylesheet" href="./style.css" />
  </head>
  <body>
    <main id="app">
      <h1>UI Copier</h1>
      <p id="status">Siap.</p>
    </main>
    <script type="module" src="./main.ts"></script>
  </body>
</html>
```

- [ ] **Step 6: Create `apps/extension/entrypoints/sidepanel/main.ts`**

```ts
// Bootstrap minimal: pastikan panel termuat.
const status = document.getElementById("status");
if (status) status.textContent = "Side panel siap.";
```

- [ ] **Step 7: Create `apps/extension/entrypoints/sidepanel/style.css`**

```css
:root { color-scheme: light dark; font-family: system-ui, sans-serif; }
body { margin: 0; padding: 12px; }
h1 { font-size: 16px; margin: 0 0 8px; }
#status { font-size: 12px; opacity: 0.7; }
```

- [ ] **Step 8: Install and run dev**

Run: `pnpm install` then `pnpm dev`
Expected: WXT builds and opens Chrome with the extension loaded. Clicking the UI Copier toolbar icon opens the side panel showing "Side panel siap."

- [ ] **Step 9: Build to verify production path**

Run: `pnpm build`
Expected: build completes with no errors, output in `apps/extension/.output`.

- [ ] **Step 10: Commit**

```bash
git add apps/extension pnpm-lock.yaml
git commit -m "feat: WXT extension scaffold, side panel opens on icon click"
```

---

# Milestone M2: Pick Element (core engine + picker + content wiring)

## Task 2.1: `props.ts` (VISUAL_PROPS + default detection + curate)

**Files:**
- Create: `packages/core/src/props.ts`, `packages/core/test/props.test.ts`
- Modify: `packages/core/src/index.ts` (export curate, VISUAL_PROPS)

**Interfaces:**
- Produces:
  - `VISUAL_PROPS: readonly string[]`
  - `getDefaultStyles(tag: string): Map<string, string>` (cached per tag)
  - `curate(el: Element, pseudo?: string | null): Record<string, string>`

- [ ] **Step 1: Write failing test `packages/core/test/props.test.ts`**

```ts
import { describe, it, expect } from "vitest";
import { curate, VISUAL_PROPS } from "../src/props";

describe("props.curate", () => {
  it("keeps non-default visual properties", () => {
    const el = document.createElement("div");
    el.style.color = "rgb(255, 0, 0)";
    el.style.display = "flex";
    document.body.appendChild(el);
    const out = curate(el);
    expect(out.color).toBe("rgb(255, 0, 0)");
    expect(out.display).toBe("flex");
  });

  it("drops a property equal to the tag default (display:block on div)", () => {
    const el = document.createElement("div");
    document.body.appendChild(el);
    const out = curate(el);
    expect(out.display).toBeUndefined();
  });

  it("only emits allowlisted properties", () => {
    const el = document.createElement("div");
    el.style.color = "rgb(1, 2, 3)";
    document.body.appendChild(el);
    const out = curate(el);
    for (const key of Object.keys(out)) {
      expect(VISUAL_PROPS).toContain(key);
    }
  });
});
```

- [ ] **Step 2: Run, verify it fails**

Run: `pnpm --filter @ui-copier/core test`
Expected: FAIL (cannot import `../src/props`).

- [ ] **Step 3: Implement `packages/core/src/props.ts`**

```ts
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
```

- [ ] **Step 4: Export from `index.ts`**

```ts
export type { ExtractResult, PageResult } from "./types";
export { VISUAL_PROPS, getDefaultStyles, curate } from "./props";
```

- [ ] **Step 5: Run tests, verify pass**

Run: `pnpm --filter @ui-copier/core test`
Expected: props tests PASS.

- [ ] **Step 6: Commit**

```bash
git add packages/core/src/props.ts packages/core/test/props.test.ts packages/core/src/index.ts
git commit -m "feat(core): curated computed-style extraction with per-tag default removal"
```

## Task 2.2: `serialize.ts` (subtree -> {html, css} with uic-N classes)

**Files:**
- Create: `packages/core/src/serialize.ts`, `packages/core/test/serialize.test.ts`
- Modify: `packages/core/src/index.ts`

**Interfaces:**
- Consumes: `curate` from props.
- Produces:
  - `buildSnippet(root: Element, opts?: { maxNodes?: number }): ExtractResult`
  - Each element gets class `uic-{n}`. CSS block per node: `.uic-n { prop: value; }`. Pseudo rules appended as `.uic-n::before { ... }`.

- [ ] **Step 1: Write failing test `packages/core/test/serialize.test.ts`**

```ts
import { describe, it, expect } from "vitest";
import { buildSnippet } from "../src/serialize";

describe("serialize.buildSnippet", () => {
  it("assigns uic-N classes and strips original class/id", () => {
    const root = document.createElement("button");
    root.className = "random-hash-x";
    root.id = "foo";
    root.textContent = "Klik";
    document.body.appendChild(root);

    const { html, css } = buildSnippet(root);
    expect(html).toContain('class="uic-0"');
    expect(html).not.toContain("random-hash-x");
    expect(html).not.toContain('id="foo"');
    expect(html).toContain("Klik");
    expect(css).toContain(".uic-0");
  });

  it("includes children with their own classes", () => {
    const root = document.createElement("div");
    const span = document.createElement("span");
    span.textContent = "x";
    root.appendChild(span);
    document.body.appendChild(root);

    const { html } = buildSnippet(root);
    expect(html).toContain('class="uic-0"');
    expect(html).toContain('class="uic-1"');
  });

  it("keeps useful attributes (href)", () => {
    const root = document.createElement("a");
    root.setAttribute("href", "https://example.com");
    document.body.appendChild(root);
    const { html } = buildSnippet(root);
    expect(html).toContain('href="https://example.com"');
  });
});
```

- [ ] **Step 2: Run, verify fail**

Run: `pnpm --filter @ui-copier/core test serialize`
Expected: FAIL (cannot import serialize).

- [ ] **Step 3: Implement `packages/core/src/serialize.ts`**

```ts
import type { ExtractResult } from "./types";
import { curate } from "./props";

const KEEP_ATTRS = ["href", "src", "srcset", "alt", "type", "value", "placeholder", "title", "role"];
const SKIP_TAGS = new Set(["SCRIPT", "STYLE", "NOSCRIPT", "TEMPLATE"]);
const VOID_TAGS = new Set(["img", "input", "br", "hr"]);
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

// Bangun snippet HTML + CSS dari subtree. Class asli dibuang, diganti uic-N.
export function buildSnippet(root: Element, opts: { maxNodes?: number } = {}): ExtractResult {
  const maxNodes = opts.maxNodes ?? DEFAULT_MAX_NODES;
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
      const v = el.getAttribute(name);
      if (v != null) attrs.push(`${name}="${escapeAttr(v)}"`);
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
```

- [ ] **Step 4: Export from `index.ts`**

```ts
export { buildSnippet } from "./serialize";
```

- [ ] **Step 5: Run tests, verify pass**

Run: `pnpm --filter @ui-copier/core test`
Expected: serialize tests PASS.

- [ ] **Step 6: Commit**

```bash
git add packages/core/src/serialize.ts packages/core/test/serialize.test.ts packages/core/src/index.ts
git commit -m "feat(core): serialize subtree to clean HTML + scoped CSS"
```

## Task 2.3: `extract.ts` (keyframes + pseudo orchestration)

**Files:**
- Create: `packages/core/src/extract.ts`, `packages/core/test/extract.test.ts`
- Modify: `packages/core/src/index.ts`

**Interfaces:**
- Consumes: `buildSnippet`.
- Produces:
  - `collectKeyframes(root: Element): string` (concatenated `@keyframes` used by subtree, cross-origin safe)
  - `extractElement(el: Element): ExtractResult` (buildSnippet + keyframes merged into css)

- [ ] **Step 1: Write failing test `packages/core/test/extract.test.ts`**

```ts
import { describe, it, expect } from "vitest";
import { extractElement } from "../src/extract";

describe("extract.extractElement", () => {
  it("returns html + css for a simple element", () => {
    const el = document.createElement("div");
    el.style.color = "rgb(0, 128, 0)";
    el.textContent = "hi";
    document.body.appendChild(el);
    const { html, css } = extractElement(el);
    expect(html).toContain("uic-0");
    expect(css).toContain("color: rgb(0, 128, 0)");
  });

  it("does not throw when stylesheets are inaccessible", () => {
    const el = document.createElement("div");
    document.body.appendChild(el);
    expect(() => extractElement(el)).not.toThrow();
  });
});
```

- [ ] **Step 2: Run, verify fail**

Run: `pnpm --filter @ui-copier/core test extract`
Expected: FAIL.

- [ ] **Step 3: Implement `packages/core/src/extract.ts`**

```ts
import type { ExtractResult } from "./types";
import { buildSnippet } from "./serialize";

// Kumpulkan nama animasi yang dipakai subtree (dari computed animation-name).
function usedAnimationNames(root: Element): Set<string> {
  const names = new Set<string>();
  const all = [root, ...Array.from(root.querySelectorAll("*"))];
  for (const el of all) {
    const name = getComputedStyle(el).animationName;
    if (name && name !== "none") {
      for (const n of name.split(",")) names.add(n.trim());
    }
  }
  return names;
}

// Telusuri document.styleSheets, ambil @keyframes yang namanya terpakai.
// Akses cssRules lintas-origin melempar SecurityError: bungkus try/catch.
export function collectKeyframes(root: Element): string {
  const names = usedAnimationNames(root);
  if (names.size === 0) return "";
  const blocks: string[] = [];

  for (const sheet of Array.from(document.styleSheets)) {
    let rules: CSSRuleList | undefined;
    try {
      rules = sheet.cssRules;
    } catch {
      continue; // stylesheet lintas-origin, lewati diam-diam
    }
    if (!rules) continue;
    for (const rule of Array.from(rules)) {
      if (rule.type === CSSRule.KEYFRAMES_RULE) {
        const kf = rule as CSSKeyframesRule;
        if (names.has(kf.name)) blocks.push(kf.cssText);
      }
    }
  }
  return blocks.join("\n");
}

export function extractElement(el: Element): ExtractResult {
  const { html, css } = buildSnippet(el);
  const keyframes = collectKeyframes(el);
  return { html, css: keyframes ? `${css}\n${keyframes}` : css };
}
```

- [ ] **Step 4: Export from `index.ts`**

```ts
export { extractElement, collectKeyframes } from "./extract";
```

- [ ] **Step 5: Run tests, verify pass**

Run: `pnpm --filter @ui-copier/core test`
Expected: all core tests PASS.

- [ ] **Step 6: Commit**

```bash
git add packages/core/src/extract.ts packages/core/test/extract.test.ts packages/core/src/index.ts
git commit -m "feat(core): extractElement with cross-origin-safe keyframe collection"
```

## Task 2.4: `messages.ts` (extension IPC types)

**Files:**
- Create: `apps/extension/lib/messages.ts`

**Interfaces:**
- Produces:
  - `type PanelToContent = { type: "START_PICKER" } | { type: "CANCEL_PICKER" } | { type: "COPY_FULLPAGE" }`
  - `type ContentToPanel = { type: "PICK_RESULT"; html: string; css: string } | { type: "FULLPAGE_RESULT"; html: string } | { type: "PICKER_CANCELLED" } | { type: "ERROR"; reason: string }`
  - `isPanelToContent(x: unknown): x is PanelToContent`

- [ ] **Step 1: Create `apps/extension/lib/messages.ts`**

```ts
// Kontrak pesan antar-script. Discriminated union, bertipe eksplisit.
export type PanelToContent =
  | { type: "START_PICKER" }
  | { type: "CANCEL_PICKER" }
  | { type: "COPY_FULLPAGE" };

export type ContentToPanel =
  | { type: "PICK_RESULT"; html: string; css: string }
  | { type: "FULLPAGE_RESULT"; html: string }
  | { type: "PICKER_CANCELLED" }
  | { type: "ERROR"; reason: string };

const PANEL_TYPES = new Set(["START_PICKER", "CANCEL_PICKER", "COPY_FULLPAGE"]);

export function isPanelToContent(x: unknown): x is PanelToContent {
  return typeof x === "object" && x !== null && PANEL_TYPES.has((x as { type?: string }).type ?? "");
}
```

- [ ] **Step 2: Typecheck**

Run: `pnpm --filter @ui-copier/extension typecheck`
Expected: no errors (run after `wxt prepare` has generated types at least once).

- [ ] **Step 3: Commit**

```bash
git add apps/extension/lib/messages.ts
git commit -m "feat(ext): message contract types between panel and content script"
```

## Task 2.5: `picker.ts` (overlay highlight + events)

**Files:**
- Create: `apps/extension/lib/picker.ts`

**Interfaces:**
- Produces:
  - `startPicker(onPick: (el: Element) => void, onCancel: () => void): void`
  - `stopPicker(): void`

- [ ] **Step 1: Create `apps/extension/lib/picker.ts`**

```ts
// Overlay highlight + penanganan event picker. Hanya logika DOM event,
// tidak ada chrome.* di sini.
let overlay: HTMLDivElement | null = null;
let onPickCb: ((el: Element) => void) | null = null;
let onCancelCb: (() => void) | null = null;
let current: Element | null = null;

function ensureOverlay(): HTMLDivElement {
  if (overlay) return overlay;
  const el = document.createElement("div");
  el.style.cssText = [
    "position:fixed", "pointer-events:none", "z-index:2147483647",
    "border:2px solid #2d78dc", "background:rgba(45,120,220,0.15)",
    "border-radius:2px", "transition:all 40ms ease", "box-sizing:border-box",
  ].join(";");
  document.documentElement.appendChild(el);
  overlay = el;
  return el;
}

function moveOverlayTo(el: Element): void {
  const r = el.getBoundingClientRect();
  const o = ensureOverlay();
  o.style.top = `${r.top}px`;
  o.style.left = `${r.left}px`;
  o.style.width = `${r.width}px`;
  o.style.height = `${r.height}px`;
}

function onMouseMove(e: MouseEvent): void {
  const target = e.target as Element | null;
  if (!target || target === overlay) return;
  current = target;
  moveOverlayTo(target);
}

function onClick(e: MouseEvent): void {
  e.preventDefault();
  e.stopPropagation();
  const target = current ?? (e.target as Element);
  const cb = onPickCb;
  stopPicker();
  if (target && cb) cb(target);
}

function onKeyDown(e: KeyboardEvent): void {
  if (e.key === "Escape") {
    const cb = onCancelCb;
    stopPicker();
    cb?.();
  }
}

export function startPicker(onPick: (el: Element) => void, onCancel: () => void): void {
  stopPicker();
  onPickCb = onPick;
  onCancelCb = onCancel;
  ensureOverlay();
  document.addEventListener("mousemove", onMouseMove, true);
  document.addEventListener("click", onClick, true);
  document.addEventListener("keydown", onKeyDown, true);
}

export function stopPicker(): void {
  document.removeEventListener("mousemove", onMouseMove, true);
  document.removeEventListener("click", onClick, true);
  document.removeEventListener("keydown", onKeyDown, true);
  overlay?.remove();
  overlay = null;
  current = null;
  onPickCb = null;
  onCancelCb = null;
}
```

- [ ] **Step 2: Commit**

```bash
git add apps/extension/lib/picker.ts
git commit -m "feat(ext): picker overlay with hover highlight, click select, Esc cancel"
```

## Task 2.6: `content.ts` (guard + message router + orchestration)

**Files:**
- Create: `apps/extension/entrypoints/content.ts`

**Interfaces:**
- Consumes: `startPicker`/`stopPicker`, `extractElement` (core), message types.
- Produces: content script that, on `START_PICKER`, runs the picker, extracts on click, and sends `PICK_RESULT` to the panel.

- [ ] **Step 1: Create `apps/extension/entrypoints/content.ts`**

```ts
import { extractElement } from "@ui-copier/core";
import { startPicker, stopPicker } from "@/lib/picker";
import { isPanelToContent, type ContentToPanel } from "@/lib/messages";

export default defineContentScript({
  matches: ["<all_urls>"],
  main() {
    // Guard re-injeksi: jangan pasang listener dua kali.
    const w = window as unknown as { __uiCopierInjected?: boolean };
    if (w.__uiCopierInjected) return;
    w.__uiCopierInjected = true;

    function send(msg: ContentToPanel): void {
      chrome.runtime.sendMessage(msg).catch(() => { /* panel mungkin tertutup */ });
    }

    chrome.runtime.onMessage.addListener((message: unknown) => {
      if (!isPanelToContent(message)) return;
      if (message.type === "START_PICKER") {
        startPicker(
          (el) => {
            try {
              const { html, css } = extractElement(el);
              send({ type: "PICK_RESULT", html, css });
            } catch (err) {
              send({ type: "ERROR", reason: String(err) });
            }
          },
          () => send({ type: "PICKER_CANCELLED" }),
        );
      } else if (message.type === "CANCEL_PICKER") {
        stopPicker();
      }
      // COPY_FULLPAGE ditangani di M4.
    });
  },
});
```

- [ ] **Step 2: Manual verification**

Run: `pnpm dev`. Open a normal site. Confirm the content script loads without error and does not double-inject on SPA navigation (check the page console).

- [ ] **Step 3: Commit**

```bash
git add apps/extension/entrypoints/content.ts
git commit -m "feat(ext): content script picker orchestration + re-injection guard"
```

---

# Milestone M3: Output panel + copy + error handling

## Task 3.1: Side panel UI (buttons, output, copy)

**Files:**
- Modify: `apps/extension/entrypoints/sidepanel/index.html`, `main.ts`, `style.css`

**Interfaces:**
- Consumes: message types; sends `START_PICKER` to the active tab; listens for `PICK_RESULT`.
- Produces: UI with "Pilih elemen" button, HTML and CSS output areas each with a Copy button, and a status line. Exposes a `renderOutput(html, css)` function reused in later tasks.

- [ ] **Step 1: Replace `index.html` body**

```html
<main id="app">
  <h1>UI Copier</h1>
  <div class="actions">
    <button id="pick">Pilih elemen</button>
    <button id="fullpage">Copy seluruh halaman</button>
  </div>
  <p id="status">Siap.</p>
  <section class="output">
    <header><span>HTML</span><button class="copy" data-target="html-out">Copy</button></header>
    <pre id="html-out"><code></code></pre>
  </section>
  <section class="output">
    <header><span>CSS</span><button class="copy" data-target="css-out">Copy</button></header>
    <pre id="css-out"><code></code></pre>
  </section>
</main>
```

- [ ] **Step 2: Implement `main.ts`**

```ts
import { type ContentToPanel, type PanelToContent } from "@/lib/messages";

const statusEl = document.getElementById("status")!;
const htmlOut = document.querySelector("#html-out code")!;
const cssOut = document.querySelector("#css-out code")!;

function setStatus(text: string): void { statusEl.textContent = text; }

// Render hasil ke area output. Di M5 fungsi ini memanggil highlighter.
function renderOutput(html: string, css: string): void {
  htmlOut.textContent = html;
  cssOut.textContent = css;
}

async function activeTabId(): Promise<number | undefined> {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  return tab?.id;
}

async function sendToContent(msg: PanelToContent): Promise<void> {
  const id = await activeTabId();
  if (id == null) { setStatus("Tidak ada tab aktif."); return; }
  try {
    await chrome.tabs.sendMessage(id, msg);
  } catch {
    setStatus("Tidak bisa menghubungi halaman. Muat ulang halaman lalu coba lagi.");
  }
}

document.getElementById("pick")!.addEventListener("click", () => {
  setStatus("Arahkan ke elemen lalu klik. Esc untuk batal.");
  void sendToContent({ type: "START_PICKER" });
});

chrome.runtime.onMessage.addListener((message: ContentToPanel) => {
  if (message.type === "PICK_RESULT") {
    renderOutput(message.html, message.css);
    setStatus("Elemen tersalin. Klik Copy untuk menyalin.");
  } else if (message.type === "PICKER_CANCELLED") {
    setStatus("Dibatalkan.");
  } else if (message.type === "ERROR") {
    setStatus(`Gagal: ${message.reason}`);
  }
});

for (const btn of Array.from(document.querySelectorAll<HTMLButtonElement>(".copy"))) {
  btn.addEventListener("click", async () => {
    const target = document.getElementById(btn.dataset.target!)!;
    try {
      await navigator.clipboard.writeText(target.textContent ?? "");
      btn.textContent = "Tersalin";
      setTimeout(() => (btn.textContent = "Copy"), 1200);
    } catch {
      setStatus("Clipboard ditolak. Pilih teks dan salin manual.");
    }
  });
}
```

- [ ] **Step 3: Extend `style.css`**

```css
.actions { display: flex; gap: 8px; margin-bottom: 8px; }
button { font: inherit; padding: 6px 10px; border-radius: 6px; border: 1px solid #8884; cursor: pointer; }
.output { margin-top: 12px; border: 1px solid #8884; border-radius: 8px; overflow: hidden; }
.output header { display: flex; justify-content: space-between; align-items: center; padding: 6px 8px; background: #8881; font-size: 12px; }
.output pre { margin: 0; padding: 8px; overflow: auto; max-height: 220px; font-size: 12px; }
.copy { padding: 2px 8px; font-size: 11px; }
```

- [ ] **Step 4: Manual verification**

Run: `pnpm dev`. Open a site, open the panel, click "Pilih elemen", hover (highlight follows), click a button/card. HTML and CSS appear. Click Copy, paste into an empty `.html` file, confirm it renders similar.

- [ ] **Step 5: Commit**

```bash
git add apps/extension/entrypoints/sidepanel
git commit -m "feat(ext): output panel with pick action, HTML/CSS areas, copy buttons"
```

## Task 3.2: Restricted-page handling

**Files:**
- Modify: `apps/extension/entrypoints/sidepanel/main.ts`

**Interfaces:**
- Produces: `isRestrictedUrl(url: string | undefined): boolean`; disables action buttons with a clear message on restricted pages.

- [ ] **Step 1: Add restricted-page guard to `main.ts`**

```ts
function isRestrictedUrl(url: string | undefined): boolean {
  if (!url) return true;
  return /^(chrome|edge|about|chrome-extension|devtools):/.test(url)
    || url.startsWith("https://chromewebstore.google.com")
    || url.startsWith("https://chrome.google.com/webstore");
}

async function refreshAvailability(): Promise<void> {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  const restricted = isRestrictedUrl(tab?.url);
  for (const id of ["pick", "fullpage"]) {
    (document.getElementById(id) as HTMLButtonElement).disabled = restricted;
  }
  if (restricted) setStatus("Halaman ini tidak bisa diakses extension. Buka website biasa.");
}

void refreshAvailability();
chrome.tabs.onActivated.addListener(() => void refreshAvailability());
```

- [ ] **Step 2: Manual verification**

Open the panel on a `chrome://extensions` tab: buttons disabled, clear message. Switch to a normal site: buttons enabled.

- [ ] **Step 3: Commit**

```bash
git add apps/extension/entrypoints/sidepanel/main.ts
git commit -m "feat(ext): detect restricted pages and disable actions gracefully"
```

---

# Milestone M4: Full Page

## Task 4.1: `urls.ts` (relative -> absolute)

**Files:**
- Create: `packages/core/src/urls.ts`, `packages/core/test/urls.test.ts`
- Modify: `packages/core/src/index.ts`

**Interfaces:**
- Produces:
  - `toAbsolute(url: string, base: string): string`
  - `absolutizeSrcset(srcset: string, base: string): string`
  - `absolutizeCssUrls(cssText: string, base: string): string`

- [ ] **Step 1: Write failing test `packages/core/test/urls.test.ts`**

```ts
import { describe, it, expect } from "vitest";
import { toAbsolute, absolutizeSrcset, absolutizeCssUrls } from "../src/urls";

const BASE = "https://example.com/dir/page.html";

describe("urls", () => {
  it("resolves relative to absolute", () => {
    expect(toAbsolute("/a.png", BASE)).toBe("https://example.com/a.png");
    expect(toAbsolute("img.png", BASE)).toBe("https://example.com/dir/img.png");
  });
  it("leaves data/blob/absolute/hash untouched", () => {
    expect(toAbsolute("data:image/png;base64,xx", BASE)).toBe("data:image/png;base64,xx");
    expect(toAbsolute("#top", BASE)).toBe("#top");
    expect(toAbsolute("https://cdn.x/y.png", BASE)).toBe("https://cdn.x/y.png");
  });
  it("absolutizes srcset entries", () => {
    expect(absolutizeSrcset("a.png 1x, b.png 2x", BASE))
      .toBe("https://example.com/dir/a.png 1x, https://example.com/dir/b.png 2x");
  });
  it("absolutizes url() in css", () => {
    expect(absolutizeCssUrls("background: url(bg.png)", BASE))
      .toBe("background: url(https://example.com/dir/bg.png)");
  });
});
```

- [ ] **Step 2: Run, verify fail**

Run: `pnpm --filter @ui-copier/core test urls`
Expected: FAIL.

- [ ] **Step 3: Implement `packages/core/src/urls.ts`**

```ts
export function toAbsolute(url: string, base: string): string {
  const u = url.trim();
  if (!u) return url;
  if (u.startsWith("#") || u.startsWith("data:") || u.startsWith("blob:") || u.startsWith("about:")) return u;
  try {
    return new URL(u, base).href;
  } catch {
    return url;
  }
}

export function absolutizeSrcset(srcset: string, base: string): string {
  return srcset
    .split(",")
    .map((part) => {
      const seg = part.trim();
      if (!seg) return "";
      const [url, ...descriptors] = seg.split(/\s+/);
      return [toAbsolute(url ?? "", base), ...descriptors].join(" ");
    })
    .filter(Boolean)
    .join(", ");
}

export function absolutizeCssUrls(cssText: string, base: string): string {
  return cssText.replace(/url\(\s*(['"]?)([^'")]+)\1\s*\)/g, (_m, quote, url) => {
    return `url(${quote}${toAbsolute(url, base)}${quote})`;
  });
}
```

- [ ] **Step 4: Export + run tests pass**

Add to `index.ts`: `export { toAbsolute, absolutizeSrcset, absolutizeCssUrls } from "./urls";`
Run: `pnpm --filter @ui-copier/core test`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add packages/core/src/urls.ts packages/core/test/urls.test.ts packages/core/src/index.ts
git commit -m "feat(core): relative-to-absolute URL conversion helpers"
```

## Task 4.2: `fullpage.ts` (whole-page self-contained HTML)

**Files:**
- Create: `packages/core/src/fullpage.ts`, `packages/core/test/fullpage.test.ts`
- Modify: `packages/core/src/index.ts`

**Interfaces:**
- Consumes: `curate`, `toAbsolute`, `absolutizeSrcset`, `absolutizeCssUrls`.
- Produces: `extractFullPage(doc?: Document, baseUrl?: string): string`

- [ ] **Step 1: Write failing test `packages/core/test/fullpage.test.ts`**

```ts
import { describe, it, expect } from "vitest";
import { extractFullPage } from "../src/fullpage";

describe("fullpage.extractFullPage", () => {
  it("produces a self-contained document string", () => {
    document.body.innerHTML = `<a href="/x">link</a><img src="y.png">`;
    const html = extractFullPage(document, "https://example.com/dir/");
    expect(html).toContain("<!doctype html>");
    expect(html).toContain("https://example.com/x");
    expect(html).toContain("https://example.com/dir/y.png");
    expect(html).not.toContain("<script");
  });
});
```

- [ ] **Step 2: Run, verify fail**

Run: `pnpm --filter @ui-copier/core test fullpage`
Expected: FAIL.

- [ ] **Step 3: Implement `packages/core/src/fullpage.ts`**

```ts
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
  for (const s of Array.from(clone.querySelectorAll("script"))) s.remove();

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

  for (const el of Array.from(clone.querySelectorAll("*"))) fixUrls(el, baseUrl);

  return `<!doctype html>\n${clone.outerHTML}`;
}
```

- [ ] **Step 4: Export + run tests pass**

Add to `index.ts`: `export { extractFullPage } from "./fullpage";`
Run: `pnpm --filter @ui-copier/core test`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add packages/core/src/fullpage.ts packages/core/test/fullpage.test.ts packages/core/src/index.ts
git commit -m "feat(core): full-page extraction to self-contained HTML"
```

## Task 4.3: Wire Full Page through content + panel

**Files:**
- Modify: `apps/extension/entrypoints/content.ts`, `apps/extension/entrypoints/sidepanel/main.ts`

**Interfaces:**
- Consumes: `extractFullPage`, `FULLPAGE_RESULT` message.

- [ ] **Step 1: Handle COPY_FULLPAGE in `content.ts`**

Change the core import to `import { extractElement, extractFullPage } from "@ui-copier/core";` and add a branch in the listener:

```ts
else if (message.type === "COPY_FULLPAGE") {
  try {
    const html = extractFullPage();
    send({ type: "FULLPAGE_RESULT", html });
  } catch (err) {
    send({ type: "ERROR", reason: String(err) });
  }
}
```

- [ ] **Step 2: Handle the fullpage button + result in `main.ts`**

```ts
document.getElementById("fullpage")!.addEventListener("click", () => {
  setStatus("Menyalin seluruh halaman...");
  void sendToContent({ type: "COPY_FULLPAGE" });
});
```

In the runtime `onMessage` listener add:

```ts
else if (message.type === "FULLPAGE_RESULT") {
  renderOutput(message.html, "");
  setStatus("Halaman tersalin. Klik Copy pada HTML.");
}
```

- [ ] **Step 3: Manual verification**

Run: `pnpm dev`. Open a content-rich site, click "Copy seluruh halaman", confirm a `<!doctype html>` document appears with absolute URLs and no `<script>`.

- [ ] **Step 4: Commit**

```bash
git add apps/extension/entrypoints/content.ts apps/extension/entrypoints/sidepanel/main.ts
git commit -m "feat(ext): full-page copy wired through content script and panel"
```

---

# Milestone M5: Syntax highlighting + copy history

## Task 5.1: `highlight.ts` (dependency-free HTML/CSS highlighter)

**Files:**
- Create: `packages/core/src/highlight.ts`, `packages/core/test/highlight.test.ts`
- Modify: `packages/core/src/index.ts`

**Interfaces:**
- Produces:
  - `escapeHtml(s: string): string`
  - `highlightHtml(code: string): string`
  - `highlightCss(code: string): string`
  - Output is escaped first (safe to inject as innerHTML), then wrapped in `<span class="tok-*">`.

- [ ] **Step 1: Write failing test `packages/core/test/highlight.test.ts`**

```ts
import { describe, it, expect } from "vitest";
import { escapeHtml, highlightHtml, highlightCss } from "../src/highlight";

describe("highlight", () => {
  it("escapes dangerous characters", () => {
    expect(escapeHtml("<script>")).toBe("&lt;script&gt;");
  });
  it("never emits a raw unescaped tag from input", () => {
    const out = highlightHtml(`<img src=x onerror="alert(1)">`);
    expect(out).not.toContain("<img");
    expect(out).toContain("&lt;");
  });
  it("wraps css properties in token spans", () => {
    const out = highlightCss(".a { color: red; }");
    expect(out).toContain('class="tok-');
  });
});
```

- [ ] **Step 2: Run, verify fail**

Run: `pnpm --filter @ui-copier/core test highlight`
Expected: FAIL.

- [ ] **Step 3: Implement `packages/core/src/highlight.ts`**

```ts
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
```

- [ ] **Step 4: Export + run tests pass**

Add to `index.ts`: `export { escapeHtml, highlightHtml, highlightCss } from "./highlight";`
Run: `pnpm --filter @ui-copier/core test`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add packages/core/src/highlight.ts packages/core/test/highlight.test.ts packages/core/src/index.ts
git commit -m "feat(core): dependency-free HTML/CSS syntax highlighter (XSS-safe)"
```

## Task 5.2: Apply highlighting in the panel

**Files:**
- Modify: `apps/extension/entrypoints/sidepanel/main.ts`, `style.css`

**Interfaces:**
- Consumes: `highlightHtml`, `highlightCss`.

- [ ] **Step 1: Use highlighters in `renderOutput` (main.ts)**

Add the import and replace the body of `renderOutput`:

```ts
import { highlightHtml, highlightCss } from "@ui-copier/core";

function renderOutput(html: string, css: string): void {
  htmlOut.innerHTML = highlightHtml(html);
  cssOut.innerHTML = highlightCss(css);
}
```

Note: the Copy buttons read `target.textContent`, which returns the de-escaped plain text from the highlighted DOM, so copy still yields clean code.

- [ ] **Step 2: Add token colors to `style.css`**

```css
.tok-tag { color: #2d78dc; }
.tok-attr { color: #b5651d; }
.tok-string { color: #1a7f37; }
.tok-comment { color: #6a737d; font-style: italic; }
.tok-prop { color: #8250df; }
.tok-num { color: #cf222e; }
```

- [ ] **Step 3: Manual verification**

Pick an element; confirm the HTML and CSS panes are colorized and the Copy button still copies clean (unhighlighted) text.

- [ ] **Step 4: Commit**

```bash
git add apps/extension/entrypoints/sidepanel
git commit -m "feat(ext): syntax highlighting in output panel"
```

## Task 5.3: Copy history via chrome.storage

**Files:**
- Create: `apps/extension/lib/history.ts`
- Modify: `apps/extension/entrypoints/sidepanel/main.ts`, `index.html`, `style.css`

**Interfaces:**
- Produces:
  - `interface HistoryEntry { id: string; ts: number; kind: "element" | "fullpage"; html: string; css: string; label: string }`
  - `saveEntry(entry: Omit<HistoryEntry, "id" | "ts">): Promise<void>`
  - `loadHistory(): Promise<HistoryEntry[]>`
  - `clearHistory(): Promise<void>`

- [ ] **Step 1: Create `apps/extension/lib/history.ts`**

```ts
export interface HistoryEntry {
  id: string;
  ts: number;
  kind: "element" | "fullpage";
  html: string;
  css: string;
  label: string;
}

const KEY = "ui-copier-history";
const MAX = 20;

export async function loadHistory(): Promise<HistoryEntry[]> {
  const data = await chrome.storage.local.get(KEY);
  const list = data[KEY];
  return Array.isArray(list) ? (list as HistoryEntry[]) : [];
}

export async function saveEntry(entry: Omit<HistoryEntry, "id" | "ts">): Promise<void> {
  const list = await loadHistory();
  const full: HistoryEntry = {
    ...entry,
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    ts: Date.now(),
  };
  const next = [full, ...list].slice(0, MAX);
  await chrome.storage.local.set({ [KEY]: next });
}

export async function clearHistory(): Promise<void> {
  await chrome.storage.local.remove(KEY);
}
```

- [ ] **Step 2: Add a history list to `index.html`** (before `</main>`)

```html
<section class="output">
  <header><span>Riwayat</span><button id="clear-history">Hapus</button></header>
  <ul id="history"></ul>
</section>
```

- [ ] **Step 3: Wire history in `main.ts`**

Add imports and the refresh function:

```ts
import { saveEntry, loadHistory, clearHistory } from "@/lib/history";

const historyEl = document.getElementById("history")!;

async function refreshHistory(): Promise<void> {
  const list = await loadHistory();
  historyEl.innerHTML = "";
  for (const e of list) {
    const li = document.createElement("li");
    li.textContent = `${e.kind} - ${e.label}`;
    li.addEventListener("click", () => renderOutput(e.html, e.css));
    historyEl.appendChild(li);
  }
}

document.getElementById("clear-history")!.addEventListener("click", () => {
  void clearHistory().then(refreshHistory);
});

void refreshHistory();
```

Then in the `PICK_RESULT` handler add after `renderOutput(...)`:

```ts
void saveEntry({ kind: "element", html: message.html, css: message.css, label: `${message.html.length} char` }).then(refreshHistory);
```

And in the `FULLPAGE_RESULT` handler add after `renderOutput(...)`:

```ts
void saveEntry({ kind: "fullpage", html: message.html, css: "", label: `${message.html.length} char` }).then(refreshHistory);
```

- [ ] **Step 4: Style the history list in `style.css`**

```css
#history { list-style: none; margin: 0; padding: 4px; max-height: 140px; overflow: auto; }
#history li { padding: 4px 6px; font-size: 12px; border-radius: 4px; cursor: pointer; }
#history li:hover { background: #8882; }
```

- [ ] **Step 5: Manual verification**

Pick a few elements; confirm they appear in Riwayat, clicking one reloads its output, and "Hapus" clears the list. Reopen the panel and confirm history persists.

- [ ] **Step 6: Commit**

```bash
git add apps/extension/lib/history.ts apps/extension/entrypoints/sidepanel
git commit -m "feat(ext): copy history via chrome.storage with reload + clear"
```

---

## Final verification

- [ ] Run `pnpm test` (all core unit tests green).
- [ ] Run `pnpm build` (production build succeeds).
- [ ] Manual end-to-end on 2-3 React/Next.js sites: pick a button and a card, paste output into an empty file, confirm it renders similar. Confirm full page, highlighting, history, restricted-page handling, and Esc cancel all work.
- [ ] Confirm no em dash characters in any source or UI text: `grep -rn "—" apps packages` returns nothing.

## Notes on known limitations (do not "fix")

Cross-origin keyframes blocked by CORS; lazy/hidden content not captured if not rendered at copy time; canvas/WebGL has no copyable structure; closed Shadow DOM out of scope; hover/focus state only captured as-is. These are documented in PRD and CLAUDE.md.
