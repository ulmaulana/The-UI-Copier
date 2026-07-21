import { extractElement, extractFullPage, settlePage, wrapDocument } from "@ui-copier/core";
import { startPicker, stopPicker } from "@/lib/picker";
import { isPanelToContent, type ContentToPanel } from "@/lib/messages";

export default defineContentScript({
  matches: ["<all_urls>"],
  main() {
    // Guard re-injeksi: jangan pasang listener dua kali.
    const w = window as unknown as { __uiCopierInjected?: boolean };
    if (w.__uiCopierInjected) return;
    w.__uiCopierInjected = true;

    function send(msg: ContentToPanel): void {
      chrome.runtime.sendMessage(msg).catch(() => { /* panel mungkin tertutup */ });
    }

    // Keamanan pesan: ekstensi ini tidak mendaftarkan `externally_connectable`
    // di manifest, sehingga hanya content script / background milik ekstensi
    // sendiri yang dapat menjangkau listener ini. Script halaman tidak dapat
    // memanggil chrome.runtime.onMessage ke sini.
    chrome.runtime.onMessage.addListener((message: unknown) => {
      if (!isPanelToContent(message)) return;
      if (message.type === "START_PICKER") {
        startPicker(
          (el) => {
            try {
              const { html, css } = extractElement(el, location.href);
              send({ type: "PICK_RESULT", html: wrapDocument(html), css });
            } catch (err) {
              send({ type: "ERROR", reason: String(err) });
            }
          },
          () => send({ type: "PICKER_CANCELLED" }),
        );
      } else if (message.type === "CANCEL_PICKER") {
        stopPicker();
      } else if (message.type === "COPY_FULLPAGE") {
        // Gulir dulu seluruh halaman supaya carousel/lazy-load/reveal animation
        // terinisialisasi, baru ambil snapshot. Async, jadi jangan blokir listener.
        void (async () => {
          try {
            await settlePage();
            const html = extractFullPage();
            send({ type: "FULLPAGE_RESULT", html });
          } catch (err) {
            send({ type: "ERROR", reason: String(err) });
          }
        })();
      }
    });
  },
});
