export default defineBackground(() => {
  // Buka side panel saat ikon toolbar diklik.
  chrome.sidePanel
    .setPanelBehavior({ openPanelOnActionClick: true })
    .catch((err: unknown) => console.error("[ui-copier] setPanelBehavior gagal:", err));
});
