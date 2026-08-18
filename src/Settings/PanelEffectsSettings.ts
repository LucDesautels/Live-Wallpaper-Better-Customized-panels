import { App, PluginSettingTab, Setting, Notice } from "obsidian";
import type LiveWallpaperPlugin from "../main";
import { PANEL_REGIONS, defaultPanelEffects, defaultFileRule, defaultCustomRegion, FILE_RULE_TARGETS } from "../Styles/PanelRegions";
import type { PanelEffect, PanelRegionDef, FileRuleTarget, CustomRegion } from "../Styles/PanelRegions";
import { applyPanelEffects, removePanelEffects, normalizePanelEffects, tagFileRules, isValidSelector } from "../Styles/PanelEffects";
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
    tagFileRules(this.plugin);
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

    this.renderCustomRegions(containerEl);
    this.renderFileRules(containerEl);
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

    this.renderSliders(body, panel, summaryValues);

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

  private renderSliders(body: HTMLElement,target: PanelEffect,summaryValues: HTMLElement) {
    for (const spec of SLIDERS) {
      const setting = new Setting(body).setName(spec.name).setDesc(spec.desc);
      setting.addSlider((slider) => {
        slider
          .setInstant(true)
          .setLimits(spec.min, spec.max, spec.step)
          .setValue(target[spec.field])
          .onChange(async (value) => {
            target[spec.field] = value;
            valueEl.setText(`${value}${spec.unit}`);
            summaryValues.setText(this.summaryText(target));
            this.refresh();
          });
      });
      const valueEl = setting.controlEl.createSpan({
        cls: "live-wallpaper-slider-value",
        text: `${target[spec.field]}${spec.unit}`,
      });
    }
  }

  private renderCustomRegions(containerEl: HTMLElement) {
    const config = this.plugin.settings.panelEffects;

    new Setting(containerEl).setName("Custom areas").setHeading();

    containerEl.createEl("p", {
      cls: "live-wallpaper-panel-intro",
      text:
        "Anything the built-in areas do not cover — calendar events, kanban columns, plugin panes. " +
        "Use the picker to point at it instead of writing CSS: the settings window closes, you hover the part you want, " +
        "arrow up/down to grow or shrink the selection, then click to capture it.",
    });

    new Setting(containerEl)
      .setName("Pick an element")
      .setDesc("Also available as the \"Pick an element to style\" command, so you can give it a hotkey.")
      .addButton((btn) => {
        btn
          .setButtonText("Start picking")
          .setIcon("crosshair")
          .setCta()
          .onClick(() => {
            this.plugin.startElementPicker();
          });
      });

    config.customRegions.forEach((region, index) => {
      this.renderCustomRegion(containerEl, region, index);
    });

    if (config.customRegions.length === 0) {
      containerEl.createEl("p", {
        cls: "live-wallpaper-panel-intro",
        text: "No custom areas yet.",
      });
    }
  }

  private renderCustomRegion(containerEl: HTMLElement,region: CustomRegion,index: number) {
    const config = this.plugin.settings.panelEffects;
    const key = `custom:${index}`;

    const details = containerEl.createEl("details", { cls: "live-wallpaper-panel-region" });
    details.open = this.openRegions.has(key);
    details.addEventListener("toggle", () => {
      if (details.open) this.openRegions.add(key);
      else this.openRegions.delete(key);
    });

    const summary = details.createEl("summary", { cls: "live-wallpaper-panel-summary" });
    const title = summary.createSpan({
      cls: "live-wallpaper-panel-title",
      text: region.name || region.selector,
    });
    const summaryValues = summary.createSpan({
      cls: "live-wallpaper-panel-values",
      text: this.summaryText(region),
    });

    const body = details.createDiv({ cls: "live-wallpaper-panel-body" });

    new Setting(body)
      .setName("Name")
      .setDesc("Only used to recognise this area in the list.")
      .addText((text) => {
        text.setValue(region.name).onChange(async (value) => {
          region.name = value;
          title.setText(value || region.selector);
          this.plugin.debouncedSave();
        });
      })
      .addExtraButton((btn) => {
        btn
          .setIcon("cross")
          .setTooltip("Remove this area")
          .onClick(async () => {
            config.customRegions.splice(index, 1);
            this.openRegions.delete(key);
            this.refresh();
            this.display();
          });
      });

    const selectorSetting = new Setting(body)
      .setName("CSS selector")
      .setDesc("Captured by the picker. Edit it if you want to widen or narrow what it covers.");

    const status = selectorSetting.descEl.createDiv({ cls: "live-wallpaper-selector-status" });
    const updateStatus = () => {
      const value = region.selector.trim();
      const valid = isValidSelector(value);
      status.toggleClass("is-invalid", !valid);
      if (!valid) {
        status.setText("Not a valid CSS selector — this area is skipped.");
        return;
      }
      let count = 0;
      try {
        count = activeDocument.querySelectorAll(value).length;
      } 
      catch {
        count = 0;
      }
      status.setText(`Matches ${count} element${count === 1 ? "" : "s"} on screen right now.`);
    };

    selectorSetting.addText((text) => {
      text
        .setPlaceholder(".fc-event")
        .setValue(region.selector)
        .onChange(async (value) => {
          region.selector = value;
          updateStatus();
          this.refresh();
        });
      text.inputEl.addClass("live-wallpaper-selector-input");
    });
    updateStatus();

    new Setting(body)
      .setName("Area active")
      .setDesc("Turn off to keep the area around without applying it.")
      .addToggle((toggle) => {
        toggle.setValue(region.enabled).onChange(async (value) => {
          region.enabled = value;
          summaryValues.setText(this.summaryText(region));
          this.refresh();
        });
      });

    new Setting(body)
      .setName("Keep the element's own colour")
      .setDesc(
        "Adds the blur without repainting the background — use this for things that are already coloured, like calendar events, so they keep their colour."
      )
      .addToggle((toggle) => {
        toggle.setValue(region.keepOwnBackground).onChange(async (value) => {
          region.keepOwnBackground = value;
          this.refresh();
        });
      });

    this.renderSliders(body, region, summaryValues);
  }

  private renderFileRules(containerEl: HTMLElement) {
    const config = this.plugin.settings.panelEffects;

    new Setting(containerEl).setName("Per-file overrides").setHeading();

    containerEl.createEl("p", {
      cls: "live-wallpaper-panel-intro",
      text:
        "Give individual notes or canvases their own look, overriding the areas above. " +
        "The first rule that matches an open file wins, so put the specific ones first. " +
        "On a canvas the override lands on the cards; the board keeps its own setting.",
    });

    const patterns = containerEl.createEl("p", { cls: "live-wallpaper-panel-intro" });
    patterns.appendText("Patterns: ");
    patterns.createEl("code", { text: "Work/Dashboard.canvas" });
    patterns.appendText(" one file · ");
    patterns.createEl("code", { text: "Work/" });
    patterns.appendText(" a whole folder · ");
    patterns.createEl("code", { text: "*.canvas" });
    patterns.appendText(" every file of a type · ");
    patterns.createEl("code", { text: "Log.md" });
    patterns.appendText(" by name in any folder.");

    config.fileRules.forEach((rule, index) => {
      const key = `rule:${index}`;
      const details = containerEl.createEl("details", {
        cls: "live-wallpaper-panel-region",
      });
      details.open = this.openRegions.has(key);
      details.addEventListener("toggle", () => {
        if (details.open) this.openRegions.add(key);
        else this.openRegions.delete(key);
      });

      const summary = details.createEl("summary", {
        cls: "live-wallpaper-panel-summary",
      });
      const title = summary.createSpan({
        cls: "live-wallpaper-panel-title",
        text: rule.pattern.trim() || "New rule",
      });
      const summaryValues = summary.createSpan({
        cls: "live-wallpaper-panel-values",
        text: this.summaryText(rule),
      });

      const body = details.createDiv({ cls: "live-wallpaper-panel-body" });

      new Setting(body)
        .setName("File or folder")
        .setDesc("Vault-relative path, folder ending in a slash, or a * pattern.")
        .addText((text) => {
          text
            .setPlaceholder("Work/Dashboard.canvas")
            .setValue(rule.pattern)
            .onChange(async (value) => {
              rule.pattern = value;
              title.setText(value.trim() || "New rule");
              this.refresh();
            });
        })
        .addExtraButton((btn) => {
          btn
            .setIcon("cross")
            .setTooltip("Remove this rule")
            .onClick(async () => {
              config.fileRules.splice(index, 1);
              this.openRegions.delete(key);
              this.refresh();
              this.display();
            });
        });

      new Setting(body)
        .setName("Applies to")
        .setDesc("Which surface of the matched file this rule replaces.")
        .addDropdown((dropdown) => {
          dropdown
            .addOptions(FILE_RULE_TARGETS)
            .setValue(rule.target)
            .onChange(async (value) => {
              rule.target = value as FileRuleTarget;
              this.refresh();
            });
        });

      new Setting(body)
        .setName("Rule active")
        .setDesc("Turn off to keep the rule around without applying it.")
        .addToggle((toggle) => {
          toggle.setValue(rule.enabled).onChange(async (value) => {
            rule.enabled = value;
            summaryValues.setText(this.summaryText(rule));
            this.refresh();
          });
        });

      this.renderSliders(body, rule, summaryValues);
    });

    new Setting(containerEl).addButton((btn) => {
      btn
        .setButtonText("Add file rule")
        .setIcon("plus")
        .setCta()
        .onClick(async () => {
          config.fileRules.push(defaultFileRule());
          this.openRegions.add(`rule:${config.fileRules.length - 1}`);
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
