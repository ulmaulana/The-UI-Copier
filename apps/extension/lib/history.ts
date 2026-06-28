export interface HistoryEntry {
  id: string;
  ts: number;
  kind: "element" | "fullpage";
  html: string;
  css: string;
  label: string;
}

const KEY = "ui-copier-history";
const MAX = 20;
// Batas ukuran html per entri (~200 KB). Lebih dari ini disimpan versi terpotong.
const MAX_HTML_CHARS = 200_000;

export async function loadHistory(): Promise<HistoryEntry[]> {
  const data = await chrome.storage.local.get(KEY);
  const list = data[KEY];
  return Array.isArray(list) ? (list as HistoryEntry[]) : [];
}

// Simpan entri ke riwayat. Tidak pernah melempar: jika kuota penuh, entri
// terlama dibuang satu per satu sampai muat, atau sampai hanya entri baru saja.
export async function saveEntry(entry: Omit<HistoryEntry, "id" | "ts">): Promise<void> {
  // Potong html jika terlalu besar untuk menjaga kuota storage.
  const htmlToStore = entry.html.length > MAX_HTML_CHARS
    ? entry.html.slice(0, MAX_HTML_CHARS)
    : entry.html;
  const labelToStore = entry.html.length > MAX_HTML_CHARS
    ? `${entry.label} (truncated)`
    : entry.label;

  const list = await loadHistory();
  const full: HistoryEntry = {
    ...entry,
    html: htmlToStore,
    label: labelToStore,
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    ts: Date.now(),
  };

  let next = [full, ...list].slice(0, MAX);
  // Coba simpan; jika kuota terlampaui, buang entri terlama dan coba lagi.
  while (next.length > 0) {
    try {
      await chrome.storage.local.set({ [KEY]: next });
      return;
    } catch {
      if (next.length === 1) {
        // Hanya entri baru saja sudah tidak muat - batalkan tanpa melempar.
        return;
      }
      next = next.slice(0, next.length - 1);
    }
  }
}

export async function clearHistory(): Promise<void> {
  await chrome.storage.local.remove(KEY);
}
