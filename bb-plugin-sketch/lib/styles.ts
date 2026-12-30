// Global stylesheet: the handwriting font, chart cards, and the hand-drawn
// look for Markdown tables in replies.
import { KALAM_FACES } from "./font";
import { mainColor, type SketchSettings } from "./settings";

// --sk-hand is set by the Sketch settings ("Your reply font").
const HAND = `var(--sk-hand, 'Sketch Kalam', 'Noteworthy', 'Chalkboard SE', 'Segoe Print', cursive)`;

const svg = (body: string, viewBox: string) =>
  `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' viewBox='${viewBox}' preserveAspectRatio='none'>${body}</svg>`)}")`;

/** A wobbly pen line, stretched across each cell's bottom edge. */
const penLine = (color: string, opacity: number) =>
  svg(
    `<path d='M0 2.2 C 22 1.2 41 3 64 2 S 108 1.1 131 2.3 S 176 3 200 1.8' fill='none' stroke='${color}' stroke-opacity='${opacity}' stroke-width='1.1' vector-effect='non-scaling-stroke' stroke-linecap='round'/>`,
    "0 0 200 4",
  );

/** A highlighter swipe behind the header text. */
const marker = (color: string, opacity: number) =>
  svg(
    `<path d='M1 7 C 18 4.5 36 6.8 55 5.2 S 86 4.6 99 6.2 L 98.6 16.4 C 74 18.6 46 15.6 22 17.4 S 4 17 1.4 16.2 Z' fill='${color}' fill-opacity='${opacity}'/>`,
    "0 0 100 20",
  );

/** A highlighter block that covers the whole header cell, with wobbly edges. */
const markerFull = (color: string, opacity: number) =>
  svg(
    `<path d='M0 1.6 C 24 .6 52 2.2 76 1.1 S 96 1.8 100 1.2 L 100 18.8 C 78 19.8 50 18.2 24 19.4 S 3 18.6 0 19.2 Z' fill='${color}' fill-opacity='${opacity}'/>`,
    "0 0 100 20",
  );

/**
 * The table highlighter as the user set it (Sketch style → Tables). `html:root`
 * outranks the base rules, which use the default coral swipe.
 */
export function highlightCss(s: SketchSettings): string {
  const STRENGTH = { light: 0.5, medium: 1, strong: 1.9 } as const;
  const out: string[] = [];
  for (const dark of [false, true]) {
    const scope = `html:root${dark ? ".dark" : ":not(.dark)"}:not([data-sk-tables="off"])`;
    const T = `${scope} :is([data-markdown-preview], .sk-data) table`;
    const ink = dark ? "#f0eee8" : "#2d2a24";
    const line = penLine(ink, dark ? 0.55 : 0.6);
    const color = mainColor(s.color, dark);
    if (s.highlightShape === "none") {
      out.push(`${T} thead th { background-image: ${line} !important; background-size: 100% 4px !important; background-position: 0 100% !important; }`);
    } else {
      const base = s.highlightShape === "full" ? (dark ? 0.16 : 0.15) : dark ? 0.17 : 0.2;
      const opacity = Math.min(0.85, base * STRENGTH[s.highlightStrength]);
      // The theme accent is a CSS variable, which a data-URL image can't read, so
      // draw it as a plain band instead of the wobbly marker.
      const img =
        s.color === "theme"
          ? `linear-gradient(color-mix(in srgb, ${color} ${Math.round(opacity * 100)}%, transparent), color-mix(in srgb, ${color} ${Math.round(opacity * 100)}%, transparent))`
          : s.highlightShape === "full"
            ? markerFull(color, opacity)
            : marker(color, opacity);
      const place =
        s.highlightShape === "full"
          ? { size: "100% 100%", pos: "0 0" }
          : s.highlightShape === "underline"
            ? { size: s.color === "theme" ? "100% 18%" : "100% 30%", pos: s.color === "theme" ? "0 86%" : "0 94%" }
            : { size: s.color === "theme" ? "100% 44%" : "100% 62%", pos: "0 76%" };
      out.push(
        `${T} thead th { background-image: ${img}, ${line} !important; background-size: ${place.size}, 100% 4px !important; background-position: ${place.pos}, 0 100% !important; }`,
      );
    }
    out.push(
      s.rowHover
        ? `${T} tbody tr:hover { background-color: color-mix(in srgb, ${color} ${dark ? 9 : 6}%, transparent) !important; }`
        : `${T} tbody tr:hover { background-color: transparent !important; }`,
    );
  }
  return out.join("\n");
}

function tableRules(scope: string, ink: string, accent: string, dark: boolean): string {
  const T = `${scope} :is([data-markdown-preview], .sk-data) table`;
  return `
${T} {
  border-collapse: separate !important; border-spacing: 0; border: 1.6px solid ${dark ? "rgb(240 238 232 / .34)" : "rgb(45 42 36 / .42)"} !important;
  border-radius: 14px 5px 12px 6px / 6px 12px 5px 14px; overflow: hidden; font-variant-numeric: tabular-nums;
  background: color-mix(in srgb, var(--foreground) ${dark ? 3 : 1.5}%, transparent);
}
${T} thead { background: transparent !important; }
${T} :is(th, td) { border: 0 !important; padding: 7px 14px !important; vertical-align: top; text-align: left; }
${T} thead th {
  font-family: ${HAND}; font-weight: 700; font-size: 1.04em; letter-spacing: .1px; color: var(--foreground);
  background-image: ${marker(accent, dark ? 0.17 : 0.2)}, ${penLine(ink, dark ? 0.55 : 0.6)} !important;
  background-repeat: no-repeat; background-size: 100% 62%, 100% 4px; background-position: 0 76%, 0 100%;
}
${T} tbody tr:not(:last-child) td { background-image: ${penLine(ink, dark ? 0.24 : 0.22)}; background-repeat: no-repeat; background-size: 100% 4px; background-position: 0 100%; }
${T} tbody td:first-child { font-weight: 500; }
${T} tbody tr { transition: background-color 120ms ease; }
${T} tbody tr:hover { background-color: color-mix(in srgb, ${accent} ${dark ? 9 : 6}%, transparent); }
`;
}

const CHART = `
.sk-card {
  --sk-ink: color-mix(in srgb, var(--foreground) 58%, transparent);
  --sk-paper: color-mix(in srgb, var(--foreground) 2.5%, var(--background));
  margin: 12px 0; padding: 14px 16px 6px; border-radius: 16px;
  background-color: var(--sk-paper);
  background-image: radial-gradient(color-mix(in srgb, var(--foreground) 7%, transparent) 0.8px, transparent 1.1px);
  background-size: 16px 16px;
  border: 1px solid color-mix(in srgb, var(--foreground) 9%, transparent);
}
.sk-caption { margin: 0 2px 4px; }
.sk-title { font-family: ${HAND}; font-weight: 700; font-size: 1.18rem; line-height: 1.3; color: var(--foreground); }
.sk-sub { font-size: .8rem; color: var(--muted-foreground); margin-top: 1px; }
.sk-legend-row { display: flex; flex-wrap: wrap; gap: 4px 14px; margin: 2px 2px 2px; font-family: ${HAND}; font-size: .9rem; color: var(--foreground); }
.sk-legend-item { display: inline-flex; align-items: center; gap: 6px; }
.sk-svg { display: block; width: 100%; height: auto; overflow: visible; }
.sk-svg text { font-family: ${HAND}; }
.sk-tick { font-size: 12.5px; fill: var(--muted-foreground); }
.sk-tick-strong { fill: var(--foreground); font-size: 13px; }
.sk-value { font-size: 12.5px; fill: var(--foreground); }
.sk-pct { fill: var(--muted-foreground); }
.sk-legend { font-size: 13.5px; fill: var(--foreground); }
.sk-center { font-size: 20px; font-weight: 700; fill: var(--foreground); }
.sk-axis-title { font-size: 12.5px; fill: var(--muted-foreground); }
.sk-grid { stroke: color-mix(in srgb, var(--foreground) 13%, transparent); stroke-width: 1; stroke-dasharray: 2 5; stroke-linecap: round; }
.sk-tint { opacity: .15; }
html.dark .sk-tint { opacity: .2; }
.sk-tint-soft { opacity: .09 !important; }
.sk-tint-strong { opacity: .32 !important; }
.sk-actions { display: flex; justify-content: flex-end; margin-top: 2px; }
.sk-link { border: 0; background: none; padding: 2px 4px; font-size: 11px; color: var(--muted-foreground); cursor: pointer; border-radius: 4px; }
.sk-link:hover { color: var(--foreground); text-decoration: underline; text-underline-offset: 2px; }
.sk-data { margin: 6px 0 8px; overflow-x: auto; font-size: .85rem; }

.sk-card[data-animate] .sk-ink { stroke-dasharray: 1; stroke-dashoffset: 1; animation: sk-draw .75s cubic-bezier(.3,.7,.4,1) forwards; animation-delay: calc(min(var(--i, 0), 28) * 38ms); }
.sk-card[data-animate] :is(.sk-tint, .sk-solid) { animation: sk-fade .7s ease-out both; animation-delay: .15s; }
.sk-card[data-animate] text { animation: sk-fade .5s ease-out both; animation-delay: .35s; }
@keyframes sk-draw { to { stroke-dashoffset: 0; } }
@keyframes sk-fade { from { opacity: 0; } }

.sk-pending { display: flex; align-items: center; gap: 10px; margin: 12px 0; padding: 16px; border-radius: 16px; border: 1px dashed color-mix(in srgb, var(--foreground) 18%, transparent); color: var(--muted-foreground); font-family: ${HAND}; font-size: .95rem; }
.sk-pending path { stroke-dasharray: 60; animation: sk-scribble 1.4s ease-in-out infinite alternate; }
@keyframes sk-scribble { from { stroke-dashoffset: 60; } to { stroke-dashoffset: 0; } }
.sk-error { margin: -4px 0 10px; font-size: 11.5px; color: var(--muted-foreground); }

@media (prefers-reduced-motion: reduce) {
  .sk-card[data-animate] *, .sk-pending path { animation: none !important; stroke-dashoffset: 0 !important; }
}
`;

const BLOCKS = `
/* ---- blocks: todo, timeline, flow, compare ---- */
.sk-caption-row { display: flex; align-items: center; justify-content: space-between; gap: 12px; }
.sk-card:is(.sk-todo, .sk-timeline, .sk-flow, .sk-compare) { padding-bottom: 12px; }

.sk-progress { display: inline-flex; align-items: center; gap: 8px; flex-shrink: 0; }
.sk-progress svg { display: block; }
.sk-progress-text { font-family: ${HAND}; font-size: .9rem; color: var(--muted-foreground); font-variant-numeric: tabular-nums; }
.sk-todo-list { list-style: none; margin: 4px 0 0; padding: 0; }
.sk-todo-list li { display: flex; align-items: flex-start; gap: 8px; padding: 3px 0; }
.sk-check { flex-shrink: 0; margin-top: 1px; padding: 0; border: 0; background: none; cursor: pointer; border-radius: 4px; }
.sk-check:focus-visible { outline: 2px solid var(--ring, currentColor); outline-offset: 1px; }
.sk-check svg { display: block; }
.sk-todo-text {
  font-family: ${HAND}; font-size: 1.02rem; line-height: 1.45; color: var(--foreground); cursor: pointer;
  background-image: ${svg("<path d='M0 2.4 C 30 1.4 60 3.1 100 2 S 160 1.2 200 2.6' fill='none' stroke='#948d82' stroke-width='1.6' vector-effect='non-scaling-stroke' stroke-linecap='round'/>", "0 0 200 4")};
  background-repeat: no-repeat; background-position: 0 58%; background-size: 0% 5px; transition: background-size 260ms ease, color 200ms ease;
}
.sk-todo-list li[data-done] .sk-todo-text { color: var(--muted-foreground); background-size: 100% 5px; }

.sk-tl { list-style: none; margin: 6px 0 0; padding: 0; }
.sk-tl li { display: grid; grid-template-columns: 26px 1fr; column-gap: 10px; position: relative; padding-bottom: 12px; }
.sk-tl[data-dates] li { grid-template-columns: minmax(64px, max-content) 26px 1fr; }
.sk-tl li:last-child { padding-bottom: 0; }
.sk-tl-date { font-family: ${HAND}; font-size: .92rem; color: var(--muted-foreground); text-align: right; padding-top: 3px; white-space: nowrap; font-variant-numeric: tabular-nums; }
.sk-tl-rail { position: relative; display: flex; justify-content: center; }
.sk-tl-rail svg { position: relative; z-index: 1; background: var(--sk-paper); border-radius: 50%; }
.sk-tl li:not(:last-child) .sk-tl-rail::after {
  content: ""; position: absolute; top: 22px; bottom: -14px; left: 50%; width: 4px; translate: -50% 0;
  background-image: ${svg("<path d='M2 0 C 1 25 3 50 2 75 S 1.2 100 2 100' fill='none' stroke='#948d82' stroke-width='1.3' vector-effect='non-scaling-stroke' stroke-linecap='round'/>", "0 0 4 100")};
  background-size: 4px 100%; opacity: .8;
}
.sk-tl li[data-state="next"] .sk-tl-rail::after { opacity: .4; }
.sk-tl-body { padding-top: 1px; min-width: 0; }
.sk-tl-title { font-family: ${HAND}; font-weight: 700; font-size: 1.02rem; line-height: 1.35; color: var(--foreground); }
.sk-tl li[data-state="next"] .sk-tl-title { color: color-mix(in srgb, var(--foreground) 70%, transparent); }
.sk-tl-text { font-size: .86rem; line-height: 1.45; color: var(--muted-foreground); margin-top: 1px; }
.sk-tl-now { display: inline-block; margin-left: 8px; padding: 0 7px; border-radius: 9px; font-size: .75rem; font-weight: 700; vertical-align: 2px; color: var(--background); background: ${"var(--sk-now, #d97757)"}; }
html.dark .sk-tl-now { --sk-now: #ec9a7c; }
.sk-tl li[data-state="now"] .sk-tl-dot { animation: sk-pulse 2.2s ease-in-out infinite; }
@keyframes sk-pulse { 0%, 100% { transform: scale(1); } 50% { transform: scale(1.12); } }
.sk-card[data-animate] .sk-tl li { animation: sk-rise .45s ease-out both; animation-delay: calc(min(var(--i, 0), 14) * 70ms); }
@keyframes sk-rise { from { opacity: 0; transform: translateY(4px); } }

.sk-flow-svg { margin: 4px auto 0; height: auto; }
.sk-card.sk-mermaid { padding: 14px; overflow-x: auto; }
.sk-panel-preview .sk-card { margin: 0; }
.sk-panel-table { margin: 8px 0 0; font-size: .8rem; }
.sk-panel-table table { width: 100%; }
.sk-mermaid-img { display: block; margin: 0 auto; user-select: none; }
.sk-card[data-animate] .sk-mermaid-img { animation: sk-fade .6s ease-out both; }
.sk-sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; }
.sk-flow-node { font-size: 14px; fill: var(--foreground); }
.sk-flow-label { font-size: 12px; fill: var(--muted-foreground); }
.sk-flow-label-bg { fill: var(--sk-paper); }

.sk-compare-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(170px, 1fr)); gap: 14px; margin-top: 6px; }
.sk-option { position: relative; padding: 14px 14px 12px; border-radius: 10px; }
.sk-option[data-best] { background: color-mix(in srgb, var(--accent) 7%, transparent); }
.sk-frame { position: absolute; inset: 0; pointer-events: none; }
.sk-frame svg { position: absolute; inset: 0; overflow: visible; }
.sk-pick {
  position: absolute; top: -10px; right: 12px; padding: 1px 9px; font-family: ${HAND}; font-weight: 700; font-size: .82rem;
  color: var(--foreground); background-image: ${marker("#d97757", 0.38)}; background-size: 100% 100%; rotate: 2deg;
}
html.dark .sk-pick { background-image: ${marker("#ec9a7c", 0.3)}; }
.sk-option-name { margin: 0; font-family: ${HAND}; font-weight: 700; font-size: 1.12rem; line-height: 1.25; color: var(--foreground); }
.sk-option-sub { margin: 2px 0 0; font-size: .82rem; color: var(--muted-foreground); line-height: 1.4; }
.sk-facts { margin: 8px 0 0; display: grid; gap: 2px; font-size: .84rem; }
.sk-facts div { display: flex; justify-content: space-between; gap: 10px; }
.sk-facts dt { color: var(--muted-foreground); }
.sk-facts dd { margin: 0; font-weight: 600; color: var(--foreground); text-align: right; font-variant-numeric: tabular-nums; }
.sk-proscons { list-style: none; margin: 10px 0 0; padding: 0; display: grid; gap: 4px; }
.sk-proscons li { display: flex; gap: 7px; align-items: flex-start; font-size: .86rem; line-height: 1.4; color: var(--foreground); }
.sk-proscons li[data-con] { color: color-mix(in srgb, var(--foreground) 82%, transparent); }
.sk-mark { flex-shrink: 0; margin-top: 2px; }
.sk-verdict { margin: 10px 0 0; padding-top: 8px; font-family: ${HAND}; font-size: .95rem; line-height: 1.35; color: var(--foreground);
  background-image: ${penLine("#888", 0.5)}; background-repeat: no-repeat; background-size: 100% 4px; background-position: 0 0; }

@media (prefers-reduced-motion: reduce) {
  .sk-tl li[data-state="now"] .sk-tl-dot, .sk-card[data-animate] .sk-tl li { animation: none !important; }
  .sk-todo-text { transition: none; }
}
`;

export const STYLES = [
  KALAM_FACES,
  CHART,
  BLOCKS,
  tableRules('html:not(.dark):not([data-sk-tables="off"])', "#2d2a24", "#d97757", false),
  tableRules('html.dark:not([data-sk-tables="off"])', "#f0eee8", "#ec9a7c", true),
].join("\n");
