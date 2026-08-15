import { App, PluginSettingTab, Setting, Notice } from "obsidian";
import type LiveWallpaperPlugin from "../main";
import { PANEL_REGIONS, defaultPanelEffects } from "../Styles/PanelRegions";
import type { PanelEffect, PanelRegionDef } from "../Styles/PanelRegions";
import { applyPanelEffects, removePanelEffects, normalizePanelEffects } from "../Styles/PanelEffects";
import WallpaperApplier from "../Wallpaper/WallpaperApplier";

type PanelField = "blur" | "opacity" | "brightness" | "contrast";

interface SliderSpec {
  field: PanelField;
  name: string;
  desc: string;
  min: number;
  max: number;
  step: number;
  unit: string;
}

const SLIDERS: SliderSpec[] = [
  {
    field: "blur",
    name: "Blur radius",
    desc: "How strongly the wallpaper is blurred behind this area.",
    min: 0,
    max: 40,
    step: 1,
    unit: "px",
  },
  {
    field: "opacity",
    name: "Tint opacity",
    desc: "How much tint colour is laid over the wallpaper here. 0% shows the wallpaper untouched, 100% hides it completely.",
    min: 0,
    max: 100,
    step: 1,
    unit: "%",
  },
  {
    field: "brightness",
    name: "Brightness",
    desc: "Brightness of the wallpaper behind this area (100% = unchanged).",
    min: 20,
    max: 200,
    step: 1,
    unit: "%",
  },
  {
    field: "contrast",
    name: "Contrast",
    desc: "Contrast of the wallpaper behind this area (100% = unchanged).",
    min: 0,
    max: 200,
    step: 1,
    unit: "%",
  },
];

export class PanelEffectsSettingsTab extends PluginSettingTab {
  plugin: LiveWallpaperPlugin;
  private readonly openRegions = new Set<string>();

  constructor(app: App, plugin: LiveWallpaperPlugin) {
    super(app, plugin);
    this.plugin = plugin;
  }

  private refresh() {
    for (const win of this.plugin.windows) {
      applyPanelEffects(win.document, this.plugin.settings);
    }
    this.plugin.debouncedSave();
  }

  private async reloadWallpaper() {
    for (const win of this.plugin.windows) {
      await WallpaperApplier.applyWallpaper(this.plugin, true, win.document);
    }
  }

  display(): void {
    const { containerEl } = this;
    containerEl.empty();
    this.plugin.settings.panelEffects = normalizePanelEffects(this.plugin.settings.panelEffects);
    const config = this.plugin.settings.panelEffects;

    new Setting(containerEl).setName("Per-panel effects").setHeading();

    const intro = containerEl.createEl("p", { cls: "live-wallpaper-panel-intro" });
    intro.setText(
      "Give every part of the interface its own blur, tint, brightness and contrast over the wallpaper. " +
        "While this is on, the wallpaper is moved behind the interface at full opacity and each area below controls how it looks through that area."
    );

    new Setting(containerEl)
      .setName("Enable per-panel effects")
      .setDesc("Turn on individual blur/tint/brightness/contrast for each part of the window.")
      .addToggle((toggle) => {
        toggle.setValue(config.enabled).onChange(async (value) => {
          config.enabled = value;
          await this.plugin.saveSettings();
          for (const win of this.plugin.windows) {
            if (value) applyPanelEffects(win.document, this.plugin.settings);
            else removePanelEffects(win.document);
          }
          await this.reloadWallpaper();
          if (value && this.plugin.settings.currentWallpaper.blurRadius > 0) {
            new Notice(
              `Base blur is ${this.plugin.settings.currentWallpaper.blurRadius}px and still applies under every panel. Set it to 0 below for full per-panel control.`,
              8000
            );
          }
          this.display();
        });
      });

    if (!config.enabled) {
      containerEl.createEl("p", {
        cls: "live-wallpaper-panel-intro",
        text: "Enable the option above to configure each area of the interface.",
      });
      return;
    }

    new Setting(containerEl)
      .setName("Make the interface transparent")
      .setDesc(
        "Clears the theme's own panel backgrounds so the wallpaper is actually visible through them. Turn this off if you handle transparency yourself in the Transparency settings tab."
      )
      .addToggle((toggle) => {
        toggle.setValue(config.forceTransparentUI).onChange(async (value) => {
          config.forceTransparentUI = value;
          this.refresh();
        });
      });

    new Setting(containerEl)
      .setName("Tint colour")
      .setDesc("The colour laid over the wallpaper by each area's tint opacity.")
      .addColorPicker((picker) => {
        picker.setValue(config.tintColor || "#000000").onChange(async (value) => {
          config.tintColor = value;
          this.refresh();
        });
      })
      .addExtraButton((btn) => {
        btn
          .setIcon("rotate-ccw")
          .setTooltip("Reset to black")
          .onClick(async () => {
            config.tintColor = "#000000";
            this.refresh();
            this.display();
          });
      });

    this.renderBaseLayer(containerEl);

    new Setting(containerEl).setName("Areas of the interface").setHeading();

    new Setting(containerEl)
      .setName("Reset every area")
      .setDesc("Restore all areas to their default blur, tint, brightness and contrast.")
      .addButton((btn) => {
        btn
          .setButtonText("Reset all")
          .setWarning()
          .onClick(async () => {
            config.panels = defaultPanelEffects();
            this.refresh();
            this.display();
          });
      });

    for (const region of PANEL_REGIONS) {
      this.renderRegion(containerEl, region);
    }
  }

  /**
   * The wallpaper container's own filter still sits under every panel, so it is
   * mirrored here to keep the whole workflow on one tab.
   */
  private renderBaseLayer(containerEl: HTMLElement) {
    new Setting(containerEl).setName("Base layer").setHeading();

    containerEl.createEl("p", {
      cls: "live-wallpaper-panel-intro",
      text: "Applied to the whole wallpaper before any panel effect. Every area below stacks on top of these values, so keep the base blur at 0 if you want areas set to 0px to stay sharp. These are the same sliders as in General settings.",
    });

    const base: Array<{ key: "blurRadius" | "brightness" | "contrast"; name: string; min: number; max: number; unit: string }> = [
      { key: "blurRadius", name: "Base blur", min: 0, max: 20, unit: "px" },
      { key: "brightness", name: "Base brightness", min: 20, max: 130, unit: "%" },
      { key: "contrast", name: "Base contrast", min: 0, max: 200, unit: "%" },
    ];

    for (const item of base) {
      const setting = new Setting(containerEl).setName(item.name);
      setting.addSlider((slider) => {
        slider
          .setInstant(true)
          .setLimits(item.min, item.max, 1)
          .setValue(this.plugin.settings.currentWallpaper[item.key])
          .onChange(async (value) => {
            this.plugin.settings.currentWallpaper[item.key] = value;
            valueEl.setText(`${value}${item.unit}`);
            this.plugin.debouncedApplyWallpaper();
            this.plugin.debouncedSave();
          });
      });
      const valueEl = setting.controlEl.createSpan({
        cls: "live-wallpaper-slider-value",
        text: `${this.plugin.settings.currentWallpaper[item.key]}${item.unit}`,
      });
    }
  }

  private renderRegion(containerEl: HTMLElement, region: PanelRegionDef) {
    const config = this.plugin.settings.panelEffects;
    const panel = config.panels[region.id];
    if (!panel) return;

    const details = containerEl.createEl("details", {
      cls: "live-wallpaper-panel-region",
    });
    details.open = this.openRegions.has(region.id);
    details.addEventListener("toggle", () => {
      if (details.open) this.openRegions.add(region.id);
      else this.openRegions.delete(region.id);
    });

    const summary = details.createEl("summary", {
      cls: "live-wallpaper-panel-summary",
    });
    summary.createSpan({ cls: "live-wallpaper-panel-title", text: region.name });
    const summaryValues = summary.createSpan({
      cls: "live-wallpaper-panel-values",
      text: this.summaryText(panel),
    });

    const body = details.createDiv({ cls: "live-wallpaper-panel-body" });

    new Setting(body)
      .setName("Apply effects here")
      .setDesc(
        `${region.desc} When off, this area gets no tint or blur of its own.`
      )
      .addToggle((toggle) => {
        toggle.setValue(panel.enabled).onChange(async (value) => {
          panel.enabled = value;
          summaryValues.setText(this.summaryText(panel));
          this.refresh();
        });
      });

    for (const spec of SLIDERS) {
      const setting = new Setting(body).setName(spec.name).setDesc(spec.desc);
      setting.addSlider((slider) => {
        slider
          .setInstant(true)
          .setLimits(spec.min, spec.max, spec.step)
          .setValue(panel[spec.field])
          .onChange(async (value) => {
            panel[spec.field] = value;
            valueEl.setText(`${value}${spec.unit}`);
            summaryValues.setText(this.summaryText(panel));
            this.refresh();
          });
      });
      const valueEl = setting.controlEl.createSpan({
        cls: "live-wallpaper-slider-value",
        text: `${panel[spec.field]}${spec.unit}`,
      });
    }

    new Setting(body).addButton((btn) => {
      btn
        .setButtonText("Reset this area")
        .setIcon("rotate-ccw")
        .onClick(async () => {
          config.panels[region.id] = { ...region.defaults };
          this.refresh();
          this.display();
        });
    });
  }

  private summaryText(panel: PanelEffect): string {
    if (!panel.enabled) return "off";
    const parts = [`blur ${panel.blur}px`, `tint ${panel.opacity}%`];
    if (panel.brightness !== 100) parts.push(`bright ${panel.brightness}%`);
    if (panel.contrast !== 100) parts.push(`contrast ${panel.contrast}%`);
    return parts.join(" · ");
  }
}
