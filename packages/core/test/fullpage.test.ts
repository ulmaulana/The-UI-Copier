import { describe, it, expect } from "vitest";
import { extractFullPage } from "../src/fullpage";

describe("fullpage.extractFullPage", () => {
  it("produces a self-contained document, absolutizes asset URLs, drops scripts", () => {
    document.head.innerHTML = "";
    document.body.innerHTML = `<a href="/x">link</a><img src="y.png"><script>var a=1</script>`;
    const html = extractFullPage(document, "https://example.com/dir/");
    expect(html).toContain("<!doctype html>");
    expect(html).toContain("https://example.com/x");
    expect(html).toContain("https://example.com/dir/y.png");
    expect(html).not.toContain("<script");
  });

  it("keeps original class names (full page is a faithful snapshot, not clean components)", () => {
    document.head.innerHTML = "";
    document.body.innerHTML = `<div class="card hero">x</div>`;
    const html = extractFullPage(document, "https://example.com/");
    expect(html).toContain('class="card hero"');
  });

  it("preserves the page CSS and absolutizes url() inside it", () => {
    document.head.innerHTML = `<style>.bg { background: url('/img/bg.png'); }</style>`;
    document.body.innerHTML = `<div class="bg">x</div>`;
    const html = extractFullPage(document, "https://example.com/");
    // Aturan CSS asli dipertahankan (selektor masih ada).
    expect(html).toContain(".bg");
    // url() relatif di CSS sudah jadi absolut.
    expect(html).toContain("https://example.com/img/bg.png");
    expect(html).not.toMatch(/url\((['"]?)\/img\/bg\.png\1\)/);
  });
});
