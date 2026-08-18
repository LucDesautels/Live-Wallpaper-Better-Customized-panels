/**
 * Point-and-click capture of an interface element, so an area can be styled
 * without knowing any CSS. Hovering highlights whatever is under the cursor,
 * the arrow keys walk out to the surrounding box and back in, and a click
 * hands the resulting selector back to the caller.
 */

/** Classes that describe a passing state rather than what the element *is*. */
const VOLATILE_CLASS = /^(is-|has-|mod-hover|fc-event-(past|future|today|start|end|mirror))|\b(active|hover|selected|dragging|focused|collapsed|expanded)\b/;

const IGNORED_ATTR_VALUES = ["true", "false"];
const IDENTIFYING_ATTRS = ["data-type", "data-task-id", "data-id", "role"];

const BOX_ID = "live-wallpaper-picker-box";
const HINT_ID = "live-wallpaper-picker-hint";

export interface PickedElement {
  selector: string;
  label: string;
  matches: number;
}

function stableClasses(el: Element): string[] {
  return Array.from(el.classList).filter((cls) => !VOLATILE_CLASS.test(cls));
}

function escapeClass(value: string): string {
  return CSS.escape(value);
}

/**
 * Builds the most descriptive selector that still matches the element's
 * siblings, so styling one calendar event styles all of them.
 */
export function buildSelector(el: Element): string {
  const tag = el.tagName.toLowerCase();
  const classes = stableClasses(el);

  if (classes.length > 0) return `.${classes.map(escapeClass).join(".")}`;

  for (const attr of IDENTIFYING_ATTRS) {
    const value = el.getAttribute(attr);
    if (value && !IGNORED_ATTR_VALUES.includes(value)) {
      return `${tag}[${attr}="${CSS.escape(value)}"]`;
    }
  }

  const parent = el.parentElement;
  const parentClasses = parent ? stableClasses(parent) : [];
  if (parentClasses.length > 0) {
    return `.${parentClasses.map(escapeClass).join(".")} > ${tag}`;
  }

  return tag;
}

export function describeElement(el: Element): string {
  const classes = stableClasses(el);
  const text = (el.textContent ?? "").trim().replace(/\s+/g, " ").slice(0, 40);
  const name = classes[0] ?? el.tagName.toLowerCase();
  return text ? `${name} — "${text}"` : name;
}

function countMatches(doc: Document, selector: string): number {
  try {
    return doc.querySelectorAll(selector).length;
  } catch {
    return 0;
  }
}

function ancestorAt(el: Element, depth: number): Element {
  let current = el;
  for (let i = 0; i < depth; i++) {
    const parent = current.parentElement;
    if (!parent || parent === current.ownerDocument.body) break;
    current = parent;
  }
  return current;
}

/**
 * Starts picking in the given window. Returns a function that cancels it.
 * `onPick` receives the captured selector; `onCancel` fires on Escape.
 */
export function startElementPicker(win: Window,onPick: (picked: PickedElement) => void,onCancel?: () => void): () => void {
  const doc = win.document;

  const box = doc.createElement("div");
  box.id = BOX_ID;
  const hint = doc.createElement("div");
  hint.id = HINT_ID;
  doc.body.appendChild(box);
  doc.body.appendChild(hint);
  doc.body.classList.add("live-wallpaper-picking");

  let hovered: Element | null = null;
  let depth = 0;
  let current: Element | null = null;

  const paint = () => {
    if (!current) return;
    const rect = current.getBoundingClientRect();
    box.style.setProperty("--lw-pick-top", `${rect.top}px`);
    box.style.setProperty("--lw-pick-left", `${rect.left}px`);
    box.style.setProperty("--lw-pick-width", `${rect.width}px`);
    box.style.setProperty("--lw-pick-height", `${rect.height}px`);

    const selector = buildSelector(current);
    const matches = countMatches(doc, selector);
    hint.empty();
    hint.createDiv({ cls: "live-wallpaper-picker-selector", text: selector });
    hint.createDiv({
      cls: "live-wallpaper-picker-meta",
      text: `${describeElement(current)} · matches ${matches} on screen · level ${depth}`,
    });
    hint.createDiv({
      cls: "live-wallpaper-picker-keys",
      text: "Click to capture · ↑ wider · ↓ narrower · Esc to cancel",
    });
  };

  const onMove = (evt: MouseEvent) => {
    const el = doc.elementFromPoint(evt.clientX, evt.clientY);
    if (!el || el === box || el === hint || hint.contains(el)) return;
    if (el !== hovered) {
      hovered = el;
      depth = 0;
    }
    current = ancestorAt(hovered, depth);
    paint();
  };

  const onKey = (evt: KeyboardEvent) => {
    if (evt.key === "Escape") {
      stop();
      onCancel?.();
    } else if (evt.key === "ArrowUp") {
      depth++;
    } else if (evt.key === "ArrowDown") {
      depth = Math.max(0, depth - 1);
    } else {
      return;
    }
    evt.preventDefault();
    evt.stopPropagation();
    if (hovered) {
      current = ancestorAt(hovered, depth);
      paint();
    }
  };

  const swallow = (evt: MouseEvent) => {
    evt.preventDefault();
    evt.stopPropagation();
  };

  const onClick = (evt: MouseEvent) => {
    swallow(evt);
    if (!current) return;
    const selector = buildSelector(current);
    const picked: PickedElement = {
      selector,
      label: describeElement(current),
      matches: countMatches(doc, selector),
    };
    stop();
    onPick(picked);
  };

  const stop = () => {
    doc.removeEventListener("mousemove", onMove, true);
    doc.removeEventListener("mousedown", swallow, true);
    doc.removeEventListener("mouseup", swallow, true);
    doc.removeEventListener("click", onClick, true);
    doc.removeEventListener("keydown", onKey, true);
    doc.body.classList.remove("live-wallpaper-picking");
    box.remove();
    hint.remove();
  };

  doc.addEventListener("mousemove", onMove, true);
  doc.addEventListener("mousedown", swallow, true);
  doc.addEventListener("mouseup", swallow, true);
  doc.addEventListener("click", onClick, true);
  doc.addEventListener("keydown", onKey, true);

  hint.setText("Move the mouse over the part you want to style.");

  return stop;
}
