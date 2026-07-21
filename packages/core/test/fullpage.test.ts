import { describe, it, expect } from "vitest";
import { extractFullPage, shouldForceReveal, settlePage } from "../src/fullpage";

function fakeRect(width: number, height: number): DOMRect {
  return { width, height, top: 0, left: 0, right: width, bottom: height, x: 0, y: 0, toJSON: () => ({}) } as DOMRect;
}

describe("fullpage.extractFullPage", () => {
  it("produces a self-contained document, absolutizes asset URLs, drops scripts", () => {
    document.head.innerHTML = "";
    document.body.innerHTML = `<a href="/x">link</a><img src="y.png"><script>var a=1</script>`;
    const html = extractFullPage(document, "https://example.com/dir/");
    expect(html).toContain("<!doctype html>");
    expect(html).toContain("https://example.com/x");
    expect(html).toContain("https://example.com/dir/y.png");
    // Script situs dibuang; satu-satunya script adalah runtime kita.
    expect(html).not.toContain("var a=1");
    expect(html).toContain("uic-runtime");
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

  it("meng-absolutkan url() relatif terhadap lokasi stylesheet-nya, bukan lokasi halaman", () => {
    document.head.innerHTML = `<link rel="stylesheet" href="https://sig.id/themes/sig/css/skin.css">`;
    document.body.innerHTML = `<div class="bg">x</div>`;
    const link = document.querySelector("link")!;
    // happy-dom tidak memuat stylesheet eksternal, stub CSSOM-nya.
    Object.defineProperty(link, "sheet", {
      value: {
        href: "https://sig.id/themes/sig/css/skin.css",
        cssRules: [{ cssText: ".bg { background: url(../images/bg/s-innovation.jpg); }" }],
      },
    });
    const html = extractFullPage(document, "https://sig.id/");
    expect(html).toContain("https://sig.id/themes/sig/images/bg/s-innovation.jpg");
    expect(html).not.toContain("https://sig.id/images/bg/s-innovation.jpg");
  });

  it("memaksa tampil elemen in-flow yang tersembunyi menunggu reveal animation", () => {
    document.head.innerHTML = "";
    document.body.innerHTML = `
      <section class="appear-animation" style="opacity: 0; transform: translateY(100px)">konten reveal</section>
      <div class="overlay" style="position: absolute; opacity: 0">overlay hover</div>
    `;
    const section = document.querySelector("section")!;
    const overlay = document.querySelector(".overlay")!;
    // happy-dom tidak punya layout engine, stub ukuran renderednya.
    section.getBoundingClientRect = () => fakeRect(800, 400);
    overlay.getBoundingClientRect = () => fakeRect(300, 400);

    const html = extractFullPage(document, "https://example.com/");
    // Section in-flow yang menempati ruang dipaksa terlihat, transform pre-state dinetralkan.
    expect(html).toMatch(/<section[^>]*opacity:\s*1\s*!important/);
    expect(html).toMatch(/<section[^>]*visibility:\s*visible\s*!important/);
    expect(html).toMatch(/<section[^>]*transform:\s*none\s*!important/);
    // Overlay absolute (efek hover) dibiarkan tersembunyi.
    expect(html).not.toMatch(/class="overlay"[^>]*opacity:\s*1/);
  });
});

describe("fullpage.settlePage", () => {
  function fakeWindow(scrollY: number, innerHeight: number, scrollHeight: number, calls: Array<[number, number]>): Window {
    return {
      scrollY,
      innerHeight,
      document: { documentElement: { scrollHeight } },
      scrollTo: (x: number, y: number) => calls.push([x, y]),
    } as unknown as Window;
  }

  it("menggulir dari atas sampai dasar halaman lalu kembali ke posisi semula", async () => {
    const calls: Array<[number, number]> = [];
    await settlePage(fakeWindow(300, 500, 1600, calls), 0, 0);
    expect(calls[0]).toEqual([0, 0]);
    const maxY = Math.max(...calls.map((c) => c[1]));
    expect(maxY).toBe(1600);
    expect(calls[calls.length - 1]).toEqual([0, 300]);
  });

  it("membatasi jumlah langkah agar halaman infinite scroll tidak membuat loop liar", async () => {
    const calls: Array<[number, number]> = [];
    await settlePage(fakeWindow(0, 10, 1000000, calls), 0, 0);
    expect(calls.length).toBeLessThanOrEqual(42);
  });
});

describe("fullpage.shouldForceReveal", () => {
  const visible = { opacity: "1", visibility: "visible", display: "block", position: "static" };

  it("true untuk elemen in-flow opacity 0 yang menempati ruang", () => {
    expect(shouldForceReveal({ ...visible, opacity: "0" }, fakeRect(500, 300))).toBe(true);
  });

  it("true untuk elemen in-flow visibility hidden yang menempati ruang", () => {
    expect(shouldForceReveal({ ...visible, visibility: "hidden", position: "relative" }, fakeRect(500, 300))).toBe(true);
  });

  it("false untuk elemen yang memang terlihat", () => {
    expect(shouldForceReveal(visible, fakeRect(500, 300))).toBe(false);
  });

  it("false untuk elemen absolute/fixed (dropdown, overlay hover, modal)", () => {
    expect(shouldForceReveal({ ...visible, opacity: "0", position: "absolute" }, fakeRect(500, 300))).toBe(false);
    expect(shouldForceReveal({ ...visible, opacity: "0", position: "fixed" }, fakeRect(500, 300))).toBe(false);
  });

  it("false untuk elemen display none atau tanpa ukuran", () => {
    expect(shouldForceReveal({ ...visible, opacity: "0", display: "none" }, fakeRect(500, 300))).toBe(false);
    expect(shouldForceReveal({ ...visible, opacity: "0" }, fakeRect(0, 0))).toBe(false);
  });
});
