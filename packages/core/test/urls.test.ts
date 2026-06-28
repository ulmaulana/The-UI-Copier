import { describe, it, expect } from "vitest";
import { toAbsolute, absolutizeSrcset, absolutizeCssUrls } from "../src/urls";

const BASE = "https://example.com/dir/page.html";

describe("urls", () => {
  it("resolves relative to absolute", () => {
    expect(toAbsolute("/a.png", BASE)).toBe("https://example.com/a.png");
    expect(toAbsolute("img.png", BASE)).toBe("https://example.com/dir/img.png");
  });
  it("leaves data/blob/absolute/hash untouched", () => {
    expect(toAbsolute("data:image/png;base64,xx", BASE)).toBe("data:image/png;base64,xx");
    expect(toAbsolute("#top", BASE)).toBe("#top");
    expect(toAbsolute("https://cdn.x/y.png", BASE)).toBe("https://cdn.x/y.png");
  });
  it("absolutizes srcset entries", () => {
    expect(absolutizeSrcset("a.png 1x, b.png 2x", BASE))
      .toBe("https://example.com/dir/a.png 1x, https://example.com/dir/b.png 2x");
  });
  it("absolutizes url() in css", () => {
    expect(absolutizeCssUrls("background: url(bg.png)", BASE))
      .toBe("background: url(https://example.com/dir/bg.png)");
  });
});
