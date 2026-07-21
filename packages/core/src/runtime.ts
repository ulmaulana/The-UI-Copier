// Runtime kecil yang DISEMATKAN ke output full page agar interaksi dasar
// tetap hidup walau seluruh script situs asli dibuang.
//
// Pola yang didukung (di luar itu runtime diam, tidak menyentuh apa pun):
// 1. Dot translate: item carousel diposisikan lewat inline style
//    "transform: translate(N*step px)" (mis. galeri apple.com). Klik dot ke-j
//    menggeser semua track di section itu sebesar (j - dotAwal) * step.
// 2. Dot class: hanya satu item yang memegang class aktif (active/current)
//    dan CSS situs menyembunyikan sisanya. Klik dot memindahkan class itu.
// 3. Hover video: video muted tanpa controls dimainkan saat pointer masuk
//    (animasi karakter/motion yang biasanya dipicu JS situs).
//
// PENTING: fungsi ini disematkan ke output lewat Function.prototype.toString,
// jadi harus benar-benar mandiri: tanpa referensi ke helper/modul di luar
// badan fungsi, dan tanpa sintaks yang butuh transpilasi.
export function initUicRuntime(doc: Document): void {
  const MARK = "uic-runtime";
  const ACTIVE = ["current", "active", "selected", "current-item", "slick-current", "is-active"];

  function parseTranslateX(el: HTMLElement): number | null {
    const t = el.style.transform || "";
    const m = /translate(?:3d)?\(\s*(-?\d+(?:\.\d+)?)px/.exec(t);
    return m ? parseFloat(m[1]!) : null;
  }

  function activeTokens(el: Element): string[] {
    return ACTIVE.filter((c) => el.classList.contains(c));
  }

  type Group = { els: HTMLElement[]; xs: number[]; step: number; tokens: string[] };

  // Kumpulkan grup: saudara sekandung dengan inline translate berjarak seragam.
  function collectGroups(scope: Element, exclude: Element): Group[] {
    const byParent = new Map<Element, HTMLElement[]>();
    for (const el of Array.from(scope.querySelectorAll<HTMLElement>('[style*="translate"]'))) {
      if (exclude.contains(el) || el.contains(exclude)) continue;
      const p = el.parentElement;
      if (!p) continue;
      if (!byParent.has(p)) byParent.set(p, []);
      byParent.get(p)!.push(el);
    }
    const groups: Group[] = [];
    for (const els of byParent.values()) {
      if (els.length < 2) continue;
      const xs = els.map(parseTranslateX);
      if (xs.some((x) => x === null)) continue;
      const diffs: number[] = [];
      for (let i = 1; i < xs.length; i++) diffs.push((xs[i] as number) - (xs[i - 1] as number));
      const sorted = diffs.slice().sort((a, b) => a - b);
      const step = sorted[Math.floor(sorted.length / 2)]!;
      if (Math.abs(step) < 40) continue;
      const matching = diffs.filter((d) => Math.abs(d - step) < 2).length;
      if (matching / diffs.length < 0.6) continue;
      const src = els.find((e) => activeTokens(e).length > 0);
      groups.push({ els, xs: xs as number[], step, tokens: src ? activeTokens(src) : [] });
    }
    return groups;
  }

  function wire(box: HTMLElement, dots: HTMLElement[], groups: Group[]): void {
    // Situs seperti apple.com menganimasikan geser slide lewat JS, bukan CSS,
    // jadi tanpa ini perpindahan terasa melompat. Beri transition hanya pada
    // elemen yang belum punya transition sendiri.
    const view = doc.defaultView;
    if (view) {
      for (const g of groups) {
        for (const el of g.els) {
          if (!parseFloat(view.getComputedStyle(el).transitionDuration || "0")) {
            el.style.transition = "transform 600ms cubic-bezier(0.4, 0, 0.2, 1)";
          }
        }
      }
    }
    const startDot = Math.max(0, dots.findIndex((d) => activeTokens(d).length > 0));
    const dotTokens = activeTokens(dots[startDot]!);
    for (let j = 0; j < dots.length; j++) {
      const dot = dots[j]!;
      dot.style.cursor = "pointer";
      dot.addEventListener("click", (ev) => {
        ev.preventDefault();
        const shiftIdx = j - startDot;
        for (const g of groups) {
          for (let i = 0; i < g.els.length; i++) {
            const el = g.els[i]!;
            el.style.transform = "translate(" + (g.xs[i]! - shiftIdx * g.step) + "px, 0px)";
            if (el.style.getPropertyValue("--progress") !== "") {
              el.style.setProperty("--progress", String(i - shiftIdx));
            }
          }
          if (g.tokens.length) {
            for (const el of g.els) el.classList.remove(...g.tokens);
            const target = g.els[j];
            if (target) target.classList.add(...g.tokens);
          }
        }
        if (dotTokens.length) {
          for (const d of dots) d.classList.remove(...dotTokens);
          dot.classList.add(...dotTokens);
        }
      });
    }
  }

  // Pola class: satu-satunya grup saudara berukuran sama dengan jumlah dot
  // yang tepat satu anggotanya memegang class aktif.
  function wireClassSwap(box: HTMLElement, dots: HTMLElement[], scope: Element): boolean {
    const byParent = new Map<Element, Element[]>();
    for (const el of Array.from(scope.querySelectorAll("*"))) {
      if (box.contains(el) || el.contains(box)) continue;
      const p = el.parentElement;
      if (!p) continue;
      if (!byParent.has(p)) byParent.set(p, []);
      byParent.get(p)!.push(el);
    }
    for (const els of byParent.values()) {
      if (els.length !== dots.length) continue;
      const actives = els.filter((e) => activeTokens(e).length > 0);
      if (actives.length !== 1) continue;
      const tokens = activeTokens(actives[0]!);
      const startDot = Math.max(0, dots.findIndex((d) => activeTokens(d).length > 0));
      const dotTokens = activeTokens(dots[startDot]!);
      for (let j = 0; j < dots.length; j++) {
        const dot = dots[j]!;
        dot.style.cursor = "pointer";
        dot.addEventListener("click", (ev) => {
          ev.preventDefault();
          for (const el of els) el.classList.remove(...tokens);
          els[j]!.classList.add(...tokens);
          if (dotTokens.length) {
            for (const d of dots) d.classList.remove(...dotTokens);
            dot.classList.add(...dotTokens);
          }
        });
      }
      return true;
    }
    return false;
  }

  function dotsOf(box: Element): HTMLElement[] {
    let dots = Array.from(box.querySelectorAll<HTMLElement>("li"));
    if (dots.length < 2) dots = Array.from(box.querySelectorAll<HTMLElement>("button, [role=tab]"));
    return dots.length >= 2 && dots.length <= 30 ? dots : [];
  }

  const candidates = Array.from(doc.querySelectorAll<HTMLElement>(
    '[class*="dotnav"], [class*="dots"], [class*="pagination"], [class*="indicators"], [role="tablist"]',
  )).filter((el) => dotsOf(el).length > 0);

  for (const box of candidates) {
    // Pakai kandidat terdalam saja; lewati yang membungkus kandidat lain.
    if (candidates.some((o) => o !== box && box.contains(o))) continue;
    if (box.getAttribute("data-" + MARK)) continue;
    box.setAttribute("data-" + MARK, "1");
    const dots = dotsOf(box);
    let scope: Element | null = box.parentElement;
    for (let hop = 0; scope && hop < 6; hop++, scope = scope.parentElement) {
      const groups = collectGroups(scope, box);
      // Minimal satu grup harus berukuran sama dengan jumlah dot sebagai
      // bukti dotnav ini memang memetakan grup tersebut.
      if (groups.length && groups.some((g) => g.els.length === dots.length)) {
        wire(box, dots, groups);
        break;
      }
      if (wireClassSwap(box, dots, scope)) break;
    }
  }

  // Hover video: video animasi (muted, tanpa controls, tanpa autoplay)
  // dimainkan saat pointer berada di atas kotaknya dan dijeda saat keluar.
  // Deteksi hover dilakukan GEOMETRIS lewat mousemove di document, bukan
  // mouseenter di elemen, karena video semacam ini kerap tertutup elemen
  // overlay (link tile, pointer-events none, dsb) sehingga event per-elemen
  // tidak pernah sampai. Class "ended" pada wrapper (pola apple.com untuk
  // memudarkan video yang selesai) dilepas saat main dan dipasang lagi saat
  // video benar-benar selesai.
  type VidRec = { v: HTMLVideoElement; wrapper: HTMLElement | null; hadEnded: boolean };
  const vids: VidRec[] = [];
  for (const v of Array.from(doc.querySelectorAll<HTMLVideoElement>("video"))) {
    if (v.controls || v.autoplay) continue;
    if (v.getAttribute("data-" + MARK)) continue;
    v.setAttribute("data-" + MARK, "1");
    v.muted = true;
    const wrapper = v.parentElement;
    const hadEnded = !!wrapper && wrapper.classList.contains("ended");
    if (hadEnded && wrapper) v.addEventListener("ended", () => wrapper.classList.add("ended"));
    vids.push({ v, wrapper, hadEnded });
  }
  if (vids.length) {
    const win = doc.defaultView;
    let mx = -1;
    let my = -1;
    let pending = false;
    doc.addEventListener("mousemove", (ev) => {
      mx = (ev as MouseEvent).clientX;
      my = (ev as MouseEvent).clientY;
      if (pending) return;
      pending = true;
      const schedule = win && win.requestAnimationFrame
        ? win.requestAnimationFrame.bind(win)
        : (fn: () => void) => setTimeout(fn, 50);
      schedule(() => {
        pending = false;
        for (const rec of vids) {
          const r = rec.v.getBoundingClientRect();
          const inside = r.width > 0 && mx >= r.left && mx <= r.right && my >= r.top && my <= r.bottom;
          if (inside && rec.v.paused) {
            if (rec.hadEnded && rec.wrapper) rec.wrapper.classList.remove("ended");
            const p = rec.v.play();
            if (p && typeof p.catch === "function") p.catch(() => {});
          } else if (!inside && !rec.v.paused) {
            rec.v.pause();
          }
        }
      });
    });
  }
}

// Sumber script yang disematkan ke output full page.
export function uicRuntimeSource(): string {
  return "(" + initUicRuntime.toString() + ")(document);";
}
