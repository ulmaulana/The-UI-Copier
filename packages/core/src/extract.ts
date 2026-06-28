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

export function extractElement(el: Element, baseUrl?: string): ExtractResult {
  const { html, css } = buildSnippet(el, { baseUrl });
  const keyframes = collectKeyframes(el);
  return { html, css: keyframes ? `${css}\n${keyframes}` : css };
}
