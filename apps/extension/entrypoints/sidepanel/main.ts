import { highlightHtml, highlightCss } from "@ui-copier/core";
import { type ContentToPanel, type PanelToContent } from "@/lib/messages";
import { saveEntry, loadHistory, clearHistory } from "@/lib/history";

const statusEl = document.getElementById("status")!;
const htmlOut = document.querySelector("#html-out code")!;
const cssOut = document.querySelector("#css-out code")!;
const historyEl = document.getElementById("history")!;

function setStatus(text: string): void { statusEl.textContent = text; }

// Render hasil ke area output. Menggunakan highlighter - Copy button membaca
// textContent agar tetap menghasilkan teks bersih tanpa markup highlight.
function renderOutput(html: string, css: string): void {
  htmlOut.innerHTML = highlightHtml(html);
  cssOut.innerHTML = highlightCss(css);
}

async function refreshHistory(): Promise<void> {
  const list = await loadHistory();
  historyEl.innerHTML = "";
  for (const e of list) {
    const li = document.createElement("li");
    li.textContent = `${e.kind} - ${e.label}`;
    li.addEventListener("click", () => renderOutput(e.html, e.css));
    historyEl.appendChild(li);
  }
}

document.getElementById("clear-history")!.addEventListener("click", () => {
  void clearHistory().then(refreshHistory);
});

void refreshHistory();

async function activeTabId(): Promise<number | undefined> {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  return tab?.id;
}

async function sendToContent(msg: PanelToContent): Promise<void> {
  const id = await activeTabId();
  if (id == null) { setStatus("Tidak ada tab aktif."); return; }
  try {
    await chrome.tabs.sendMessage(id, msg);
  } catch {
    setStatus("Tidak bisa menghubungi halaman. Muat ulang halaman lalu coba lagi.");
  }
}

document.getElementById("pick")!.addEventListener("click", () => {
  setStatus("Arahkan ke elemen lalu klik. Esc untuk batal.");
  void sendToContent({ type: "START_PICKER" });
});

document.getElementById("fullpage")!.addEventListener("click", () => {
  setStatus("Menyalin seluruh halaman...");
  void sendToContent({ type: "COPY_FULLPAGE" });
});

chrome.runtime.onMessage.addListener((message: ContentToPanel) => {
  if (message.type === "PICK_RESULT") {
    renderOutput(message.html, message.css);
    setStatus("Elemen tersalin. Klik Copy untuk menyalin.");
    void saveEntry({ kind: "element", html: message.html, css: message.css, label: `${message.html.length} char` }).then(refreshHistory);
  } else if (message.type === "PICKER_CANCELLED") {
    setStatus("Dibatalkan.");
  } else if (message.type === "FULLPAGE_RESULT") {
    renderOutput(message.html, "");
    setStatus("Halaman tersalin. Klik Copy pada HTML.");
    void saveEntry({ kind: "fullpage", html: message.html, css: "", label: `${message.html.length} char` }).then(refreshHistory);
  } else if (message.type === "ERROR") {
    setStatus(`Gagal: ${message.reason}`);
  }
});

for (const btn of Array.from(document.querySelectorAll<HTMLButtonElement>(".copy"))) {
  btn.addEventListener("click", async () => {
    const target = document.getElementById(btn.dataset.target!)!;
    try {
      await navigator.clipboard.writeText(target.textContent ?? "");
      btn.textContent = "Tersalin";
      setTimeout(() => (btn.textContent = "Copy"), 1200);
    } catch {
      setStatus("Clipboard ditolak. Pilih teks dan salin manual.");
    }
  });
}

function isRestrictedUrl(url: string | undefined): boolean {
  if (!url) return true;
  return /^(chrome|edge|about|chrome-extension|devtools):/.test(url)
    || url.startsWith("https://chromewebstore.google.com")
    || url.startsWith("https://chrome.google.com/webstore");
}

async function refreshAvailability(): Promise<void> {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  const restricted = isRestrictedUrl(tab?.url);
  for (const id of ["pick", "fullpage"]) {
    (document.getElementById(id) as HTMLButtonElement).disabled = restricted;
  }
  if (restricted) setStatus("Halaman ini tidak bisa diakses extension. Buka website biasa.");
}

void refreshAvailability();
chrome.tabs.onActivated.addListener(() => void refreshAvailability());
