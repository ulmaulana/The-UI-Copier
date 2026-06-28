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

export async function loadHistory(): Promise<HistoryEntry[]> {
  const data = await chrome.storage.local.get(KEY);
  const list = data[KEY];
  return Array.isArray(list) ? (list as HistoryEntry[]) : [];
}

export async function saveEntry(entry: Omit<HistoryEntry, "id" | "ts">): Promise<void> {
  const list = await loadHistory();
  const full: HistoryEntry = {
    ...entry,
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    ts: Date.now(),
  };
  const next = [full, ...list].slice(0, MAX);
  await chrome.storage.local.set({ [KEY]: next });
}

export async function clearHistory(): Promise<void> {
  await chrome.storage.local.remove(KEY);
}
