// Kontrak pesan antar-script. Discriminated union, bertipe eksplisit.
export type PanelToContent =
  | { type: "START_PICKER" }
  | { type: "CANCEL_PICKER" }
  | { type: "COPY_FULLPAGE" };

export type ContentToPanel =
  | { type: "PICK_RESULT"; html: string; css: string }
  | { type: "FULLPAGE_RESULT"; html: string }
  | { type: "PICKER_CANCELLED" }
  | { type: "ERROR"; reason: string };

const PANEL_TYPES = new Set(["START_PICKER", "CANCEL_PICKER", "COPY_FULLPAGE"]);
const CONTENT_TYPES = new Set(["PICK_RESULT", "FULLPAGE_RESULT", "PICKER_CANCELLED", "ERROR"]);

export function isPanelToContent(x: unknown): x is PanelToContent {
  return typeof x === "object" && x !== null && PANEL_TYPES.has((x as { type?: string }).type ?? "");
}

export function isContentToPanel(x: unknown): x is ContentToPanel {
  return typeof x === "object" && x !== null && CONTENT_TYPES.has((x as { type?: string }).type ?? "");
}
