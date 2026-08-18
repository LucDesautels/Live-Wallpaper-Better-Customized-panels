import type LiveWallpaperPlugin from "../main";
import type { LiveWallpaperPluginSettings } from "../main";
import { PANEL_REGIONS, defaultPanelEffects, defaultFileRule, defaultCustomRegion } from "./PanelRegions";
import type { PanelEffect, FileRule, FileRuleTarget, CustomRegion } from "./PanelRegions";

export const PANEL_STYLE_ID = "live-wallpaper-panel-effects";
export const PANEL_BODY_CLASS = "live-wallpaper-panels";
export const FILE_RULE_ATTR = "data-lw-rule";

/** Where a file rule takes over from the generic region rules. */
const RULE_ROOT = ".workspace-split.mod-root .workspace-leaf-content";

/**
 * Elements that paint an opaque theme background between the wallpaper and a
 * panel. They have to be cleared, otherwise a panel's backdrop-filter has
 * nothing but a flat colour to work with.
 *
 * Surfaces owned by a single region (menus, modals, the status bar, ...) are
 * deliberately absent: their own region rule paints them, so a region that is
 * switched off keeps the theme's background instead of turning invisible.
 */
const TRANSPARENT_SELECTORS = [
  ".app-container",
  ".horizontal-main-container",
  ".workspace",
  ".workspace-split",
  ".workspace-tabs",
  ".workspace-tab-container",
  ".workspace-tab-header-container",
  ".workspace-leaf",
  ".workspace-leaf-content",
  ".workspace-drawer",
  ".workspace-drawer-inner",
  ".view-header",
  ".view-content",
  ".markdown-source-view",
  ".markdown-reading-view",
  ".markdown-preview-view",
  ".cm-editor",
  ".cm-scroller",
  ".cm-gutters",
  ".nav-files-container",
  ".nav-header",
];

export function panelEffectsEnabled(settings: LiveWallpaperPluginSettings): boolean {
  return settings.panelEffects?.enabled === true;
}

/**
 * True when the wallpaper has to sit *behind* the interface at full opacity,
 * which is what both the transparency mode and the per-panel effects need.
 */
export function backdropModeEnabled(settings: LiveWallpaperPluginSettings): boolean {
  return settings.AdnvOpend || panelEffectsEnabled(settings);
}

function hexToRgb(hex: string): [number, number, number] {
  const value = (hex || "").trim().replace(/^#/, "");
  const full =
    value.length === 3
      ? value.split("").map((c) => c + c).join("")
      : value;
  if (!/^[0-9a-fA-F]{6}$/.test(full)) return [0, 0, 0];
  return [
    parseInt(full.slice(0, 2), 16),
    parseInt(full.slice(2, 4), 16),
    parseInt(full.slice(4, 6), 16),
  ];
}

function clamp(value: number, min: number, max: number, fallback: number): number {
  if (typeof value !== "number" || Number.isNaN(value)) return fallback;
  return Math.min(max, Math.max(min, value));
}

function buildFilter(panel: PanelEffect): string {
  const parts: string[] = [];
  const blur = clamp(panel.blur, 0, 100, 0);
  const brightness = clamp(panel.brightness, 0, 300, 100);
  const contrast = clamp(panel.contrast, 0, 300, 100);

  if (blur > 0) parts.push(`blur(${blur}px)`);
  if (brightness !== 100) parts.push(`brightness(${brightness}%)`);
  if (contrast !== 100) parts.push(`contrast(${contrast}%)`);

  return parts.length > 0 ? parts.join(" ") : "none";
}

function scope(selectors: string[]): string {
  return selectors
    .map((selector) => `body.${PANEL_BODY_CLASS} ${selector}`)
    .join(",\n");
}

function buildRegionRule(selectors: string[],panel: PanelEffect,tint: [number, number, number]): string {
  const filter = buildFilter(panel);
  const alpha = clamp(panel.opacity, 0, 100, 0) / 100;

  return `${scope(selectors)} {
  background-color: rgba(${tint[0]}, ${tint[1]}, ${tint[2]}, ${alpha}) !important;
  -webkit-backdrop-filter: ${filter} !important;
  backdrop-filter: ${filter} !important;
}`;
}

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/**
 * Patterns are matched against the vault-relative path:
 *   "Work/Dashboard.canvas"  exact file
 *   "Work/"                  everything in that folder
 *   "*.canvas"               every canvas file
 *   "Dashboard.canvas"       matches by file name in any folder
 */
export function matchesPattern(path: string, pattern: string): boolean {
  const pat = pattern.trim().toLowerCase().replace(/\\/g, "/");
  if (!pat) return false;

  const target = path.toLowerCase();
  const name = target.slice(target.lastIndexOf("/") + 1);

  if (pat.endsWith("/")) return target.startsWith(pat);

  if (pat.includes("*")) {
    const regex = new RegExp(`^${pat.split("*").map(escapeRegex).join(".*")}$`);
    if (regex.test(target)) return true;
    return !pat.includes("/") && regex.test(name);
  }

  if (target === pat) return true;
  return !pat.includes("/") && name === pat;
}

const RULE_TARGETS: FileRuleTarget[] = ["view", "canvasBoard", "canvasCards"];

/** A "whole view" rule also owns the cards, so both targets can resolve to it. */
function ruleCovers(rule: FileRule, target: FileRuleTarget): boolean {
  if (rule.target === target) return true;
  return rule.target === "view" && target === "canvasCards";
}

/**
 * Indices of the rules that win for this path — at most one per target, first
 * match wins within each. Returned as the whitespace-separated word list that
 * the [attr~="n"] selectors match against.
 */
export function findMatchingRules(settings: LiveWallpaperPluginSettings,path: string | undefined): number[] {
  const rules = settings.panelEffects?.fileRules;
  if (!path || !rules) return [];

  const winners = new Set<number>();
  for (const target of RULE_TARGETS) {
    const index = rules.findIndex(
      (rule) => rule.enabled && ruleCovers(rule, target) && matchesPattern(path, rule.pattern)
    );
    if (index >= 0) winners.add(index);
  }
  return [...winners].sort((a, b) => a - b);
}

/**
 * Stamps the matching rule index onto each open tab so the generated CSS can
 * target individual files. Obsidian gives us no path attribute of its own.
 */
export function tagFileRules(plugin: LiveWallpaperPlugin) {
  const active = panelEffectsEnabled(plugin.settings);

  plugin.app.workspace.iterateAllLeaves((leaf) => {
    const view = leaf.view as { containerEl?: HTMLElement; file?: { path?: string } } | undefined;
    const container = view?.containerEl;
    if (!container) return;

    const target = container.closest(".workspace-leaf-content") ?? container;
    const matched = active ? findMatchingRules(plugin.settings, view?.file?.path) : [];

    if (matched.length > 0) target.setAttribute(FILE_RULE_ATTR, matched.join(" "));
    else target.removeAttribute(FILE_RULE_ATTR);
  });
}

export function clearFileRuleTags(doc: Document) {
  doc.querySelectorAll(`[${FILE_RULE_ATTR}]`).forEach((el) => {
    el.removeAttribute(FILE_RULE_ATTR);
  });
}

export function isValidSelector(selector: string): boolean {
  const value = selector.trim();
  if (!value) return false;
  try {
    document.createDocumentFragment().querySelector(value);
    return true;
  } catch {
    return false;
  }
}

function buildCustomRegionCss(regions: CustomRegion[],tint: [number, number, number]): string[] {
  const blocks: string[] = [];

  for (const region of regions) {
    if (!region.enabled || !isValidSelector(region.selector)) continue;

    // Same extra body class as file rules, so a captured element outranks the
    // built-in region it happens to sit inside.
    const selector = `body.${PANEL_BODY_CLASS}.live-wallpaper-active ${region.selector.trim()}`;
    const filter = buildFilter(region);
    const alpha = clamp(region.opacity, 0, 100, 0) / 100;
    const background = region.keepOwnBackground
      ? ""
      : `
  background-color: rgba(${tint[0]}, ${tint[1]}, ${tint[2]}, ${alpha}) !important;`;

    blocks.push(`${selector} {${background}
  -webkit-backdrop-filter: ${filter} !important;
  backdrop-filter: ${filter} !important;
}`);
  }

  return blocks;
}

function buildFileRuleCss(rules: FileRule[],tint: [number, number, number]): string[] {
  const blocks: string[] = [];

  rules.forEach((rule, index) => {
    if (!rule.enabled || !rule.pattern.trim()) return;

    // The extra body class outranks every region rule on the same element.
    const base = `body.${PANEL_BODY_CLASS}.live-wallpaper-active ${RULE_ROOT}[${FILE_RULE_ATTR}~="${index}"]`;
    const filter = buildFilter(rule);
    const alpha = clamp(rule.opacity, 0, 100, 0) / 100;
    const selectors: string[] = [];

    // A canvas paints through its board and cards, never the tab itself, so a
    // "whole view" rule lands on the cards there instead of tinting twice.
    if (rule.target === "view") {
      selectors.push(`${base}:not([data-type="canvas"])`, `${base} .canvas-node-container`);
    }
    if (rule.target === "canvasBoard") {
      selectors.push(`${base} .canvas-wrapper`);
    }
    if (rule.target === "canvasCards") {
      selectors.push(`${base} .canvas-node-container`);
    }

    blocks.push(`${selectors.join(",\n")} {
  background-color: rgba(${tint[0]}, ${tint[1]}, ${tint[2]}, ${alpha}) !important;
  -webkit-backdrop-filter: ${filter} !important;
  backdrop-filter: ${filter} !important;
}`);
  });

  return blocks;
}

export function buildPanelEffectsCss(settings: LiveWallpaperPluginSettings): string {
  const config = settings.panelEffects;
  if (!config || !config.enabled) return "";

  const blocks: string[] = [];

  if (config.forceTransparentUI) {
    const scoped = TRANSPARENT_SELECTORS
      .map((selector) => `body.live-wallpaper-active ${selector}`)
      .join(",\n");
    blocks.push(`${scoped} {\n  background-color: transparent !important;\n}`);
  }

  const tint = hexToRgb(config.tintColor);
  const panels = config.panels || {};

  for (const region of PANEL_REGIONS) {
    const panel = panels[region.id];
    if (!panel || !panel.enabled) continue;
    if (config.forceTransparentUI && region.innerSelectors?.length) {
      blocks.push(`${scope(region.innerSelectors)} {\n  background-color: transparent !important;\n}`);
    }
    blocks.push(buildRegionRule(region.selectors, panel, tint));
  }

  // Emitted after the built-in regions so both win any specificity tie.
  blocks.push(...buildCustomRegionCss(config.customRegions || [], tint));
  blocks.push(...buildFileRuleCss(config.fileRules || [], tint));

  return blocks.join("\n\n");
}

export function applyPanelEffects(doc: Document,settings: LiveWallpaperPluginSettings) {
  const css = buildPanelEffectsCss(settings);

  if (!css) {
    removePanelEffects(doc);
    return;
  }

  let style = doc.getElementById(PANEL_STYLE_ID) as HTMLStyleElement | null;
  if (!style) {
    style = doc.createElement("style");
    style.id = PANEL_STYLE_ID;
    doc.head.appendChild(style);
  }
  style.textContent = css;
  doc.body.classList.add(PANEL_BODY_CLASS);
}

export function removePanelEffects(doc: Document) {
  doc.getElementById(PANEL_STYLE_ID)?.remove();
  doc.body.classList.remove(PANEL_BODY_CLASS);
}

/**
 * Fills in regions that are missing from saved data (older installs, or
 * regions added by a later version) without touching DEFAULT_SETTINGS.
 */
export function normalizePanelEffects(loaded: LiveWallpaperPluginSettings["panelEffects"] | undefined): LiveWallpaperPluginSettings["panelEffects"] {
  const defaults = defaultPanelEffects();
  const panels: Record<string, PanelEffect> = {};

  // "editor" covered every kind of tab before it was split per view type.
  const legacyEditor = loaded?.panels?.editor;
  const inherits = new Set(["notes", "canvasBoard", "otherViews"]);

  for (const region of PANEL_REGIONS) {
    const saved = loaded?.panels?.[region.id] ?? (inherits.has(region.id) ? legacyEditor : undefined);
    panels[region.id] = saved
      ? { ...defaults[region.id], ...saved }
      : { ...defaults[region.id] };
  }

  const fileRules = (loaded?.fileRules ?? [])
    .filter((rule): rule is FileRule => typeof rule?.pattern === "string")
    .map((rule) => ({ ...defaultFileRule(), ...rule }));

  const customRegions = (loaded?.customRegions ?? [])
    .filter((region): region is CustomRegion => typeof region?.selector === "string")
    .map((region) => ({ ...defaultCustomRegion(region.name ?? "", region.selector), ...region }));

  return {
    enabled: loaded?.enabled ?? false,
    forceTransparentUI: loaded?.forceTransparentUI ?? true,
    tintColor: loaded?.tintColor ?? "#000000",
    panels,
    fileRules,
    customRegions,
  };
}
