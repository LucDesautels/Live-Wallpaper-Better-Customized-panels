import type { LiveWallpaperPluginSettings } from "../main";
import { PANEL_REGIONS, defaultPanelEffects } from "./PanelRegions";
import type { PanelEffect } from "./PanelRegions";

export const PANEL_STYLE_ID = "live-wallpaper-panel-effects";
export const PANEL_BODY_CLASS = "live-wallpaper-panels";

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

  for (const region of PANEL_REGIONS) {
    const saved = loaded?.panels?.[region.id];
    panels[region.id] = saved
      ? { ...defaults[region.id], ...saved }
      : { ...defaults[region.id] };
  }

  return {
    enabled: loaded?.enabled ?? false,
    forceTransparentUI: loaded?.forceTransparentUI ?? true,
    tintColor: loaded?.tintColor ?? "#000000",
    panels,
  };
}
