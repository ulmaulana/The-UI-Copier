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
