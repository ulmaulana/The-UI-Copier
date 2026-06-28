import { describe, it, expect } from "vitest";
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

  it("only emits allowlisted properties", () => {
    const el = document.createElement("div");
    el.style.color = "rgb(1, 2, 3)";
    document.body.appendChild(el);
    const out = curate(el);
    for (const key of Object.keys(out)) {
      expect(VISUAL_PROPS).toContain(key);
    }
  });
});
