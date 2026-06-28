import { extractElement } from "@ui-copier/core";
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

    chrome.runtime.onMessage.addListener((message: unknown) => {
      if (!isPanelToContent(message)) return;
      if (message.type === "START_PICKER") {
        startPicker(
          (el) => {
            try {
              const { html, css } = extractElement(el);
              send({ type: "PICK_RESULT", html, css });
            } catch (err) {
              send({ type: "ERROR", reason: String(err) });
            }
          },
          () => send({ type: "PICKER_CANCELLED" }),
        );
      } else if (message.type === "CANCEL_PICKER") {
        stopPicker();
      }
      // COPY_FULLPAGE ditangani di M4.
    });
  },
});
