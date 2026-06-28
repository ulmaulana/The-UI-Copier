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
