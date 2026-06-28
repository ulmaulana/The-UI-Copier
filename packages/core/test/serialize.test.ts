import { describe, it, expect } from "vitest";
import { buildSnippet, wrapDocument } from "../src/serialize";

describe("serialize.buildSnippet", () => {
  it("assigns uic-N classes and strips original class/id", () => {
    const root = document.createElement("button");
    root.className = "random-hash-x";
    root.id = "foo";
    root.textContent = "Klik";
    // Set an explicit style so curate() emits at least one property in happy-dom,
    // which has limited getComputedStyle support compared to a real browser.
    root.style.color = "rgb(255, 0, 0)";
    document.body.appendChild(root);

    const { html, css } = buildSnippet(root);
    expect(html).toContain('class="uic-0"');
    expect(html).not.toContain("random-hash-x");
    expect(html).not.toContain('id="foo"');
    expect(html).toContain("Klik");
    expect(css).toContain(".uic-0");
  });

  it("includes children with their own classes", () => {
    const root = document.createElement("div");
    const span = document.createElement("span");
    span.textContent = "x";
    root.appendChild(span);
    document.body.appendChild(root);

    const { html } = buildSnippet(root);
    expect(html).toContain('class="uic-0"');
    expect(html).toContain('class="uic-1"');
  });

  it("keeps useful attributes (href)", () => {
    const root = document.createElement("a");
    root.setAttribute("href", "https://example.com");
    document.body.appendChild(root);
    const { html } = buildSnippet(root);
    expect(html).toContain('href="https://example.com"');
  });

  it("absolutizes relative src/srcset/href when baseUrl is given", () => {
    const img = document.createElement("img");
    img.setAttribute("src", "/a/b.png");
    img.setAttribute("srcset", "/a/b.png 1x, /a/c.png 2x");
    document.body.appendChild(img);
    const { html } = buildSnippet(img, { baseUrl: "https://example.com/dir/page" });
    expect(html).toContain('src="https://example.com/a/b.png"');
    expect(html).toContain("https://example.com/a/c.png 2x");
  });

  it("leaves attributes relative when no baseUrl is given", () => {
    const img = document.createElement("img");
    img.setAttribute("src", "/a/b.png");
    document.body.appendChild(img);
    const { html } = buildSnippet(img);
    expect(html).toContain('src="/a/b.png"');
  });
});

describe("serialize.wrapDocument", () => {
  it("wraps a snippet into a full document linking styles.css", () => {
    const out = wrapDocument('<button class="uic-0">x</button>');
    expect(out).toContain("<!doctype html>");
    expect(out).toContain('<link rel="stylesheet" href="styles.css">');
    expect(out).toContain('<button class="uic-0">x</button>');
  });

  it("allows a custom css href", () => {
    expect(wrapDocument("<div></div>", "main.css")).toContain('href="main.css"');
  });
});
