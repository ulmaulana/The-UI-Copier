export default defineBackground(() => {
  // Buka side panel saat ikon toolbar diklik.
  chrome.sidePanel
    .setPanelBehavior({ openPanelOnActionClick: true })
    .catch((err) => console.error("[ui-copier] setPanelBehavior gagal:", err));
});
