# Milestone M2 Implementation Report

Date: 2026-06-28
Branch: build/ui-copier-fase-1-5

## Files Created / Changed

### Step 0 (M1 carried-over fixes)
- `package.json` - added `"engines": { "node": ">=22" }`
- `apps/extension/tsconfig.json` - changed to `"extends": "./.wxt/tsconfig.json"` to get @/ alias and WXT globals

### Task 2.1 - props.ts
- Created: `packages/core/src/props.ts` - VISUAL_PROPS allowlist (64 properties), getDefaultStyles (cached per tag), curate function
- Created: `packages/core/test/props.test.ts` - 3 tests
- Modified: `packages/core/src/index.ts` - added exports for VISUAL_PROPS, getDefaultStyles, curate

### Task 2.2 - serialize.ts
- Created: `packages/core/src/serialize.ts` - buildSnippet: subtree walk -> {html, css} with uic-N classes, pseudo-element handling
- Created: `packages/core/test/serialize.test.ts` - 3 tests (with one happy-dom adjustment, see below)
- Modified: `packages/core/src/index.ts` - added export for buildSnippet

### Task 2.3 - extract.ts
- Created: `packages/core/src/extract.ts` - collectKeyframes (cross-origin safe), extractElement
- Created: `packages/core/test/extract.test.ts` - 2 tests
- Modified: `packages/core/src/index.ts` - added exports for extractElement, collectKeyframes

### Task 2.4 - messages.ts
- Created: `apps/extension/lib/messages.ts` - PanelToContent, ContentToPanel discriminated unions, isPanelToContent guard

### Task 2.5 - picker.ts
- Created: `apps/extension/lib/picker.ts` - startPicker/stopPicker with mousemove overlay, click select, Esc cancel

### Task 2.6 - content.ts
- Created: `apps/extension/entrypoints/content.ts` - re-injection guard, message router, picker orchestration, PICK_RESULT send

### Typecheck fixes (not in plan, required to make tsc pass)
- `apps/extension/package.json` - added `"@types/chrome": "^0.0.280"` to devDependencies (WXT bundles this as its own dep but pnpm isolation means tsc could not resolve it without a direct reference)
- `apps/extension/tsconfig.json` - added `"types": ["chrome"]` to compilerOptions
- `apps/extension/entrypoints/background.ts` - typed `err` as `unknown` to satisfy strict mode
- `apps/extension/entrypoints/sidepanel/main.ts` - renamed `status` variable to `statusEl` to avoid conflict with `Window.status` (a global string property that caused a TS2339 error on `.textContent`)
- `pnpm-lock.yaml` - updated after @types/chrome install

## Happy-dom Test Adjustments

**File:** `packages/core/test/serialize.test.ts`, test "assigns uic-N classes and strips original class/id"

**Adjustment:** Added `root.style.color = "rgb(255, 0, 0)"` to the button element before calling buildSnippet.

**Reason:** happy-dom's `getComputedStyle` returns empty/default values for most properties on unstyled elements. Without any non-default computed property, `curate()` returns `{}`, `styleBlock()` returns `""`, and the CSS output is empty - so `expect(css).toContain(".uic-0")` fails. In a real Chrome browser, the button would have user-agent styles (border, background-color, padding, etc.) that survive the default-comparison logic in `curate()`. Setting an explicit inline style ensures at least one non-default property is emitted, making the test deterministic in happy-dom while keeping the production extraction logic unchanged and correct for real browsers.

**Production code change:** None. The `buildSnippet` and `curate` implementations are unchanged.

## Verification Results

### pnpm --filter @ui-copier/core test
```
RUN v2.1.9

 - test/smoke.test.ts (2 tests) 3ms
 - test/props.test.ts (3 tests) 16ms
 - test/serialize.test.ts (3 tests) 20ms
 - test/extract.test.ts (2 tests) 14ms

 Test Files  4 passed (4)
       Tests  10 passed (10)
    Duration  1.21s
```

### pnpm --filter @ui-copier/extension typecheck
```
(no output - success, exit 0)
```

### pnpm build
```
WXT 0.19.29
Building chrome-mv3 for production with Vite 5.4.21
Built extension in 909 ms
  .output/chrome-mv3/manifest.json                  402 B
  .output/chrome-mv3/sidepanel.html                 458 B
  .output/chrome-mv3/background.js                  10.37 kB
  .output/chrome-mv3/chunks/sidepanel-B8vlKC9y.js   859 B
  .output/chrome-mv3/content-scripts/content.js     20.42 kB
  .output/chrome-mv3/assets/sidepanel-D4x1Eq8h.css  158 B
Sigma Total size: 32.67 kB
Finished in 989 ms
```

## Commit Hashes (branch build/ui-copier-fase-1-5)

- `cd5c8ad` - fix: enforce node>=22 and extend wxt tsconfig for @/ alias
- `d731270` - feat(core): curated computed-style extraction with per-tag default removal
- `2040525` - feat(core): serialize subtree to clean HTML + scoped CSS
- `fec23a2` - feat(core): extractElement with cross-origin-safe keyframe collection
- `a002b35` - feat(ext): message contract types between panel and content script
- `c49d166` - feat(ext): picker overlay with hover highlight, click select, Esc cancel
- `85044d4` - feat(ext): content script picker orchestration + re-injection guard
- `96cc256` - fix(ext): add @types/chrome dep, strict err type, rename status var to avoid Window.status clash

---

## Fix Wave 1 (Review Fixes - M2)

Date: 2026-06-28

### Fix 1 (Critical) - Isolate default-styles reference from page CSS

**File:** `packages/core/src/props.ts`

**Problem:** `getDefaultStyles(tag)` inserted the reference element into `document.body`, so page-global rules (e.g. `* { box-sizing: border-box }`) polluted the "default" values, causing `curate()` to drop or keep the wrong properties.

**Fix:** Added a lazy-initialized `about:blank` iframe (`getIframeDoc()`). Default styles are now read from an element appended to the iframe's isolated document, which has no page stylesheets, so values closely approximate true user-agent defaults. The iframe is created once and reused for all tags (cache per tag unchanged).

**happy-dom fallback:** `happy-dom` does not support iframe `contentDocument`/`contentWindow`. The `getIframeDoc()` function wraps the iframe creation in `try/catch`. If `contentWindow.getComputedStyle` throws or returns nothing, `iframeDoc` is set to `null` and `getDefaultStyles` falls back to the original in-page off-screen sandbox approach. All existing tests remain green under happy-dom.

### Fix 2 (Critical) - Sanitize computed values before they enter the CSS string

**File:** `packages/core/src/props.ts`

**Problem:** A malicious page could set a computed value containing `}` (or `{`, `<`, `>`) that breaks out of the generated CSS rule block and injects arbitrary CSS into the copied output.

**Fix:** Added `UNSAFE_VALUE_RE = /[{}<>]/` constant and a guard in `curate()` that skips any declaration whose value matches the pattern. This is applied in the single `curate()` code path, protecting both `buildSnippet` and any future full-page inliner.

**Test added:** `packages/core/test/props.test.ts` - "drops declarations whose computed value contains CSS injection characters". Uses `vi.stubGlobal` to make `getComputedStyle` return a value of `"red}body{background:evil"` for the `color` property, then asserts that `curate()` excludes `color` from the output.

### Fix 3 (Minor) - Complete void-element list

**File:** `packages/core/src/serialize.ts`

**Problem:** `VOID_TAGS` only contained `["img", "input", "br", "hr"]`, missing 9 standard HTML void elements. Those tags would incorrectly receive a closing `</tag>` in the generated HTML snippet.

**Fix:** Expanded `VOID_TAGS` to the full HTML5 void set: `area, base, br, col, embed, hr, img, input, link, meta, param, source, track, wbr`.

### Additional (non-logic) - message-sender comment in content.ts

**File:** `apps/extension/entrypoints/content.ts`

**Change:** Added a one-line code comment above `chrome.runtime.onMessage.addListener` explaining that, because the extension does not declare `externally_connectable` in the manifest, page scripts cannot reach this listener. No logic change.

### Verification Results - Fix Wave 1

#### pnpm --filter @ui-copier/core test
```
RUN v2.1.9

 - test/smoke.test.ts (2 tests) 3ms
 - test/props.test.ts (4 tests) 20ms
 - test/serialize.test.ts (3 tests) 22ms
 - test/extract.test.ts (2 tests) 20ms

 Test Files  4 passed (4)
       Tests  11 passed (11)
    Duration  1.19s
```

#### pnpm --filter @ui-copier/extension typecheck
```
(no output - success, exit 0)
```

#### pnpm build
```
WXT 0.19.29
Building chrome-mv3 for production with Vite 5.4.21
Built extension in 864 ms
  .output/chrome-mv3/manifest.json                  402 B
  .output/chrome-mv3/sidepanel.html                 458 B
  .output/chrome-mv3/background.js                  10.37 kB
  .output/chrome-mv3/chunks/sidepanel-B8vlKC9y.js   859 B
  .output/chrome-mv3/content-scripts/content.js     21.22 kB
  .output/chrome-mv3/assets/sidepanel-D4x1Eq8h.css  158 B
Sigma Total size: 33.47 kB
Finished in 937 ms
```
