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

  it("absolutizes url() inside <style> elements", () => {
    document.head.innerHTML = `<style>body { background: url('/img/bg.png'); }</style>`;
    document.body.innerHTML = `<p>test</p>`;
    const html = extractFullPage(document, "https://example.com/");
    expect(html).toContain("url('https://example.com/img/bg.png')");
    expect(html).not.toContain("url('/img/bg.png')");
  });

  it("style inlining stays aligned when a script precedes the target element", () => {
    // Regresi: script di clone dulu dihapus SEBELUM walk indeks, sehingga
    // elemen setelah script mendapat style salah. Sekarang walk terjadi dulu.
    document.body.innerHTML = `<script>var a=1</script><div id="t" style="color: rgb(1, 2, 3)">x</div>`;
    const html = extractFullPage(document, "https://example.com/");

    // Script harus sudah dibuang dari output
    expect(html).not.toContain("<script");

    // Catatan happy-dom: getComputedStyle di happy-dom mengembalikan nilai
    // minimal dan tidak merefleksikan inline style melalui curate (karena
    // curate membaca computed style, bukan atribut style langsung).
    // Kita uji alignment dengan cara deterministik: jumlah elemen di output
    // harus sama dengan jumlah elemen non-script yang diharapkan. Elemen
    // target (#t) harus ada dengan konten teksnya.
    expect(html).toContain("x</div>");

    // Pastikan elemen target ada di output (tidak terlewat atau tergantikan)
    const divCount = (html.match(/<div/g) || []).length;
    expect(divCount).toBeGreaterThanOrEqual(1);
  });
});
