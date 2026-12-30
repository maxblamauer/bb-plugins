// Sketch settings: how the cards look. Stored per window in localStorage and
// shared with other bb windows through the storage event.
import { useSyncExternalStore } from "react";

export type Roughness = "neat" | "sketchy" | "messy";
export type FontChoice = "hand" | "reply";
export type Paper = "dots" | "lines" | "grid" | "plain" | "none";
/** The main color: first chart series, timeline "now", the compare pick, table highlights. */
export type MainColor = "coral" | "yellow" | "green" | "blue" | "pink" | "purple" | "gray" | "theme";
/** The colors for the other chart series. */
export type Ink = "mixed" | "shades" | "bright";
export type Animation = "first" | "always" | "never";
export type MermaidLook = "hand" | "clean";
export type HighlightShape = "none" | "underline" | "swipe" | "full";
/** How wide reply tables are: the text column, bb's default (grows past the column to fit), or the full wide area. */
export type TableWidth = "column" | "wide" | "full";
export type HighlightStrength = "light" | "medium" | "strong";

export interface SketchSettings {
  roughness: Roughness;
  font: FontChoice;
  paper: Paper;
  color: MainColor;
  ink: Ink;
  animation: Animation;
  tables: boolean;
  tableWidth: TableWidth;
  /** Table header highlighter (in the main color): shape and strength. */
  highlightShape: HighlightShape;
  highlightStrength: HighlightStrength;
  /** Tint a table row while the pointer is over it. */
  rowHover: boolean;
  mermaid: MermaidLook;
}

export const DEFAULTS: SketchSettings = {
  roughness: "sketchy",
  font: "hand",
  paper: "dots",
  color: "coral",
  ink: "mixed",
  animation: "first",
  tables: true,
  tableWidth: "wide",
  highlightShape: "swipe",
  highlightStrength: "medium",
  rowHover: true,
  mermaid: "hand",
};

const KEY = "bb-sketch.settings.v1";

function oneOf<T extends string>(value: unknown, options: readonly T[], fallback: T): T {
  return options.includes(value as T) ? (value as T) : fallback;
}

function load(): SketchSettings {
  try {
    const raw = JSON.parse(window.localStorage.getItem(KEY) ?? "{}") as Record<string, unknown>;
    // Earlier builds of this panel: "ink" was one of pencil/blue/bright/accent
    // and the table highlighter had its own color.
    const colors = ["coral", "yellow", "green", "blue", "pink", "purple", "gray", "theme"] as const;
    let color = oneOf(raw.color, colors, oneOf(raw.highlight, colors, DEFAULTS.color));
    let ink = oneOf(raw.ink, ["mixed", "shades", "bright"] as const, DEFAULTS.ink);
    if (raw.ink === "accent") [color, ink] = ["theme", "shades"];
    if (raw.ink === "blue") [color, ink] = ["blue", "shades"];
    if (raw.ink === "bright") ink = "bright";
    return {
      roughness: oneOf(raw.roughness, ["neat", "sketchy", "messy"] as const, DEFAULTS.roughness),
      font: oneOf(raw.font, ["hand", "reply"] as const, DEFAULTS.font),
      paper: oneOf(raw.paper, ["dots", "lines", "grid", "plain", "none"] as const, DEFAULTS.paper),
      color,
      ink,
      animation: oneOf(raw.animation, ["first", "always", "never"] as const, DEFAULTS.animation),
      tables: typeof raw.tables === "boolean" ? raw.tables : DEFAULTS.tables,
      tableWidth: oneOf(raw.tableWidth, ["column", "wide", "full"] as const, DEFAULTS.tableWidth),
      highlightShape: raw.highlight === "none" ? "none" : oneOf(raw.highlightShape, ["none", "underline", "swipe", "full"] as const, DEFAULTS.highlightShape),
      highlightStrength: oneOf(raw.highlightStrength, ["light", "medium", "strong"] as const, DEFAULTS.highlightStrength),
      rowHover: typeof raw.rowHover === "boolean" ? raw.rowHover : DEFAULTS.rowHover,
      mermaid: oneOf(raw.mermaid, ["hand", "clean"] as const, DEFAULTS.mermaid),
    };
  } catch {
    return DEFAULTS;
  }
}

let current: SketchSettings = typeof window === "undefined" ? DEFAULTS : load();
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

export function getSettings(): SketchSettings {
  return current;
}

export function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function updateSettings(patch: Partial<SketchSettings>) {
  current = { ...current, ...patch };
  try {
    window.localStorage.setItem(KEY, JSON.stringify(current));
  } catch {
    // Storage blocked: keep the change for this session.
  }
  emit();
}

export function resetSettings() {
  current = DEFAULTS;
  try {
    window.localStorage.removeItem(KEY);
  } catch {
    // ignore
  }
  emit();
}

/** Pick up changes made in another bb window. */
export function watchOtherWindows(signal: AbortSignal) {
  window.addEventListener(
    "storage",
    (event) => {
      if (event.key !== KEY) return;
      current = load();
      emit();
    },
    { signal },
  );
}

export function useSketchSettings(): SketchSettings {
  return useSyncExternalStore(subscribe, getSettings, getSettings);
}

/** Changes whenever a setting that affects drawing changes; use as a React key to redraw. */
export function drawKey(s: SketchSettings): string {
  return `${s.roughness}|${s.color}|${s.ink}|${s.font}|${s.mermaid}`;
}

// ------------------------------------------------------------ drawing

/** How much rougher (or calmer) than the default every line is. */
export const ROUGHNESS: Record<Roughness, number> = { neat: 0.3, sketchy: 1, messy: 1.9 };

type Hue = "coral" | "blue" | "green" | "yellow" | "purple" | "teal" | "pink" | "gray";
const HUES: Hue[] = ["coral", "blue", "green", "yellow", "purple", "teal", "pink", "gray"];

/** Each hue in the softer "pencil" set and the "bright" set, light then dark mode. */
const SETS: Record<"mixed" | "bright", Record<Hue, [string, string]>> = {
  mixed: {
    coral: ["#d97757", "#ec9a7c"], blue: ["#4f86e0", "#7fa8f0"], green: ["#4c9a5e", "#7cc48b"], yellow: ["#d99a2b", "#f0bb5a"],
    purple: ["#8f6fd0", "#b49cf0"], teal: ["#2f9c97", "#5cc6c0"], pink: ["#cc5f8c", "#ea8ab1"], gray: ["#7a8691", "#a9b4be"],
  },
  bright: {
    coral: ["#e8513a", "#ff7a5c"], blue: ["#1f8ef0", "#4fb0ff"], green: ["#22a85a", "#4fd286"], yellow: ["#f2a400", "#ffc233"],
    purple: ["#9b4de0", "#c085ff"], teal: ["#00a6a0", "#2fd6cf"], pink: ["#e83f8a", "#ff6fae"], gray: ["#5d6b78", "#9aa8b5"],
  },
};

const THEME = "var(--primary, #d97757)";

/** The swatches offered for the main color. */
export const MAIN_COLORS: { id: MainColor; label: string }[] = [
  { id: "coral", label: "Coral" },
  { id: "yellow", label: "Yellow" },
  { id: "green", label: "Green" },
  { id: "blue", label: "Blue" },
  { id: "pink", label: "Pink" },
  { id: "purple", label: "Purple" },
  { id: "gray", label: "Gray" },
  { id: "theme", label: "Theme accent" },
];

/** The main color as a CSS color. "theme" is a var(), so it can't go inside data-URL images. */
export function mainColor(color: MainColor, dark: boolean, set: "mixed" | "bright" = "mixed"): string {
  return color === "theme" ? THEME : SETS[set][color][dark ? 1 : 0];
}

/** Chart series colors: the main color first, then the rest of the chosen set. */
export function palette(color: MainColor, ink: Ink, dark: boolean): string[] {
  if (ink === "shades") {
    const a = mainColor(color, dark);
    const fg = "var(--foreground)";
    const paper = dark ? "#000" : "#fff";
    return [
      a,
      `color-mix(in srgb, ${a} 55%, ${fg})`,
      `color-mix(in srgb, ${a} 65%, ${paper})`,
      `color-mix(in srgb, ${a} 35%, ${fg})`,
      `color-mix(in srgb, ${a} 40%, ${paper})`,
      `color-mix(in srgb, ${a} 20%, ${fg})`,
    ];
  }
  const own: Hue = color === "theme" ? "coral" : color;
  return [mainColor(color, dark, ink), ...HUES.filter((h) => h !== own).map((h) => SETS[ink][h][dark ? 1 : 0])];
}

/** Colors that keep their meaning whatever the main color: done and pros, cons. */
export function meaningColors(dark: boolean): { good: string; bad: string } {
  return { good: dark ? "#7cc48b" : "#4c9a5e", bad: dark ? "#ea8ab1" : "#cc5f8c" };
}

export const HAND_FONT = `'Sketch Kalam', 'Noteworthy', 'Chalkboard SE', 'Segoe Print', cursive`;
export const PLAIN_FONT = `ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif`;

/** The stylesheet that applies the settings on top of the base styles. */
export function settingsCss(s: SketchSettings): string {
  const rules: string[] = [];
  if (s.font === "reply") rules.push(`:root { --sk-hand: ${PLAIN_FONT}; }`);

  const faint = "color-mix(in srgb, var(--foreground) 8%, transparent)";
  switch (s.paper) {
    case "lines":
      rules.push(`.sk-card { background-image: repeating-linear-gradient(to bottom, transparent 0 23px, ${faint} 23px 24px) !important; background-size: auto !important; }`);
      break;
    case "grid":
      rules.push(`.sk-card { background-image: linear-gradient(${faint} 1px, transparent 1px), linear-gradient(90deg, ${faint} 1px, transparent 1px) !important; background-size: 18px 18px !important; }`);
      break;
    case "plain":
      rules.push(`.sk-card { background-image: none !important; }`);
      break;
    case "none":
      rules.push(`.sk-card { background: none !important; border-color: transparent !important; padding-left: 0 !important; padding-right: 0 !important; }`);
      break;
  }

  // bb wraps each reply table in a "wide block" that may grow past the text
  // column. Sketch cards never sit in one with a table, but skip them anyway.
  const wide = `[data-wide-block]:has(table):not(:has(.sk-card))`;
  if (s.tableWidth === "column") {
    rules.push(
      `${wide} { width: 100% !important; margin-inline-start: 0 !important; margin-inline-end: 0 !important; }`,
      `${wide} > div { width: 100% !important; min-width: 0 !important; margin-inline-start: 0 !important; }`,
      `${wide} table { width: 100% !important; }`,
    );
  } else if (s.tableWidth === "full") {
    rules.push(`${wide} > div { width: 100% !important; }`, `${wide} table { width: 100% !important; }`);
  }

  if (s.animation === "never") {
    rules.push(`.sk-card[data-animate] *, .sk-card[data-animate] { animation: none !important; stroke-dashoffset: 0 !important; }`);
  }
  return rules.join("\n");
}
