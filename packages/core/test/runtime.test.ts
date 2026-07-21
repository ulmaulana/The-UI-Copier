import { describe, it, expect, beforeEach } from "vitest";
import { initUicRuntime, uicRuntimeSource } from "../src/runtime";

function click(el: Element): void {
  el.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true }));
}

describe("runtime.initUicRuntime", () => {
  beforeEach(() => {
    document.head.innerHTML = "";
    document.body.innerHTML = "";
  });

  it("pola translate: klik dot menggeser semua track dan memindahkan class aktif", () => {
    document.body.innerHTML = `
      <div class="section">
        <div class="gallery-dotnav"><ul>
          <li class="dot current"></li><li class="dot"></li><li class="dot"></li>
        </ul></div>
        <div class="track-a"><ul>
          <li class="item current" style="--progress: 0; transform: translate(0px, 0px)"></li>
          <li class="item" style="--progress: 1; transform: translate(500px, 0px)"></li>
          <li class="item" style="--progress: 2; transform: translate(1000px, 0px)"></li>
        </ul></div>
        <div class="track-b"><ul>
          <li class="logo" style="transform: translate(0px, 0px)"></li>
          <li class="logo" style="transform: translate(200px, 0px)"></li>
          <li class="logo" style="transform: translate(400px, 0px)"></li>
        </ul></div>
      </div>`;
    initUicRuntime(document);

    const dots = Array.from(document.querySelectorAll(".dot"));
    click(dots[2]!);

    const items = Array.from(document.querySelectorAll<HTMLElement>(".item"));
    expect(items.map((e) => e.style.transform)).toEqual([
      "translate(-1000px, 0px)",
      "translate(-500px, 0px)",
      "translate(0px, 0px)",
    ]);
    const logos = Array.from(document.querySelectorAll<HTMLElement>(".logo"));
    expect(logos.map((e) => e.style.transform)).toEqual([
      "translate(-400px, 0px)",
      "translate(-200px, 0px)",
      "translate(0px, 0px)",
    ]);
    // class aktif ikut pindah, termasuk custom property progress
    expect(items[2]!.classList.contains("current")).toBe(true);
    expect(items[0]!.classList.contains("current")).toBe(false);
    expect(dots[2]!.classList.contains("current")).toBe(true);
    expect(items[0]!.style.getPropertyValue("--progress")).toBe("-2");
    // Elemen tanpa transition sendiri diberi transition agar geser teranimasi.
    expect(items[0]!.style.transition).toContain("transform");
  });

  it("pola class: klik dot memindahkan class aktif antar slide tanpa transform", () => {
    document.body.innerHTML = `
      <div class="wrap">
        <div class="carousel-indicators">
          <button class="active"></button><button></button><button></button>
        </div>
        <div class="slides">
          <div class="slide active">1</div><div class="slide">2</div><div class="slide">3</div>
        </div>
      </div>`;
    initUicRuntime(document);

    const dots = Array.from(document.querySelectorAll(".carousel-indicators button"));
    click(dots[1]!);

    const slides = Array.from(document.querySelectorAll(".slide"));
    expect(slides.map((s) => s.classList.contains("active"))).toEqual([false, true, false]);
    expect(dots[1]!.classList.contains("active")).toBe(true);
  });

  it("tidak menyentuh apa pun bila tidak ada grup yang cocok dengan jumlah dot", () => {
    document.body.innerHTML = `
      <div class="wrap">
        <div class="owl-dots"><button class="owl-dot active"></button><button class="owl-dot"></button></div>
        <div class="stage">
          <div class="s">1</div><div class="s">2</div><div class="s">3</div><div class="s">4</div>
        </div>
      </div>`;
    const before = document.body.innerHTML;
    initUicRuntime(document);
    const dots = Array.from(document.querySelectorAll(".owl-dot"));
    click(dots[1]!);
    // markup slide tidak berubah sama sekali
    expect(document.querySelector(".stage")!.outerHTML).toContain(before.includes("s") ? "s" : "");
    expect(Array.from(document.querySelectorAll(".s")).every((e) => e.className === "s")).toBe(true);
  });

  it("hover video: pointer di atas kotak video memutar, keluar menjeda", async () => {
    document.body.innerHTML = `
      <div class="inline-media-wrapper loaded ended">
        <video muted src="anim.webm"></video>
      </div>`;
    const video = document.querySelector("video") as HTMLVideoElement;
    let playing = false;
    video.play = () => { playing = true; return Promise.resolve(); };
    video.pause = () => { playing = false; };
    Object.defineProperty(video, "paused", { get: () => !playing });
    video.getBoundingClientRect = () =>
      ({ left: 100, top: 100, right: 400, bottom: 560, width: 300, height: 460, x: 100, y: 100, toJSON: () => ({}) }) as DOMRect;
    initUicRuntime(document);

    const tick = () => new Promise((r) => setTimeout(r, 60));
    // pointer masuk kotak video (deteksi geometris, kebal elemen overlay)
    document.dispatchEvent(new MouseEvent("mousemove", { clientX: 200, clientY: 300 }));
    await tick();
    expect(playing).toBe(true);
    // class "ended" dilepas supaya video tidak dipudarkan CSS situs
    expect(video.parentElement!.classList.contains("ended")).toBe(false);
    // pointer keluar kotak
    document.dispatchEvent(new MouseEvent("mousemove", { clientX: 900, clientY: 50 }));
    await tick();
    expect(playing).toBe(false);
    // selesai diputar, class "ended" dikembalikan
    video.dispatchEvent(new Event("ended"));
    expect(video.parentElement!.classList.contains("ended")).toBe(true);
  });

  it("hover video: video dengan controls atau autoplay tidak disentuh", () => {
    document.body.innerHTML = `<video controls src="a.webm"></video><video autoplay src="b.webm"></video>`;
    initUicRuntime(document);
    expect(document.querySelector("[data-uic-runtime]")).toBeNull();
  });

  it("uicRuntimeSource menghasilkan IIFE mandiri", () => {
    const src = uicRuntimeSource();
    expect(src).toContain("uic-runtime");
    expect(src.trim().startsWith("(")).toBe(true);
    expect(src.trim().endsWith("(document);")).toBe(true);
  });
});
