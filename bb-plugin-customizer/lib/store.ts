import { stevieUrl } from "./stevie";

// Customizer state: per-window settings kept in localStorage, a tiny
// subscribe/getSnapshot store shared by the sidebar panel and the content
// script that writes the override stylesheet, and bb's light/dark mode switch.

// ------------------------------------------------------------- choices

export interface FontPreset {
  id: string;
  label: string;
  stack: string;
}

/** Reply fonts. Serifs first: they read best for long prose. */
export const REPLY_FONTS: FontPreset[] = [
  { id: "source-serif", label: "Source Serif", stack: '"Anthropic Serif", "Tiempos Text", "Source Serif 4", ui-serif, Georgia, serif' },
  { id: "charter", label: "Charter", stack: 'Charter, "Bitstream Charter", ui-serif, Georgia, serif' },
  { id: "new-york", label: "New York", stack: 'ui-serif, "New York", Georgia, serif' },
  { id: "georgia", label: "Georgia", stack: "Georgia, Cambria, serif" },
  { id: "system", label: "System sans (SF Pro)", stack: 'ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif' },
  { id: "inter", label: "Inter", stack: '"Inter Variable", Inter, ui-sans-serif, system-ui, sans-serif' },
];

export type Density = "theme" | "relaxed" | "compact" | "dense";
export type ChimeWhen = "always" | "background";
export type PageStyle = "soft" | "card" | "flat";
export type DividerRunner = "off" | "dog" | "cat" | "space";
export type ColorMode = "system" | "light" | "dark";

/**
 * Reading backgrounds: the conversation column is the "page" and the area
 * around it is a slightly dimmer surround, which cuts glare from empty space
 * and keeps the eye on the text. Every page keeps body text ≥13:1 and the
 * Pretty Light & Dark theme's gray, faint and link text at ≥4.5:1 (WCAG AA).
 *
 * Dark presets also carry `raised` (composer, menus, chips) and `bubble`
 * (your messages, code blocks) so every surface shares the preset's tint.
 */
export interface ReadingPreset {
  id: string;
  label: string;
  hint: string;
  page: string;
  surround: string;
  raised?: string;
  bubble?: string;
}

export const READING_PRESETS: { light: ReadingPreset[]; dark: ReadingPreset[] } = {
  light: [
    { id: "paper", label: "Paper white", hint: "Highest contrast; bright page on a parchment surround", page: "#ffffff", surround: "#f0eee6" },
    { id: "warm", label: "Warm paper", hint: "Less blue light than white, still very crisp", page: "#fbf7ef", surround: "#efe8da" },
    { id: "sepia", label: "Sepia", hint: "Book-like; gentlest on the eyes for long reads", page: "#f9f2e4", surround: "#ece0c9" },
    { id: "gray", label: "Soft gray", hint: "Neutral and calm; no color cast", page: "#f7f7f5", surround: "#e9e9e6" },
    { id: "sage", label: "Sage", hint: "Faint green tint; low glare in bright rooms", page: "#f2f5ee", surround: "#e3e9de" },
    { id: "mist", label: "Cool mist", hint: "Faint blue tint; crisp under daylight", page: "#f5f7fa", surround: "#e6eaf0" },
  ],
  dark: [
    { id: "soft-black", label: "Charcoal", hint: "Deep charcoal; dark without the halo of pure black", page: "#252422", surround: "#1c1b1a", raised: "#302f2c", bubble: "#1a1918" },
    { id: "warm-night", label: "Warm night", hint: "Warm brown-gray; easy at night", page: "#312c25", surround: "#25211c", raised: "#3d372f", bubble: "#221e19" },
    { id: "slate", label: "Slate", hint: "Cool blue-gray; sharp text edges", page: "#2a2d33", surround: "#212328", raised: "#353a42", bubble: "#1e2024" },
    { id: "navy", label: "Navy", hint: "Calm deep blue; good for long sessions", page: "#232a3b", surround: "#1b2030", raised: "#2e374c", bubble: "#181d2b" },
    { id: "dim", label: "Dim", hint: "Lifted gray page; smallest brightness jump", page: "#31312e", surround: "#262624", raised: "#3c3c39", bubble: "#232321" },
    { id: "forest", label: "Forest", hint: "Deep green-gray; soft and low glare", page: "#252b26", surround: "#1d211e", raised: "#30382f", bubble: "#1a1e1b" },
  ],
};

const CHIME_IDS = ["glass", "bell", "marimba", "rise", "pop", "droplet"];

// ------------------------------------------------------------ settings

export type DeskPet = "off" | "cat" | "dog" | "bunny";

/** `null` / "theme" everywhere means "leave the active theme alone". */
export interface CustomizerSettings {
  readingLight: string | null;
  readingDark: string | null;
  pageStyle: PageStyle;
  pageOpacity: number | null; // % the reading page shows over its surround; null = 100
  replyFont: string | null;
  replySize: number | null; // px
  uiScale: number | null; // % of the 16px root
  density: Density;
  conversationWidth: number | null; // px; 0 = full width
  composerHeight: number | null; // px minimum height of the empty composer
  messageSize: number | null; // px; your text in the composer and in sent bubbles
  showUsage: boolean; // AI usage bar under the message box
  showTimer: boolean; // how long the thread's current turn has run, under the message box
  pet: DeskPet; // the little companion above the sidebar footer
  focusMode: boolean; // hide everything but the conversation and message box
  newRunner: DividerRunner; // what runs across the "New" line
  chime: string | null; // lib/chimes id; null = off
  chimeVolume: number; // 0–100
  chimeWhen: ChimeWhen;
}

export const DEFAULTS: CustomizerSettings = {
  readingLight: null,
  readingDark: null,
  pageStyle: "soft",
  pageOpacity: null,
  replyFont: null,
  replySize: null,
  uiScale: null,
  density: "theme",
  conversationWidth: null,
  composerHeight: null,
  messageSize: null,
  showUsage: true,
  showTimer: true,
  pet: "cat",
  focusMode: false,
  newRunner: "off",
  chime: null,
  chimeVolume: 60,
  chimeWhen: "always",
};

/** Where a slider sits while its setting is untouched. */
export const BASELINES = {
  replySize: 16,
  uiScale: 100,
  conversationWidth: 760,
  composerHeight: 96,
  pageOpacity: 100,
  messageSize: 15,
} as const;

const STORAGE_KEY = "bb-customizer.settings.v2";
const LEGACY_KEY = "bb-customizer.settings.v1";

function num(value: unknown, min: number, max: number): number | null {
  return typeof value === "number" && Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : null;
}

function oneOf<T extends string>(value: unknown, options: readonly T[], fallback: T): T {
  return options.includes(value as T) ? (value as T) : fallback;
}

/** Parse untrusted persisted JSON into valid settings. */
export function parseSettings(raw: unknown): CustomizerSettings {
  if (typeof raw !== "object" || raw === null) return DEFAULTS;
  const r = raw as Record<string, unknown>;
  const presetId = (list: ReadingPreset[], v: unknown) => (list.some((p) => p.id === v) ? (v as string) : null);
  return {
    readingLight: presetId(READING_PRESETS.light, r.readingLight),
    readingDark: presetId(READING_PRESETS.dark, r.readingDark),
    pageStyle: oneOf(r.pageStyle, ["soft", "card", "flat"] as const, "soft"),
    pageOpacity: num(r.pageOpacity, 0, 100),
    replyFont: REPLY_FONTS.some((f) => f.id === r.replyFont) ? (r.replyFont as string) : null,
    replySize: num(r.replySize, 12, 22),
    uiScale: num(r.uiScale, 70, 130),
    density: oneOf(r.density, ["theme", "relaxed", "compact", "dense"] as const, "theme"),
    conversationWidth: num(r.conversationWidth, 0, 1800),
    composerHeight: num(r.composerHeight, 40, 320),
    messageSize: num(r.messageSize, 12, 20),
    showUsage: r.showUsage !== false,
    showTimer: r.showTimer !== false,
    pet: oneOf(r.pet, ["off", "cat", "dog", "bunny"] as const, "cat"),
    focusMode: r.focusMode === true,
    newRunner: oneOf(r.newRunner, ["off", "dog", "cat", "space"] as const, "off"),
    chime: typeof r.chime === "string" && CHIME_IDS.includes(r.chime) ? r.chime : null,
    chimeVolume: num(r.chimeVolume, 0, 100) ?? 60,
    chimeWhen: oneOf(r.chimeWhen, ["always", "background"] as const, "always"),
  };
}

/** Carry over choices that still exist from the first version's settings. */
function migrateLegacy(raw: Record<string, unknown>): CustomizerSettings {
  const legacyFont =
    typeof raw.replyFont === "object" && raw.replyFont !== null
      ? (raw.replyFont as { preset?: unknown }).preset
      : undefined;
  return parseSettings({
    ...raw,
    replyFont: legacyFont,
    // v1 stored density as individual values; map its presets back.
    density:
      raw.paragraphSpacing === 4 && raw.listItemSpacing === 0
        ? "dense"
        : raw.paragraphSpacing === 6 && raw.listItemSpacing === 2
          ? "compact"
          : "theme",
    composerHeight: raw.composerMinHeight,
  });
}

function load(): CustomizerSettings {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw !== null) return parseSettings(JSON.parse(raw));
    const legacy = window.localStorage.getItem(LEGACY_KEY);
    if (legacy !== null) {
      const migrated = migrateLegacy(JSON.parse(legacy) as Record<string, unknown>);
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(migrated));
      window.localStorage.removeItem(LEGACY_KEY);
      return migrated;
    }
  } catch {
    // fall through to defaults
  }
  return DEFAULTS;
}

let current: CustomizerSettings = typeof window === "undefined" ? DEFAULTS : load();
const listeners = new Set<() => void>();

function emit() {
  for (const listener of listeners) listener();
}

export function getSettings(): CustomizerSettings {
  return current;
}

export function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function updateSettings(patch: Partial<CustomizerSettings>) {
  current = { ...current, ...patch };
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(current));
  } catch {
    // Storage full or blocked: keep the change for this session only.
  }
  emit();
}

export function resetSettings() {
  current = DEFAULTS;
  try {
    window.localStorage.removeItem(STORAGE_KEY);
  } catch {
    // ignore
  }
  emit();
}

/** Pick up changes made in another bb window. */
export function watchOtherWindows(signal?: AbortSignal): () => void {
  const onStorage = (event: StorageEvent) => {
    if (event.key !== STORAGE_KEY) return;
    current = load();
    emit();
  };
  window.addEventListener("storage", onStorage, { signal });
  return () => window.removeEventListener("storage", onStorage);
}

// ------------------------------------------------------------------ CSS

const REPLY = `html [data-message-column="assistant"] > :first-child`;
const USER_BUBBLE = `html [data-message-column=""] .rounded-xl.bg-surface-recessed`;
const COLUMN = `.max-w-\\[760px\\]`;
const PAGE = `${COLUMN}:has([data-timeline-items])`;

interface DensitySpec {
  lh: number; // line height
  gap: number; // px between blocks
  li: number; // px between list items
  indent: number; // px list indent
  h1: number; // em
  code: number | null; // px max code block height; null = no limit
  bubble: number; // px vertical padding in your messages
  rowPad?: number; // px of extra space above and below each message
}

const DENSITY: Record<Exclude<Density, "theme">, DensitySpec> = {
  relaxed: { lh: 1.8, gap: 14, li: 6, indent: 24, h1: 1.35, code: null, bubble: 12, rowPad: 10 },
  compact: { lh: 1.5, gap: 6, li: 2, indent: 18, h1: 1.12, code: 360, bubble: 6 },
  dense: { lh: 1.4, gap: 4, li: 0, indent: 16, h1: 1, code: 240, bubble: 4 },
};

function densityRules(d: DensitySpec): string[] {
  const h2 = 1 + (d.h1 - 1) * 0.55;
  return [
    `${REPLY} { line-height: ${d.lh}; }`,
    `${REPLY} :is(p, li, blockquote, td, th, .text-sm, .text-base) { line-height: inherit; }`,
    `${REPLY} :is(p, ul, ol, blockquote, table, pre):not(:last-child) { margin-bottom: ${d.gap}px !important; }`,
    `${REPLY} :is(p, ul, ol, blockquote, table, pre):last-child { margin-bottom: 0 !important; }`,
    `${REPLY} :is(h1, h2, h3, h4) { margin-top: ${Math.round(d.gap * 1.75)}px !important; margin-bottom: ${Math.round(d.gap * 0.75)}px !important; line-height: 1.3; }`,
    `${REPLY} :is(h1, h2, h3, h4):first-child { margin-top: 0 !important; }`,
    `${REPLY} h1 { font-size: ${d.h1}em !important; }`,
    `${REPLY} h2 { font-size: ${h2.toFixed(3)}em !important; }`,
    `${REPLY} :is(h3, h4, h5, h6) { font-size: 1em !important; }`,
    `${REPLY} li { margin-bottom: ${d.li}px !important; }`,
    `${REPLY} :is(ul, ol) { padding-left: ${d.indent}px !important; }`,
    ...(d.code === null ? [] : [`${REPLY} pre { max-height: ${d.code}px; overflow: auto !important; }`]),
    `${USER_BUBBLE} { padding-top: ${d.bubble}px !important; padding-bottom: ${d.bubble}px !important; }`,
    ...(d.rowPad ? [`html [data-timeline-row-id]:has([data-message-column]) { padding-block: ${d.rowPad}px; }`] : []),
  ];
}

/** How the page layer meets its surround. Painted by ::before, so layout never moves. */
function pageLayer(style: PageStyle, page: string, dark: boolean): string {
  switch (style) {
    case "soft": {
      // Dark pages fade over a wider band: a narrow fade reads as a smudge on dark.
      const side = dark ? 96 : 56;
      const end = dark ? 64 : 40;
      const fadeY = `linear-gradient(180deg, transparent 0, #000 ${end}px, #000 calc(100% - ${end}px), transparent 100%)`;
      return (
        `inset: -16px -${side}px; ` +
        `background: linear-gradient(90deg, transparent 0, ${page} ${side}px, ${page} calc(100% - ${side}px), transparent 100%); ` +
        `-webkit-mask-image: ${fadeY}; mask-image: ${fadeY};`
      );
    }
    case "card":
      return (
        `inset: 8px -28px 0; background: ${page}; border-radius: 20px; ` +
        (dark
          ? `border: 1px solid rgb(255 255 255 / 0.07); box-shadow: 0 0 0 1px rgb(0 0 0 / 0.25), 0 16px 40px rgb(0 0 0 / 0.35);`
          : `border: 1px solid rgb(31 30 29 / 0.06); box-shadow: 0 1px 2px rgb(31 30 29 / 0.04), 0 12px 32px rgb(31 30 29 / 0.06);`)
      );
    case "flat":
      return `inset: 0 -28px; background: ${page};`;
  }
}

function readingRules(rules: string[], preset: ReadingPreset | undefined, dark: boolean, style: PageStyle, pageOpacity: number) {
  if (!preset) return;
  const root = dark ? "html:root.dark" : "html:root:not(.dark)";
  const scope = dark ? "html.dark" : "html:not(.dark)";
  const vars = [
    `--background: ${preset.surround};`,
    `--surface-scrim: color-mix(in srgb, ${preset.surround} 92%, transparent);`,
  ];
  if (!dark) {
    // Gray text and links go a touch darker so every tier stays ≥4.5:1 on
    // page, surround and any sidebar tone between them (worst case: Sepia).
    vars.push(
      `--muted-foreground: #5f5e58; --readback-foreground: #605f59; --subtle-foreground: #62615b;`,
      `--claude-coral-text: #a3492a; --claude-coral-text-hover: #933f22;`,
    );
  }
  if (preset.raised && preset.bubble) {
    // Retint every dark surface so nothing keeps the theme's own gray.
    vars.push(
      `--card: ${preset.raised}; --popover: ${preset.raised};`,
      `--secondary: ${preset.raised}; --accent: ${preset.raised}; --muted: ${preset.raised};`,
      `--surface-raised: ${preset.raised}; --surface-recessed: ${preset.bubble};`,
      `--claude-bg-000: ${preset.raised}; --claude-bg-200: ${preset.bubble}; --claude-bg-300: ${preset.bubble};`,
    );
  }
  // Sidebar (and its collapsed rail): halfway between the surround and the page.
  vars.push(`--sidebar: color-mix(in srgb, ${preset.page} 50%, ${preset.surround});`);
  const opacity = pageOpacity < 100 ? ` opacity: ${pageOpacity / 100};` : "";
  rules.push(
    `${root} { ${vars.join(" ")} }`,
    `${scope} ${PAGE} { position: relative; isolation: isolate; }`,
    `${scope} ${PAGE}::before { content: ""; position: absolute; z-index: -1; pointer-events: none; ${pageLayer(style, preset.page, dark)}${opacity} }`,
  );
}

/** The real divider, plus the panel's preview copy of it. */
export const DIVIDER = `html :is([data-testid="thread-unread-divider"], [data-bbc-divider-preview])`;

/**
 * Cat: the "New" line becomes the top rail of a wooden fence with little
 * pickets. A ball of yarn rolls along it, unwinding a red thread, and the cat
 * gives chase, crouches, pounces and lands with a paw on the yarn. The resting
 * pose is the base style, so with reduced motion you just see the finished scene.
 */
function catRules(): string[] {
  const d = DIVIDER;
  const line = `${d} > span[aria-hidden]`;
  const cat = `${d}::after`;
  const yarn = `${d} > span:first-child::after`;
  const thread = `${d} > span:first-child::before`;
  const ms = 3000;
  const CATCH = 72; // % of the run when the cat lands on the yarn
  const GROUND = 13; // px from the divider's bottom edge to the top of the rail
  const YARN0 = 70; // px; where the yarn starts rolling

  const catAt = (f: number) => `calc(${(f * 100).toFixed(2)}% + ${(36 * (1 - f) - 40 * f).toFixed(1)}px)`;
  const yarnAt = (f: number) => `calc(${(f * 100).toFixed(2)}% + ${(YARN0 * (1 - f) - 24 * f).toFixed(1)}px)`;
  const threadWidth = (f: number) => `calc(${(f * 100).toFixed(2)}% - ${((YARN0 + 24) * f).toFixed(1)}px)`;
  const R = "scaleX(-1)"; // the emoji faces left; mirror it to run right

  // Cat: a low, quick trot, then crouch, pounce and a little settle.
  const catFrames: string[] = [];
  for (let k = 0; k <= 57; k += 3) {
    const up = (k / 3) % 2 === 1;
    catFrames.push(`${k}% { left: ${catAt(k / CATCH)}; transform: ${R} translateY(${up ? -2 : 0}px) rotate(${up ? -3 : 1}deg); }`);
  }
  catFrames.push(
    `60% { left: ${catAt(60 / CATCH)}; transform: ${R} translateY(1px) scaleY(.85); }`,
    `63% { left: ${catAt(60 / CATCH)}; transform: ${R} translateY(1px) scaleY(.85); }`,
    `67% { left: ${catAt(66 / CATCH)}; transform: ${R} translateY(-10px) rotate(-14deg); }`,
    `${CATCH}% { left: ${catAt(1)}; transform: ${R} translateY(0) scaleY(.88); }`,
    `78% { left: ${catAt(1)}; transform: ${R} translateY(-1px) scaleY(1.03); }`,
    `84%, 100% { left: ${catAt(1)}; transform: ${R} translateY(0) scaleY(1); }`,
  );

  // Yarn: rolls ahead of the cat, then squishes when pounced on.
  const yarnFrames: string[] = [`0% { left: ${yarnAt(0)}; transform: rotate(0deg); opacity: 0; }`, `4% { opacity: 1; }`];
  for (let k = 8; k <= 64; k += 8) yarnFrames.push(`${k}% { left: ${yarnAt(k / CATCH)}; transform: rotate(${(k / CATCH) * 900}deg); opacity: 1; }`);
  yarnFrames.push(
    `${CATCH}% { left: ${yarnAt(1)}; transform: rotate(900deg) scale(1.12, .78); opacity: 1; }`,
    `80%, 100% { left: ${yarnAt(1)}; transform: rotate(900deg) scale(1); opacity: 1; }`,
  );

  const threadFrames: string[] = [];
  for (let k = 0; k <= 64; k += 8) threadFrames.push(`${k}% { width: ${threadWidth(k / CATCH)}; }`);
  threadFrames.push(`${CATCH}%, 100% { width: ${threadWidth(1)}; }`);

  const pickets = (color: string) => {
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="14" height="4"><path fill="${color}" d="M2 4V1.2L3 0l1 1.2V4ZM9 4V1.2L10 0l1 1.2V4Z"/></svg>`;
    return `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
  };
  const rail = (top: string, side: string, seam: string, picket: string) =>
    `background: linear-gradient(90deg, ${seam} 0 1px, transparent 1px) 0 0 / 28px 100% repeat-x, ` +
    `linear-gradient(${top} 0 1px, ${side} 1px) !important; --bbc-pickets: ${pickets(picket)};`;

  return [
    `@keyframes bbc-cat { ${catFrames.join(" ")} }`,
    `@keyframes bbc-yarn { ${yarnFrames.join(" ")} }`,
    `@keyframes bbc-thread { ${threadFrames.join(" ")} }`,
    `${d} { position: relative; overflow: visible; padding-top: 30px !important; }`,
    `${line} { position: relative; height: 3px !important; border-radius: 1px; overflow: visible; }`,
    `html:not(.dark) ${line.slice(5)} { ${rail("#c9935f", "#9c6a3e", "rgb(0 0 0 / .18)", "#b07d4d")} }`,
    `html.dark ${line.slice(5)} { ${rail("#a47450", "#6f4b30", "rgb(0 0 0 / .3)", "#8a6042")} }`,
    `${line}::before { content: ""; position: absolute; left: 0; right: 0; top: -4px; height: 4px; background: var(--bbc-pickets) 0 0 / 14px 4px repeat-x; }`,
    `${thread} { content: ""; position: absolute; left: ${YARN0 + 5}px; bottom: ${GROUND}px; width: ${threadWidth(1)}; height: 1.25px; border-radius: 1px; background: #e0566b; opacity: .9; pointer-events: none; }`,
    `${cat} { content: "🐈"; position: absolute; left: ${catAt(1)}; bottom: ${GROUND}px; font-size: 17px; line-height: 1; text-transform: none; letter-spacing: 0; pointer-events: none; transform: ${R}; transform-origin: 50% 100%; }`,
    `${yarn} { content: "🧶"; position: absolute; left: ${yarnAt(1)}; bottom: ${GROUND - 1}px; font-size: 11px; line-height: 1; pointer-events: none; transform-origin: 50% 55%; }`,
    `@media (prefers-reduced-motion: no-preference) {`,
    `  ${cat} { animation: bbc-cat ${ms}ms linear both; }`,
    `  ${yarn} { animation: bbc-yarn ${ms}ms linear both; }`,
    `  ${thread} { animation: bbc-thread ${ms}ms linear both; }`,
    `}`,
  ];
}

/** Grass blades as a tiny repeating SVG tile. */
function blades(color: string): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="7" height="4"><path fill="${color}" d="M0 4 1.2 0 2.2 4ZM3 4 4.6 1.2 5.4 4ZM5.2 4 6.4.6 7 4Z"/></svg>`;
  return `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
}

/**
 * Dog fetch: the "New" line is a strip of grass over dirt. A dog gallops along
 * it chasing a frisbee, leaps to catch it at the far end, then turns round and
 * stays there with the frisbee in its mouth. The resting pose is the base
 * style, so with reduced motion you just see the finished scene.
 */
function dogFetchRules(): string[] {
  const d = DIVIDER;
  const line = `${d} > span[aria-hidden]`;
  const dog = `${d}::after`;
  const disc = `${d} > span:first-child::after`;
  const ms = 3000;
  // The divider's bottom padding is 4px and the 3px strip sits mid-text, so its
  // grass top is ~13px above the bottom edge; everything stands on that.
  const GROUND = 13;
  const CATCH = 70; // % of the run when the frisbee is caught

  // Positions are measured from the divider's left edge. Stevie is 36×26, the
  // same size as the desk pet.
  const dogAt = (f: number) => `calc(${(f * 100).toFixed(2)}% + ${(36 * (1 - f) - 40 * f).toFixed(1)}px)`;
  const discAt = (f: number) => `calc(${(f * 100).toFixed(2)}% + ${(76 * (1 - f) - 18 * f).toFixed(1)}px)`;

  // Stevie: gallop facing right (the drawing faces left, so mirror it), leap, turn.
  const dogFrames: string[] = [];
  for (let k = 0; k <= 66; k += 3) {
    const up = (k / 3) % 2 === 1;
    dogFrames.push(`${k}% { left: ${dogAt(k / CATCH)}; background-image: var(--bbc-run); transform: scaleX(-1) translateY(${up ? -3 : 0}px) rotate(${up ? -6 : 2}deg); }`);
  }
  dogFrames.push(
    `${CATCH}% { left: ${dogAt(1)}; background-image: var(--bbc-run); transform: scaleX(-1) translateY(-6px) rotate(-12deg); }`,
    `75% { left: ${dogAt(1)}; background-image: var(--bbc-stand); transform: scaleX(-1) translateY(0) rotate(0deg); }`,
    `80% { left: ${dogAt(1)}; background-image: var(--bbc-stand); transform: scaleX(1) translateY(-4px) rotate(0deg); }`,
    `85%, 100% { left: ${dogAt(1)}; background-image: var(--bbc-stand); transform: scaleX(1) translateY(0) rotate(0deg); }`,
  );

  // Frisbee: tossed from the start, floats ahead with a gentle wobble and drifts
  // down into the dog's mouth, which moves to the other side when it turns.
  // The mouth sits ~16px above her feet and ~2px in from her front edge.
  const MOUTH = GROUND + 11;
  const discFrames: string[] = [`0% { left: ${discAt(0)}; bottom: ${GROUND + 8}px; opacity: 0; transform: rotate(-20deg) scale(.6); }`];
  for (let k = 6; k <= 64; k += 6) {
    const f = k / CATCH;
    const lift = 27 - 6 * f + (k % 12 === 0 ? 3 : 0);
    discFrames.push(`${k}% { left: ${discAt(f)}; bottom: ${(GROUND + lift).toFixed(1)}px; opacity: 1; transform: rotate(${k % 12 === 0 ? 8 : -8}deg) scale(1); }`);
  }
  discFrames.push(
    `${CATCH}% { left: calc(100% - 13px); bottom: ${MOUTH + 6}px; opacity: 1; transform: rotate(0deg) scale(1); }`,
    `75% { left: calc(100% - 13px); bottom: ${MOUTH}px; opacity: 1; transform: rotate(0deg) scale(1); }`,
    `80% { left: calc(100% - 44px); bottom: ${MOUTH + 4}px; opacity: 1; transform: rotate(0deg) scale(1); }`,
    `85%, 100% { left: calc(100% - 44px); bottom: ${MOUTH}px; opacity: 1; transform: rotate(0deg) scale(1); }`,
  );

  const ground = (grass: string, blade: string, dirt: string) =>
    `background: radial-gradient(circle, rgb(0 0 0 / .2) 0 .45px, transparent .8px) 0 1.6px / 5px 1.6px repeat-x, ` +
    `linear-gradient(${grass} 0 1.5px, ${dirt} 1.5px) !important;` +
    ` --bbc-blades: ${blades(blade)};`;

  return [
    `@keyframes bbc-dog { ${dogFrames.join(" ")} }`,
    `@keyframes bbc-disc { ${discFrames.join(" ")} }`,
    // Room above the line for the leap and the frisbee's arc.
    `${d} { position: relative; overflow: visible; padding-top: 20px !important; }`,
    `${line} { position: relative; height: 3px !important; border-radius: 0 0 1.5px 1.5px; overflow: visible; }`,
    `html:not(.dark) ${line.slice(5)} { ${ground("#6aa84f", "#7dbd5c", "#8a5a3b")} }`,
    `html.dark ${line.slice(5)} { ${ground("#4c8a3a", "#5e9e48", "#5a3f2e")} }`,
    `${line}::before { content: ""; position: absolute; left: 0; right: 0; top: -2px; height: 2px; background: var(--bbc-blades) 0 0 / 5px 2px repeat-x; }`,
    // Stevie (lib/stevie.ts): the same drawing and size as the desk pet. She
    // gallops while chasing and stands once she has the frisbee.
    `${dog} { content: ""; position: absolute; left: ${dogAt(1)}; bottom: ${GROUND - 1}px; width: 36px; height: 26px; --bbc-run: ${stevieUrl("run")}; --bbc-stand: ${stevieUrl("stand")}; background: var(--bbc-stand) center / contain no-repeat; pointer-events: none; }`,
    // A red disc drawn in CSS (the emoji is blue). margin-bottom lifts it to
    // where the emoji's middle used to be.
    `${disc} { content: ""; position: absolute; left: calc(100% - 44px); bottom: ${MOUTH}px; margin-bottom: 3px; width: 12px; height: 4px; border-radius: 50%; pointer-events: none; z-index: 1;`,
    `  background: radial-gradient(ellipse at 50% 30%, #ff8a7a 0 20%, #e23a2e 45%, #b51f1a 100%); box-shadow: inset 0 -1px 0 rgb(0 0 0 / .25), 0 1px 1px rgb(0 0 0 / .15); }`,
    `@media (prefers-reduced-motion: no-preference) {`,
    `  ${dog} { animation: bbc-dog ${ms}ms linear both; }`,
    `  ${disc} { animation: bbc-disc ${ms}ms linear both; }`,
    `}`,
  ];
}

/** Dots for a starfield tile: [x, y, radius, color]. */
function starLayer(tile: [number, number], dots: [number, number, number, string][]): string {
  return dots
    .map(([x, y, r, c]) => `radial-gradient(circle at ${x}px ${y}px, ${c} 0 ${r}px, transparent ${r + 0.6}px) 0 0 / ${tile[0]}px ${tile[1]}px repeat-x`)
    .join(", ");
}

/**
 * Space: the "New" line becomes a glowing purple-to-pink orbit with colored
 * stars scattered above and below it (colored so they show on light pages
 * too). A rocket streaks along it trailing orange exhaust and parks nose-up
 * beside a ringed planet at the far end. The resting pose is the base style,
 * so with reduced motion you just see the finished scene.
 */
function spaceRules(): string[] {
  const d = DIVIDER;
  const line = `${d} > span[aria-hidden]`;
  const rocket = `${d}::after`;
  const planet = `${d} > span:first-child::after`;
  const trail = `${d} > span:first-child::before`;
  const ms = 2600;
  const ARRIVE = 72; // % of the run when the rocket reaches the planet
  const MID = 11; // px from the divider's bottom edge to the line
  const START = 36; // px; where the line starts, just after "New"
  const PARK = 48; // px from the right edge where the rocket parks

  // The 🚀 emoji points up-right; 45° turns it to fly level, -45° points it up.
  const at = (f: number) => `calc(${(f * 100).toFixed(2)}% + ${(START * (1 - f) - PARK * f).toFixed(1)}px)`;
  const trailWidth = (f: number) => `calc(${(f * 100).toFixed(2)}% - ${((START + PARK) * f).toFixed(1)}px)`;
  const frames: string[] = [];
  const trails: string[] = [];
  for (let k = 0; k <= 64; k += 4) {
    const f = k / ARRIVE;
    const wave = Math.sin(f * Math.PI * 2) * 3;
    const tilt = 45 - Math.cos(f * Math.PI * 2) * 6;
    frames.push(`${k}% { left: ${at(f)}; bottom: ${(MID - 9 + wave).toFixed(1)}px; transform: rotate(${tilt.toFixed(1)}deg); opacity: ${k === 0 ? 0 : 1}; }`);
    trails.push(`${k}% { width: ${trailWidth(f)}; opacity: ${k === 0 ? 0 : 1}; }`);
  }
  frames.push(
    `${ARRIVE}% { left: ${at(1)}; bottom: ${MID - 8}px; transform: rotate(25deg); opacity: 1; }`,
    `84% { left: ${at(1)}; bottom: ${MID - 2}px; transform: rotate(-52deg); opacity: 1; }`,
    `100% { left: ${at(1)}; bottom: ${MID - 4}px; transform: rotate(-45deg); opacity: 1; }`,
  );
  trails.push(`${ARRIVE}% { width: ${trailWidth(1)}; opacity: 1; }`, `95%, 100% { width: ${trailWidth(1)}; opacity: 0; }`);

  // Stars in a 20px-tall band centred on the line, repeating every 84px.
  const stars = (palette: string[]) =>
    starLayer([84, 20], [
      [6, 4, 1.1, palette[0]], [23, 15, 0.9, palette[1]], [37, 3, 0.8, palette[2]],
      [52, 16, 1.2, palette[0]], [66, 6, 0.9, palette[3]], [78, 14, 0.8, palette[1]],
    ]);

  return [
    `@keyframes bbc-rocket { ${frames.join(" ")} }`,
    `@keyframes bbc-trail { ${trails.join(" ")} }`,
    `@keyframes bbc-planet { 0% { opacity: 0; transform: scale(.4) rotate(-30deg); } 30% { opacity: 1; transform: scale(1) rotate(0deg); } 82% { transform: scale(1); } 90% { transform: scale(1.15); } 100% { opacity: 1; transform: scale(1); } }`,
    `@keyframes bbc-twinkle { 0%, 100% { opacity: .35; } 50% { opacity: 1; } }`,
    `${d} { position: relative; overflow: visible; padding-top: 20px !important; }`,
    `${line} { position: relative; height: 2px !important; border-radius: 1px; overflow: visible; background: linear-gradient(90deg, #8b7cf6, #4fa3ff 55%, #e46fd0) !important; }`,
    `html:not(.dark) ${line.slice(5)} { box-shadow: 0 0 6px rgb(124 108 240 / .45); }`,
    `html.dark ${line.slice(5)} { box-shadow: 0 0 8px rgb(139 124 246 / .7); }`,
    `html:not(.dark) ${line.slice(5)}::before { background: ${stars(["#e0a100", "#7c6cf0", "#3d8fe8", "#d257b8"])}; }`,
    `html.dark ${line.slice(5)}::before { background: ${stars(["#ffd75e", "#c3b8ff", "#8cc4ff", "#ff9be6"])}; }`,
    `${line}::before { content: ""; position: absolute; left: 0; right: 0; top: -9px; height: 20px; pointer-events: none; }`,
    `${trail} { content: ""; position: absolute; left: ${START}px; bottom: ${MID - 1}px; height: 3px; width: ${trailWidth(1)}; opacity: 0; border-radius: 2px; pointer-events: none;`,
    `  background: linear-gradient(90deg, transparent, rgb(255 166 77 / .35) 60%, rgb(255 120 60 / .95)); }`,
    `${rocket} { content: "🚀"; position: absolute; left: ${at(1)}; bottom: ${MID - 4}px; font-size: 18px; line-height: 1; text-transform: none; letter-spacing: 0; pointer-events: none; transform: rotate(-45deg); z-index: 1; }`,
    `${planet} { content: "🪐"; position: absolute; left: calc(100% - 26px); bottom: ${MID - 9}px; font-size: 19px; line-height: 1; pointer-events: none; }`,
    `@media (prefers-reduced-motion: no-preference) {`,
    `  ${line}::before { animation: bbc-twinkle 1.4s ease-in-out 4; }`,
    `  ${trail} { animation: bbc-trail ${ms}ms linear both; }`,
    `  ${rocket} { animation: bbc-rocket ${ms}ms linear both; }`,
    `  ${planet} { animation: bbc-planet ${ms}ms ease-out both; }`,
    `}`,
  ];
}

/**
 * Focus mode: only the conversation and the message box. The sidebar goes
 * away (its layout gap too, so the conversation recenters), the thread rail
 * and header actions hide, and the window buttons fade in only on hover.
 */
function focusRules(): string[] {
  return [
    `html .group.peer[data-side="left"]:has(> [data-sidebar="panel"]) { display: none !important; }`,
    `html [data-thread-rail], html [data-thread-header-pane-actions], html [data-thread-header-workflow-actions] { visibility: hidden !important; }`,
    `html [data-testid="app-window-title-bar"] > * { opacity: 0; transition: opacity 160ms ease; }`,
    `html [data-testid="app-window-title-bar"]:hover > *, html [data-testid="app-window-title-bar"]:focus-within > * { opacity: 1; }`,
  ];
}

/** Build the override stylesheet. `html`-prefixed selectors outrank theme CSS. */
export function buildCss(s: CustomizerSettings): string {
  const rules: string[] = [];

  const opacity = s.pageOpacity ?? BASELINES.pageOpacity;
  const light = READING_PRESETS.light.find((p) => p.id === s.readingLight);
  const dark = READING_PRESETS.dark.find((p) => p.id === s.readingDark);
  readingRules(rules, light, false, s.pageStyle, opacity);
  readingRules(rules, dark, true, s.pageStyle, opacity);

  if (s.uiScale !== null) rules.push(`html:root { font-size: ${(16 * s.uiScale) / 100}px; }`);

  const font = REPLY_FONTS.find((f) => f.id === s.replyFont);
  if (font) {
    rules.push(
      `${REPLY} { font-family: ${font.stack}; }`,
      `${REPLY} :is(h1, h2, h3, h4, h5, h6) { font-family: ${font.stack}; }`,
      `${REPLY} :is(code, pre, kbd, samp, .font-mono, .font-mono *) { font-family: var(--font-mono); }`,
    );
  }
  if (s.replySize !== null) {
    rules.push(
      `${REPLY} { font-size: ${s.replySize}px; }`,
      `${REPLY} :is(p, li, blockquote, td, th, .text-sm, .text-base) { font-size: inherit; }`,
    );
  }
  if (s.density !== "theme") rules.push(...densityRules(DENSITY[s.density]));

  if (s.conversationWidth !== null) {
    const width = s.conversationWidth === 0 ? "none" : `${s.conversationWidth}px`;
    rules.push(`html ${COLUMN}:not(:has([data-promptbox])) { max-width: ${width} !important; }`);
  }
  if (s.composerHeight !== null) {
    const h = s.composerHeight;
    const box = `html form[data-promptbox]:not([data-promptbox-compact])`;
    rules.push(`${box} [data-promptbox-editor-scroll] { min-height: ${h}px !important; }`);
    if (h > 48) {
      // bb shrinks an empty, unfocused box to a 48px one-liner ("compact").
      // Hold the chosen height there too so the box doesn't jump on focus.
      const idle = `html form[data-promptbox][data-promptbox-compact]`;
      rules.push(
        `${idle} [data-promptbox-main] { height: auto !important; min-height: ${h}px; align-items: flex-start !important; }`,
        `${idle} [data-promptbox-editor-scroll] { height: auto !important; max-height: none !important; min-height: ${h}px !important; padding-top: 12px !important; }`,
        `${idle} [data-promptbox-compact-content] { align-items: flex-start !important; }`,
      );
    }
    if (h <= 60) {
      // A short box also gets tighter padding so it really is one slim line.
      rules.push(
        `${box} [data-promptbox-editor-scroll] { padding-top: 8px !important; padding-bottom: 0 !important; }`,
        `${box} [data-promptbox-action-row] { padding-top: 2px !important; padding-bottom: 6px !important; }`,
      );
    }
  }

  if (s.messageSize !== null) {
    // One size for what you type and what you sent, so text doesn't jump on send.
    rules.push(
      `html [data-promptbox-editor-content] .ProseMirror { font-size: ${s.messageSize}px !important; }`,
      `html [data-message-column=""] .rounded-xl.bg-surface-recessed { font-size: ${s.messageSize}px !important; }`,
      `html [data-message-column=""] .rounded-xl.bg-surface-recessed :is(p, li, .text-sm, .text-base) { font-size: inherit; }`,
    );
  }

  // Replay: briefly stripping animations restarts them (see app.tsx replayDivider).
  if (s.newRunner !== "off") rules.push(`${DIVIDER}.bbc-restart, ${DIVIDER}.bbc-restart *, ${DIVIDER}.bbc-restart::after, ${DIVIDER}.bbc-restart *::before, ${DIVIDER}.bbc-restart *::after { animation: none !important; }`);
  if (s.newRunner === "cat") rules.push(...catRules());
  if (s.newRunner === "dog") rules.push(...dogFetchRules());
  if (s.newRunner === "space") rules.push(...spaceRules());

  if (s.focusMode) rules.push(...focusRules());

  return rules.join("\n");
}

// --------------------------------------------------------- light / dark

const MODE_KEY = "bb.theme"; // bb's own per-window mode setting (raw string)

export function getColorMode(): ColorMode {
  try {
    const raw = window.localStorage.getItem(MODE_KEY);
    return raw === "light" || raw === "dark" ? raw : "system";
  } catch {
    return "system";
  }
}

/**
 * Switch bb's light/dark mode. Writes bb's own setting and fires the storage
 * event bb listens for, so Settings → Appearance stays in sync. Falls back to
 * toggling the class directly if bb doesn't pick it up.
 */
export function setColorMode(mode: ColorMode) {
  const announce = (oldValue: string | null) =>
    window.dispatchEvent(
      new StorageEvent("storage", {
        key: MODE_KEY,
        oldValue,
        newValue: mode,
        storageArea: window.localStorage,
        url: window.location.href,
      }),
    );
  const wantDark = () =>
    mode === "dark" || (mode === "system" && window.matchMedia("(prefers-color-scheme: dark)").matches);
  const applyClass = () => document.documentElement.classList.toggle("dark", wantDark());

  const previous = window.localStorage.getItem(MODE_KEY);
  window.localStorage.setItem(MODE_KEY, mode);
  announce(previous);
  // Switch at once (as bb's own theme preview does) rather than waiting for bb.
  applyClass();

  // bb sometimes misses the first notice and puts the old mode back, which
  // made a second click necessary. Check twice more and repeat the notice
  // (a second click, in effect) until the page settles on the chosen mode.
  for (const delay of [150, 500]) {
    window.setTimeout(() => {
      if (window.localStorage.getItem(MODE_KEY) !== mode) return; // changed again since
      if (document.documentElement.classList.contains("dark") === wantDark()) return;
      announce(previous);
      applyClass();
    }, delay);
  }
}
