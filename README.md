# Live Background Plugin  

Live Background Plugin helps you customize Obsidian’s appearance
by adding animated or static backgrounds to your notes.

> **Supported file formats:** `.jpg`, `.jpeg`, `.png`, `.gif`, `.mp4`, `.webm`, `.avif`

---

## Features

### General

- **Configurations:** two types of settings are available:  
  - *Global configuration* applies to all wallpapers  
  - *Individual configuration* applies to each wallpaper separately  
- **Reposition** adjusts the size and placement of your background  
- **Visual Effects** adjust opacity, blur, brightness, contrast, etc.
- **Wallpaper History** lets you easily switch back to previously used wallpapers  
- **Full-Resolution Wallpapers** use images in their original size without downscaling  

> **Important:** In this version, the old `wallpaper` folder has been replaced with a new `wallpapers` folder.  
> Any unused files in the old folder **may have been automatically removed** during the migration process.

---

## Scheduled Themes

- **Day/Night Mode**  
  Automatically switch between two wallpapers based on local time (default: 8 AM / 8 PM).  
  You can configure the exact time ranges in the plugin settings.

- **Weekly Mode**  
  Assign a different wallpaper for each day of the week.  
  Wallpapers are automatically changed based on the current weekday.
  
- **Auto-Rotate Mode**  
  Automatically cycles through wallpapers at a configurable time interval.
  
---

## Panel Effects (per-area blur, tint, brightness, contrast)

Instead of one blur value for the whole wallpaper, every part of the interface can get its own
treatment. Open **Settings → Live Background → Panel effects** and turn on *Enable per-panel effects*.

Each area below has its own **blur radius**, **tint opacity**, **brightness** and **contrast**:

| Area | Selector it targets | Default blur |
| --- | --- | --- |
| Markdown notes | `.workspace-split.mod-root .workspace-leaf-content[data-type="markdown"]` | 0 px |
| Canvas board background | `.workspace-split.mod-root .canvas-wrapper` | 0 px |
| Canvas cards (nodes) | `.workspace-split.mod-root .canvas-node-container` | 8 px |
| Other views (PDF, graph, bases…) | `…​.workspace-leaf-content:not([data-type="markdown"]):not([data-type="canvas"])` | 0 px |
| Tab bar | `.workspace-split.mod-root .workspace-tab-header-container` | 4 px |
| Window title bar | `.titlebar` | 4 px |
| Left ribbon (icon bar) | `.workspace-ribbon.mod-left` | 8 px |
| Left sidebar (files, search) | `.workspace-split.mod-left-split`, `.workspace-drawer.mod-left` | 4 px |
| Right sidebar (outline, backlinks) | `.workspace-split.mod-right-split`, `.workspace-drawer.mod-right` | 4 px |
| Right ribbon | `.workspace-ribbon.mod-right` | 8 px |
| Status bar | `.status-bar` | 4 px |
| Modals and dialogs | `.modal`, `.prompt` | 12 px |
| Menus, popovers and suggestions | `.menu`, `.suggestion-container`, `.hover-popover` | 8 px |

How it works:

- The effects are `backdrop-filter` layers, so each area filters the wallpaper *behind itself* only.
  Text stays perfectly sharp — only the wallpaper under it is blurred.
- **Tint opacity** lays the tint colour over the wallpaper in that area: `0%` shows the wallpaper
  untouched, `100%` hides it completely. This replaces the global *Wallpaper opacity* slider while
  per-panel effects are on.
- **Make the interface transparent** clears the theme's own panel backgrounds so the wallpaper is
  actually visible through them. Leave it on unless you already handle transparency yourself in the
  *Transparency settings* tab.
- The wallpaper is moved behind the interface at full opacity while this mode is on, so the
  *Wallpaper opacity* and *Layer position (z-index)* sliders are locked.
- The **base layer** (the global blur/brightness/contrast from *General settings*, mirrored at the
  top of the Panel effects tab) still applies underneath every area. Keep **base blur at 0** if you
  want areas set to `0px` to stay sharp.
- Turning an area off leaves it without a tint or blur of its own.

### Custom areas (element picker)

The built-in areas cover Obsidian's own interface. For anything else — TaskNotes calendar events,
kanban columns, any plugin's pane — capture it by pointing at it:

1. Run **Live Background: pick an element to style** from the command palette (give it a hotkey in
   *Settings → Hotkeys* if you use it often), or press **Start picking** in the Panel effects tab.
2. The settings window closes and a highlight follows your cursor.
3. **↑** widens the selection to the surrounding box, **↓** narrows it back — this is how you choose
   a single card versus the whole column. The hint bar shows how many elements the current selection
   matches on screen.
4. **Click** to capture it. **Esc** cancels.

The captured area is added to **Custom areas** with the usual blur/tint/brightness/contrast sliders,
and the selector is copied to your clipboard. State classes such as `is-active` or `is-dragging` are
stripped, so capturing one calendar event styles all of them. The selector stays editable, with a
live "matches N elements on screen" readout so you can tell whether it covers what you meant.

**Keep the element's own colour** adds only the blur and leaves the background alone — use it for
things that are already coloured, like calendar events, so they keep their colour instead of being
repainted with the tint.

### Per-file overrides

Under the areas there is a **Per-file overrides** list. Each rule matches an open file by its
vault-relative path and replaces the area settings for that tab, so the defaults above stay the
"new document" look while individual files can differ:

| Pattern | Matches |
| --- | --- |
| `Work/Dashboard.canvas` | that one file |
| `Work/` | every file in that folder |
| `*.canvas` | every file of that type |
| `Log.md` | that file name in any folder |

Each rule also has an **Applies to** setting:

| Applies to | Effect |
| --- | --- |
| Whole view (and canvas cards) | the note surface, or a canvas's cards |
| Canvas board only | just the board behind the cards |
| Canvas cards only | just the cards |

- The **first matching rule wins per target**, so one rule can set a canvas's board while another
  sets its cards. Put specific patterns above broad ones.
- A "whole view" rule lands on a canvas's **cards** rather than the tab, so the tint is not applied twice.
- Rules apply to tabs in the main area, and can be switched off without deleting them.

The plugin stamps a `data-lw-rule` attribute on the matching tab (Obsidian exposes no path
attribute of its own) and the generated CSS targets that.

> **Performance:** every enabled area is a live GPU filter. With a video wallpaper on a weaker
> machine, reduce the number of enabled areas or the blur radii if you notice the UI getting sluggish.

---

## Transparency Settings

*Advanced customization may require CSS knowledge.*

- **Advanced Transparency**  
  Define CSS selectors and override theme variables to control transparency.
  This helps the wallpaper appear behind the interface without making the text hard to read.
  - Define CSS selectors and override theme variables, for example:  
    - `--background-primary`  
    - `--col-bckg-mainpanels`  
- **Custom Background Color**  
  - Pick a color used for blur effects  
  - Adjust blur intensity and dim opacity with sliders  
   
- **Modal Background Effects**
  Customize how modals look.
  - Choose from blur, dim, or combined effects

> **Note:** The built-in CSS editor has been removed in recent versions of the plugin to prevent accidental overwriting of user styles during updates. For full control, please use the snippet method described above.

---

## Optional: UI-based CSS Customization

If you're looking for a graphical interface to tweak theme/plugin variables, try these community plugins:

- **Style Settings**
- **CSS Snippets**

> **Tip:** You may need to use developer tools (Ctrl + Shift + I) to inspect selectors and variables in your theme.

---

## Screenshots

![](https://github.com/remememe/Live-Wallpaper/blob/main/Assets/sc4.png)
![](https://github.com/remememe/Live-Wallpaper/blob/main/Assets/sc2.png)
![](https://github.com/remememe/Live-Wallpaper/blob/main/Assets/sc1.gif)
![](https://github.com/remememe/Live-Wallpaper/blob/main/Assets/sc3.png)

---

## Installation  

## From Git
1. Download the latest release from the Releases page.
2. Copy the files `main.js`, `manifest.json`, and `styles.css` to the following directory:
   `/plugins/live-wallpaper/`  

---

## From within Obsidian
You can also install the plugin directly through the Community Plugins section in Obsidian.


**Dark Theme Recommended**  

*Requires version 1.1.0+ and works on both desktop (Windows/macOS/Linux) and mobile*

> **Note:** The plugin now supports mobile devices in addition to desktop platforms.
 
## Contribution

Contributions are welcome! If you'd like to help improve the plugin whether by fixing bugs, adding new features, or optimizing performance feel free to:

- Open an issue if you find a bug or have a suggestion
- Submit a pull request on GitHub

### Getting Started with Development

```bash
git clone https://github.com/remememe/Live-Wallpaper.git
cd Live-Wallpaper
npm install
npm run build
```

Your contributions are greatly appreciated!!
