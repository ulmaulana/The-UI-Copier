import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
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

  it("preserves display:none (never strips hidden elements as a default)", () => {
    // Regresi: deteksi default yang salah pernah menganggap display:none sebagai
    // default lalu membuangnya, sehingga elemen tersembunyi (mis. varian gambar
    // dark/light) ikut tampil di hasil copy.
    const el = document.createElement("div");
    el.style.display = "none";
    document.body.appendChild(el);
    const out = curate(el);
    expect(out.display).toBe("none");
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

  it("drops declarations whose computed value contains CSS injection characters", () => {
    // Simulasi nilai berbahaya: halaman jahat menyetel computed value yang
    // mengandung `}` sehingga bisa memecah blok CSS pada output snippet.
    const el = document.createElement("div");
    document.body.appendChild(el);

    // Ganti getComputedStyle agar mengembalikan nilai berbahaya untuk satu prop.
    const original = window.getComputedStyle;
    const stub = (target: Element, pseudo?: string | null) => {
      const real = original.call(window, target, pseudo ?? null);
      // Bungkus CSSStyleDeclaration dengan Proxy untuk mengembalikan nilai palsu.
      return new Proxy(real, {
        get(obj, key) {
          if (key === "getPropertyValue") {
            return (prop: string) => {
              if (prop === "color") return "red}body{background:evil";
              return obj.getPropertyValue(prop);
            };
          }
          return typeof (obj as unknown as Record<string | symbol, unknown>)[key] === "function"
            ? (obj as unknown as Record<string | symbol, unknown>)[key]
            : (obj as unknown as Record<string | symbol, unknown>)[key];
        },
      });
    };
    vi.stubGlobal("getComputedStyle", stub);

    const out = curate(el);

    vi.unstubAllGlobals();

    // Nilai "color" mengandung `}` sehingga harus dibuang.
    expect(out["color"]).toBeUndefined();
  });
});
