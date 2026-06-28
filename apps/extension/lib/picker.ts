// Overlay highlight + penanganan event picker. Hanya logika DOM event,
// tidak ada chrome.* di sini.
let overlay: HTMLDivElement | null = null;
let onPickCb: ((el: Element) => void) | null = null;
let onCancelCb: (() => void) | null = null;
let current: Element | null = null;

function ensureOverlay(): HTMLDivElement {
  if (overlay) return overlay;
  const el = document.createElement("div");
  el.style.cssText = [
    "position:fixed", "pointer-events:none", "z-index:2147483647",
    "border:2px solid #2d78dc", "background:rgba(45,120,220,0.15)",
    "border-radius:2px", "transition:all 40ms ease", "box-sizing:border-box",
  ].join(";");
  document.documentElement.appendChild(el);
  overlay = el;
  return el;
}

function moveOverlayTo(el: Element): void {
  const r = el.getBoundingClientRect();
  const o = ensureOverlay();
  o.style.top = `${r.top}px`;
  o.style.left = `${r.left}px`;
  o.style.width = `${r.width}px`;
  o.style.height = `${r.height}px`;
}

function onMouseMove(e: MouseEvent): void {
  const target = e.target as Element | null;
  if (!target || target === overlay) return;
  current = target;
  moveOverlayTo(target);
}

function onClick(e: MouseEvent): void {
  // Alt+klik: teruskan klik ke halaman supaya user bisa berinteraksi dulu
  // (mis. membuka dropdown/menu) sebelum menyalin. Picker tetap aktif;
  // klik biasa berikutnya yang akan menyalin elemen yang sedang di-hover.
  if (e.altKey) return;
  e.preventDefault();
  e.stopPropagation();
  const target = current ?? (e.target as Element);
  const cb = onPickCb;
  stopPicker();
  if (target && cb) cb(target);
}

function onKeyDown(e: KeyboardEvent): void {
  if (e.key === "Escape") {
    const cb = onCancelCb;
    stopPicker();
    cb?.();
  }
}

export function startPicker(onPick: (el: Element) => void, onCancel: () => void): void {
  stopPicker();
  onPickCb = onPick;
  onCancelCb = onCancel;
  ensureOverlay();
  document.addEventListener("mousemove", onMouseMove, true);
  document.addEventListener("click", onClick, true);
  document.addEventListener("keydown", onKeyDown, true);
}

export function stopPicker(): void {
  document.removeEventListener("mousemove", onMouseMove, true);
  document.removeEventListener("click", onClick, true);
  document.removeEventListener("keydown", onKeyDown, true);
  overlay?.remove();
  overlay = null;
  current = null;
  onPickCb = null;
  onCancelCb = null;
}
