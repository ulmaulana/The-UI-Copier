import { defineConfig } from "wxt";

export default defineConfig({
  manifest: {
    name: "UI Copier",
    description: "Salin UI website jadi HTML + CSS bersih.",
    permissions: ["sidePanel", "scripting", "storage", "activeTab"],
    host_permissions: ["<all_urls>"],
    action: {},
    side_panel: { default_path: "sidepanel.html" },
  },
});
