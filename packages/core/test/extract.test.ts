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
