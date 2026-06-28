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
