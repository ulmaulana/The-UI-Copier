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
});
