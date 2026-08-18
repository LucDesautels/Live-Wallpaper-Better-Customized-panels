export interface PanelEffect {
  enabled: boolean;
  blur: number;
  opacity: number;
  brightness: number;
  contrast: number;
}

export interface PanelRegionDef {
  id: string;
  name: string;
  desc: string;
  /** Elements that receive this region's tint and backdrop filter. */
  selectors: string[];
  /** Children that paint their own theme background and have to be cleared for the region's tint to show. Only cleared while the region is enabled. */
  innerSelectors?: string[];
  defaults: PanelEffect;
}

function effect(blur: number,opacity: number,brightness = 100,contrast = 100,enabled = true): PanelEffect {
  return { enabled, blur, opacity, brightness, contrast };
}

export const PANEL_REGIONS: PanelRegionDef[] = [
  {
    id: "notes",
    name: "Markdown notes",
    desc: "The editing/reading surface of a normal note.",
    selectors: ['.workspace-split.mod-root .workspace-leaf-content[data-type="markdown"]'],
    defaults: effect(0, 30),
  },
  {
    id: "canvasBoard",
    name: "Canvas board background",
    desc: "The empty board a canvas file is drawn on, behind the cards.",
    selectors: [".workspace-split.mod-root .canvas-wrapper"],
    defaults: effect(0, 20),
  },
  {
    id: "canvasCards",
    name: "Canvas cards (nodes)",
    desc: "The individual cards sitting on a canvas board.",
    selectors: [".workspace-split.mod-root .canvas-node-container"],
    innerSelectors: [
      ".canvas-node-content",
      ".canvas-node-content.markdown-embed",
      ".canvas-node-content .markdown-embed-content",
      ".canvas-node-content .markdown-preview-view",
    ],
    defaults: effect(8, 55),
  },
  {
    id: "otherViews",
    name: "Other views (PDF, graph, bases…)",
    desc: "Any other kind of tab opened in the main area.",
    selectors: [
      '.workspace-split.mod-root .workspace-leaf-content:not([data-type="markdown"]):not([data-type="canvas"])',
    ],
    defaults: effect(0, 30),
  },
  {
    id: "tabBar",
    name: "Tab bar",
    desc: "The row of note tabs above the note area.",
    selectors: [".workspace-split.mod-root .workspace-tab-header-container"],
    defaults: effect(4, 40),
  },
  {
    id: "titleBar",
    name: "Window title bar",
    desc: "The strip at the very top of the window with the window controls.",
    selectors: [".titlebar"],
    defaults: effect(4, 40),
  },
  {
    id: "leftRibbon",
    name: "Left ribbon (icon bar)",
    desc: "The narrow icon bar on the far left edge of the window.",
    selectors: [".workspace-ribbon.mod-left"],
    defaults: effect(8, 45),
  },
  {
    id: "leftSidebar",
    name: "Left sidebar (files, search)",
    desc: "The panel holding the file explorer, search and tags.",
    selectors: [".workspace-split.mod-left-split", ".workspace-drawer.mod-left"],
    defaults: effect(4, 40),
  },
  {
    id: "rightSidebar",
    name: "Right sidebar (outline, backlinks)",
    desc: "The panel holding the outline, backlinks and graph views.",
    selectors: [".workspace-split.mod-right-split", ".workspace-drawer.mod-right"],
    defaults: effect(4, 40),
  },
  {
    id: "rightRibbon",
    name: "Right ribbon",
    desc: "The narrow icon bar on the far right edge (hidden in most setups).",
    selectors: [".workspace-ribbon.mod-right"],
    defaults: effect(8, 45),
  },
  {
    id: "statusBar",
    name: "Status bar",
    desc: "The word count / backlink strip in the bottom right corner.",
    selectors: [".status-bar"],
    defaults: effect(4, 40),
  },
  {
    id: "modal",
    name: "Modals and dialogs",
    desc: "Settings windows, prompts and other dialog boxes. Enabling this clears Obsidian's dim layer behind dialogs, so use the tint below instead of the modal dim in the transparency tab.",
    selectors: [".modal", ".prompt"],
    innerSelectors: [
      ".modal-container",
      ".modal-bg",
      ".modal-content",
      ".modal .vertical-tab-header",
      ".modal .vertical-tab-content-container",
      ".prompt-results",
    ],
    defaults: effect(12, 60),
  },
  {
    id: "menu",
    name: "Menus, popovers and suggestions",
    desc: "Right-click menus, autocomplete lists and hover previews.",
    selectors: [".menu", ".suggestion-container", ".hover-popover"],
    innerSelectors: [".hover-popover .markdown-embed", ".suggestion"],
    defaults: effect(8, 60),
  },
];

/** Which surface of a matched tab a file rule replaces. */
export type FileRuleTarget = "view" | "canvasBoard" | "canvasCards";

export const FILE_RULE_TARGETS: Record<FileRuleTarget, string> = {
  view: "Whole view (and canvas cards)",
  canvasBoard: "Canvas board only",
  canvasCards: "Canvas cards only",
};

/** A per-file override, matched against the vault-relative path of the open file. */
export interface FileRule extends PanelEffect {
  pattern: string;
  target: FileRuleTarget;
}

export function defaultFileRule(): FileRule {
  return { pattern: "", enabled: true, target: "view", blur: 8, opacity: 55, brightness: 100, contrast: 100 };
}

/**
 * An area the user captured with the element picker, targeting any element in
 * the interface rather than one of the built-in regions.
 */
export interface CustomRegion extends PanelEffect {
  name: string;
  selector: string;
  /** Leave the element's own colour alone and only add the backdrop filter. */
  keepOwnBackground: boolean;
}

export function defaultCustomRegion(name: string,selector: string): CustomRegion {
  return {
    name,
    selector,
    enabled: true,
    keepOwnBackground: false,
    blur: 8,
    opacity: 55,
    brightness: 100,
    contrast: 100,
  };
}

export function defaultPanelEffects(): Record<string, PanelEffect> {
  const panels: Record<string, PanelEffect> = {};
  for (const region of PANEL_REGIONS) {
    panels[region.id] = { ...region.defaults };
  }
  return panels;
}

export function getRegion(id: string): PanelRegionDef | undefined {
  return PANEL_REGIONS.find((region) => region.id === id);
}
