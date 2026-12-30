// Hand-drawn but clean charts. rough.js only computes the sketchy paths; we
// draw them as plain React SVG so styling, theming and animation stay ours.
// Clean comes from restraint: thin dashed gridlines, a soft tint under every
// hatched shape, one handwriting font, generous spacing, stable seeds (the
// wobble never changes between renders).
import { useEffect, useMemo, useState } from "react";
import type { ReactNode } from "react";
import rough from "roughjs";
import type { Options } from "roughjs/bin/core";
import type { Chart } from "./spec";
import { ROUGHNESS, getSettings, palette } from "./settings";

const base = rough.generator();

/**
 * rough.js generator that applies the Roughness setting: every shape method
 * takes its options last, so scale `roughness` and `bowing` there.
 */
export const gen: typeof base = new Proxy(base, {
  get(target, prop, receiver) {
    const value = Reflect.get(target, prop, receiver);
    if (typeof value !== "function" || prop === "toPaths" || prop === "opsToPath") {
      return typeof value === "function" ? value.bind(target) : value;
    }
    return (...args: unknown[]) => {
      const factor = ROUGHNESS[getSettings().roughness];
      const last = args[args.length - 1];
      if (factor !== 1 && last && typeof last === "object" && !Array.isArray(last)) {
        const o = last as Options;
        args[args.length - 1] = { ...o, roughness: (o.roughness ?? 1) * factor, bowing: (o.bowing ?? 1) * factor };
      }
      return (value as (...a: unknown[]) => unknown).apply(target, args);
    };
  },
});

/** Series colors for the current Ink setting. */
export function seriesColors(dark: boolean): string[] {
  const { color, ink } = getSettings();
  return palette(color, ink, dark);
}

const INK = "var(--sk-ink)";
const W = 640;

// ------------------------------------------------------------ helpers

export function hash(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return Math.abs(h) % 2147483646 || 1;
}

function niceStep(range: number, count: number): number {
  const rough = range / Math.max(1, count);
  const pow = 10 ** Math.floor(Math.log10(rough));
  const frac = rough / pow;
  return (frac <= 1 ? 1 : frac <= 2 ? 2 : frac <= 2.5 ? 2.5 : frac <= 5 ? 5 : 10) * pow;
}

function niceScale(min: number, max: number, count = 5): { lo: number; hi: number; ticks: number[] } {
  if (min === max) {
    max = min === 0 ? 1 : min + Math.abs(min) * 0.5;
    if (min > 0) min = 0;
  }
  const step = niceStep(max - min, count - 1);
  const lo = Math.floor(min / step) * step;
  const hi = Math.ceil(max / step) * step;
  const ticks: number[] = [];
  for (let v = lo; v <= hi + step / 2; v += step) ticks.push(Number(v.toPrecision(12)));
  return { lo, hi, ticks };
}

function compact(v: number): string {
  const a = Math.abs(v);
  if (a >= 1e9) return `${+(v / 1e9).toFixed(1)}B`;
  if (a >= 1e6) return `${+(v / 1e6).toFixed(1)}M`;
  if (a >= 1e4) return `${+(v / 1e3).toFixed(1)}k`;
  return v.toLocaleString(undefined, { maximumFractionDigits: 2 });
}

export function formatter(chart: Chart) {
  const wrap = (s: string) => `${chart.prefix}${s}${chart.unit}`;
  return {
    tick: (v: number) => wrap(compact(v)),
    value: (v: number) => wrap(Math.abs(v) >= 1e6 ? compact(v) : v.toLocaleString(undefined, { maximumFractionDigits: 2 })),
  };
}

const clip = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);

/** One rough drawable → SVG paths. Fill-hatch and outline paths get `pathLength` so they can be drawn on. */
export function Ink({ shapes, order }: { shapes: ReturnType<typeof gen.rectangle>[]; order: number }) {
  return (
    <g style={{ ["--i" as string]: order }}>
      {shapes.flatMap((shape, si) =>
        gen.toPaths(shape).map((p, pi) => (
          <path
            key={`${si}-${pi}`}
            d={p.d}
            stroke={p.stroke}
            strokeWidth={p.strokeWidth}
            fill={p.fill ?? "none"}
            strokeLinecap="round"
            strokeLinejoin="round"
            pathLength={p.fill && p.fill !== "none" ? undefined : 1}
            className={p.fill && p.fill !== "none" ? "sk-solid" : "sk-ink"}
          />
        )),
      )}
    </g>
  );
}

// ------------------------------------------------------------ chart parts

interface Ctx {
  chart: Chart;
  colors: string[];
  seed: number;
  fmt: ReturnType<typeof formatter>;
}

const hatch = (ctx: Ctx, color: string, i: number, extra: Options = {}): Options => ({
  seed: ctx.seed + i * 7,
  roughness: 1,
  bowing: 0.8,
  stroke: color,
  strokeWidth: 1.4,
  fill: color,
  fillStyle: "hachure",
  hachureGap: 5,
  hachureAngle: -41 + (i % 3) * 28,
  fillWeight: 1.1,
  ...extra,
});

const line = (ctx: Ctx, i: number, extra: Options = {}): Options => ({
  seed: ctx.seed + 1000 + i,
  roughness: 0.8,
  bowing: 0.6,
  stroke: INK,
  strokeWidth: 1.2,
  ...extra,
});

function YAxisLabel({ text, x, y }: { text: string; x: number; y: number }) {
  return (
    <text x={x} y={y} transform={`rotate(-90 ${x} ${y})`} textAnchor="middle" className="sk-axis-title">
      {text}
    </text>
  );
}

function CategoryChart({ ctx }: { ctx: Ctx }) {
  const { chart, colors, fmt } = ctx;
  const H = 300;
  const n = chart.labels.length;
  const sums = chart.labels.map((_, i) => chart.series.reduce((a, s) => a + Math.max(0, s.values[i]!), 0));
  const negs = chart.labels.map((_, i) => chart.series.reduce((a, s) => a + Math.min(0, s.values[i]!), 0));
  const all = chart.series.flatMap((s) => s.values);
  const stacked = chart.stacked && chart.type === "bar";
  const scale = niceScale(Math.min(0, ...(stacked ? negs : all)), Math.max(0, ...(stacked ? sums : all)));
  const tickWidth = Math.max(...scale.ticks.map((t) => fmt.tick(t).length));
  const left = Math.max(40, tickWidth * 7.4 + 16) + (chart.yLabel ? 18 : 0);
  const rotate = n > 8 || chart.labels.some((l) => l.length > 12 && n > 4);
  const bottom = (rotate ? 58 : 34) + (chart.xLabel ? 20 : 0);
  const top = 18;
  const right = 18;
  const pw = W - left - right;
  const ph = H - top - bottom;
  const y = (v: number) => top + ph - ((v - scale.lo) / (scale.hi - scale.lo)) * ph;
  const group = pw / n;
  const cx = (i: number) => left + group * (i + 0.5);
  const base = y(0);

  const parts: ReactNode[] = [];
  let order = 0;

  // gridlines + ticks
  scale.ticks.forEach((t) => {
    parts.push(
      <g key={`t${t}`}>
        {t !== 0 ? <line x1={left} x2={W - right} y1={y(t)} y2={y(t)} className="sk-grid" /> : null}
        <text x={left - 10} y={y(t) + 4} textAnchor="end" className="sk-tick">
          {fmt.tick(t)}
        </text>
      </g>,
    );
  });

  if (chart.type === "bar") {
    const inner = group * (n > 16 ? 0.8 : 0.66);
    const k = stacked ? 1 : chart.series.length;
    const barW = inner / k;
    const gap = k > 1 ? Math.min(4, barW * 0.12) : 0;
    const showValues = !stacked && n * k <= 24;
    const pos = chart.labels.map(() => 0);
    const neg = chart.labels.map(() => 0);
    chart.series.forEach((s, si) => {
      const color = colors[si % colors.length]!;
      s.values.forEach((v, i) => {
        const x0 = left + group * i + (group - inner) / 2 + (stacked ? 0 : si * barW) + gap / 2;
        let from = 0;
        let to = v;
        if (stacked) {
          if (v >= 0) {
            from = pos[i]!;
            to = pos[i]! + v;
            pos[i] = to;
          } else {
            from = neg[i]!;
            to = neg[i]! + v;
            neg[i] = to;
          }
        }
        const yTop = Math.min(y(from), y(to));
        const h = Math.max(1, Math.abs(y(to) - y(from)));
        const w = barW - gap;
        parts.push(
          <g key={`b${si}-${i}`}>
            <title>{`${chart.labels[i]}${chart.series.length > 1 ? ` · ${s.name}` : ""}: ${fmt.value(v)}`}</title>
            <rect x={x0} y={yTop} width={w} height={h} rx={3} fill={color} className="sk-tint" />
            <Ink order={order++} shapes={[gen.rectangle(x0, yTop, w, h, hatch(ctx, color, si * 31 + i))]} />
            {showValues ? (
              <text x={x0 + w / 2} y={v >= 0 ? yTop - 6 : yTop + h + 14} textAnchor="middle" className="sk-value">
                {fmt.value(v)}
              </text>
            ) : null}
          </g>,
        );
      });
    });
  } else {
    // line / area
    chart.series.forEach((s, si) => {
      const color = colors[si % colors.length]!;
      const pts = s.values.map((v, i) => [cx(i), y(v)] as [number, number]);
      if (chart.type === "area") {
        const poly: [number, number][] = [[pts[0]![0], base], ...pts, [pts[pts.length - 1]![0], base]];
        parts.push(
          <g key={`a${si}`}>
            <polygon points={poly.map((p) => p.join(",")).join(" ")} fill={color} className="sk-tint sk-tint-soft" />
            <Ink order={order++} shapes={[gen.polygon(poly, hatch(ctx, color, si, { stroke: "none", hachureGap: 7, fillWeight: 0.9 }))]} />
          </g>,
        );
      }
      const opts = line(ctx, si, { stroke: color, strokeWidth: 2.3, roughness: 0.7 });
      parts.push(<Ink key={`l${si}`} order={order++} shapes={[pts.length > 2 ? gen.curve(pts, opts) : gen.linearPath(pts, opts)]} />);
      const labelPoints = chart.series.length === 1 && n <= 10;
      pts.forEach(([px, py], i) => {
        parts.push(
          <g key={`p${si}-${i}`}>
            <title>{`${chart.labels[i]}${chart.series.length > 1 ? ` · ${s.name}` : ""}: ${fmt.value(s.values[i]!)}`}</title>
            <circle cx={px} cy={py} r={4.2} fill="var(--sk-paper)" />
            <Ink order={order} shapes={[gen.circle(px, py, 8, { seed: ctx.seed + si * 97 + i, roughness: 0.6, stroke: color, strokeWidth: 1.6, fill: color, fillStyle: "solid" })]} />
            {labelPoints ? (
              <text x={px} y={py - 11} textAnchor="middle" className="sk-value">
                {fmt.value(s.values[i]!)}
              </text>
            ) : null}
          </g>,
        );
      });
    });
  }

  // axes on top of bars
  parts.push(<Ink key="axis-x" order={0} shapes={[gen.line(left - 4, base, W - right + 2, base, line(ctx, 1))]} />);
  parts.push(<Ink key="axis-y" order={0} shapes={[gen.line(left, top - 6, left, top + ph + 2, line(ctx, 2))]} />);

  // x labels (thinned when crowded)
  const every = Math.ceil(n / (rotate ? 18 : 12));
  chart.labels.forEach((label, i) => {
    if (i % every !== 0) return;
    const ly = top + ph + 18;
    parts.push(
      rotate ? (
        <text key={`x${i}`} x={cx(i)} y={ly} transform={`rotate(-32 ${cx(i)} ${ly})`} textAnchor="end" className="sk-tick">
          {clip(label, 16)}
        </text>
      ) : (
        <text key={`x${i}`} x={cx(i)} y={ly} textAnchor="middle" className="sk-tick">
          {clip(label, Math.max(6, Math.floor(group / 7)))}
        </text>
      ),
    );
  });

  if (chart.xLabel) parts.push(<text key="xl" x={left + pw / 2} y={H - 6} textAnchor="middle" className="sk-axis-title">{chart.xLabel}</text>);
  if (chart.yLabel) parts.push(<YAxisLabel key="yl" text={chart.yLabel} x={14} y={top + ph / 2} />);

  return <Frame height={H} label={chart}>{parts}</Frame>;
}

function HBarChart({ ctx }: { ctx: Ctx }) {
  const { chart, colors, fmt } = ctx;
  const n = chart.labels.length;
  const k = chart.series.length;
  const row = Math.max(26, Math.min(40, 260 / n));
  const top = 10;
  const bottom = 30 + (chart.xLabel ? 20 : 0);
  const H = top + bottom + row * n;
  const longest = Math.max(...chart.labels.map((l) => Math.min(22, l.length)));
  const left = Math.min(180, longest * 7.4 + 22);
  const right = 54;
  const pw = W - left - right;
  const all = chart.series.flatMap((s) => s.values);
  const scale = niceScale(Math.min(0, ...all), Math.max(0, ...all));
  const x = (v: number) => left + ((v - scale.lo) / (scale.hi - scale.lo)) * pw;
  const parts: ReactNode[] = [];
  let order = 0;

  scale.ticks.forEach((t) => {
    parts.push(
      <g key={`t${t}`}>
        {t !== 0 ? <line y1={top} y2={top + row * n} x1={x(t)} x2={x(t)} className="sk-grid" /> : null}
        <text x={x(t)} y={top + row * n + 18} textAnchor="middle" className="sk-tick">
          {fmt.tick(t)}
        </text>
      </g>,
    );
  });

  const inner = row * 0.64;
  const barH = inner / k;
  chart.labels.forEach((label, i) => {
    const ry = top + row * i + (row - inner) / 2;
    parts.push(
      <text key={`y${i}`} x={left - 10} y={top + row * i + row / 2 + 4} textAnchor="end" className="sk-tick sk-tick-strong">
        {clip(label, 22)}
      </text>,
    );
    chart.series.forEach((s, si) => {
      const color = colors[si % colors.length]!;
      const v = s.values[i]!;
      const x0 = Math.min(x(0), x(v));
      const w = Math.max(1, Math.abs(x(v) - x(0)));
      const by = ry + si * barH + (k > 1 ? 1.5 : 0);
      const bh = barH - (k > 1 ? 3 : 0);
      parts.push(
        <g key={`b${si}-${i}`}>
          <title>{`${label}${k > 1 ? ` · ${s.name}` : ""}: ${fmt.value(v)}`}</title>
          <rect x={x0} y={by} width={w} height={bh} rx={3} fill={color} className="sk-tint" />
          <Ink order={order++} shapes={[gen.rectangle(x0, by, w, bh, hatch(ctx, color, si * 31 + i, { hachureAngle: 50 + (si % 3) * 25 }))]} />
          <text x={v >= 0 ? x0 + w + 6 : x0 - 6} y={by + bh / 2 + 4} textAnchor={v >= 0 ? "start" : "end"} className="sk-value">
            {fmt.value(v)}
          </text>
        </g>,
      );
    });
  });
  parts.push(<Ink key="axis" order={0} shapes={[gen.line(x(0), top - 4, x(0), top + row * n + 3, line(ctx, 3))]} />);
  if (chart.xLabel) parts.push(<text key="xl" x={left + pw / 2} y={H - 6} textAnchor="middle" className="sk-axis-title">{chart.xLabel}</text>);
  return <Frame height={H} label={chart}>{parts}</Frame>;
}

function sector(cx: number, cy: number, r: number, r0: number, a0: number, a1: number): string {
  const p = (r: number, a: number) => `${(cx + r * Math.cos(a)).toFixed(2)} ${(cy + r * Math.sin(a)).toFixed(2)}`;
  const large = a1 - a0 > Math.PI ? 1 : 0;
  if (r0 <= 0) return `M${cx} ${cy} L${p(r, a0)} A${r} ${r} 0 ${large} 1 ${p(r, a1)} Z`;
  return `M${p(r, a0)} A${r} ${r} 0 ${large} 1 ${p(r, a1)} L${p(r0, a1)} A${r0} ${r0} 0 ${large} 0 ${p(r0, a0)} Z`;
}

function PieChart({ ctx }: { ctx: Ctx }) {
  const { chart, colors, fmt } = ctx;
  const values = chart.series[0]!.values;
  const total = values.reduce((a, b) => a + b, 0) || 1;
  const rows = Math.min(values.length, 10);
  const H = Math.max(240, 40 + rows * 26);
  const R = Math.min(105, (H - 30) / 2);
  const cx = 30 + R;
  const cy = H / 2;
  const r0 = chart.type === "donut" ? R * 0.58 : 0;
  const parts: ReactNode[] = [];
  let a = -Math.PI / 2;

  values.forEach((v, i) => {
    if (v <= 0) return;
    const color = colors[i % colors.length]!;
    const sweep = (v / total) * Math.PI * 2;
    // a full circle can't be one arc: split it in two
    const spans: [number, number][] = sweep > Math.PI * 1.999 ? [[a, a + Math.PI], [a + Math.PI, a + sweep]] : [[a, a + sweep]];
    spans.forEach(([s0, s1], j) => {
      const d = sector(cx, cy, R, r0, s0, s1);
      parts.push(
        <g key={`s${i}-${j}`}>
          <title>{`${chart.labels[i]}: ${fmt.value(v)} (${Math.round((v / total) * 100)}%)`}</title>
          <path d={d} fill={color} className="sk-tint" />
          <Ink order={i} shapes={[gen.path(d, hatch(ctx, color, i, { strokeWidth: 1.3, roughness: 0.9 }))]} />
        </g>,
      );
    });
    a += sweep;
  });

  // Values that are already percentages: the center names the biggest slice
  // instead of a meaningless "100% total", and the legend skips the share.
  const isShare = chart.unit.trim() === "%";
  if (r0 > 0) {
    const top = values.indexOf(Math.max(...values));
    parts.push(
      <g key="center">
        <text x={cx} y={cy - 2} textAnchor="middle" className="sk-center">
          {isShare ? `${Math.round((values[top]! / total) * 100)}%` : fmt.value(total)}
        </text>
        <text x={cx} y={cy + 16} textAnchor="middle" className="sk-tick">
          {isShare ? clip(chart.labels[top] ?? "", 16) : "total"}
        </text>
      </g>,
    );
  }

  // legend on the right
  const lx = cx + R + 44;
  const ly = cy - (rows * 26) / 2 + 13;
  values.slice(0, rows).forEach((v, i) => {
    const color = colors[i % colors.length]!;
    const y = ly + i * 26;
    parts.push(
      <g key={`lg${i}`}>
        <rect x={lx} y={y - 9} width={14} height={14} rx={2} fill={color} className="sk-tint" />
        <Ink order={values.length + i} shapes={[gen.rectangle(lx, y - 9, 14, 14, hatch(ctx, color, 200 + i, { hachureGap: 3.5, strokeWidth: 1.1 }))]} />
        <text x={lx + 24} y={y + 3} className="sk-legend">
          {clip(chart.labels[i] ?? "", 24)}
        </text>
        <text x={W - 20} y={y + 3} textAnchor="end" className="sk-value">
          {fmt.value(v)}
          {isShare ? null : <tspan className="sk-pct"> {Math.round((v / total) * 100)}%</tspan>}
        </text>
      </g>,
    );
  });
  if (values.length > rows) {
    parts.push(
      <text key="more" x={lx} y={ly + rows * 26} className="sk-tick">
        +{values.length - rows} more
      </text>,
    );
  }
  return <Frame height={H} label={chart}>{parts}</Frame>;
}

function ScatterChart({ ctx }: { ctx: Ctx }) {
  const { chart, colors, fmt } = ctx;
  const H = 300;
  const pts = chart.series.flatMap((s) => s.points);
  const xs = niceScale(Math.min(...pts.map((p) => p[0])), Math.max(...pts.map((p) => p[0])));
  const ys = niceScale(Math.min(0, ...pts.map((p) => p[1])), Math.max(...pts.map((p) => p[1])));
  const tickWidth = Math.max(...ys.ticks.map((t) => fmt.tick(t).length));
  const left = Math.max(40, tickWidth * 7.4 + 16) + (chart.yLabel ? 18 : 0);
  const top = 16;
  const right = 18;
  const bottom = 34 + (chart.xLabel ? 20 : 0);
  const pw = W - left - right;
  const ph = H - top - bottom;
  const x = (v: number) => left + ((v - xs.lo) / (xs.hi - xs.lo)) * pw;
  const y = (v: number) => top + ph - ((v - ys.lo) / (ys.hi - ys.lo)) * ph;
  const parts: ReactNode[] = [];

  ys.ticks.forEach((t) => {
    parts.push(
      <g key={`y${t}`}>
        <line x1={left} x2={W - right} y1={y(t)} y2={y(t)} className="sk-grid" />
        <text x={left - 10} y={y(t) + 4} textAnchor="end" className="sk-tick">
          {fmt.tick(t)}
        </text>
      </g>,
    );
  });
  xs.ticks.forEach((t) => {
    parts.push(
      <text key={`x${t}`} x={x(t)} y={top + ph + 18} textAnchor="middle" className="sk-tick">
        {compact(t)}
      </text>,
    );
  });
  chart.series.forEach((s, si) => {
    const color = colors[si % colors.length]!;
    s.points.forEach(([px, py], i) => {
      parts.push(
        <g key={`p${si}-${i}`}>
          <title>{`${chart.series.length > 1 ? `${s.name}: ` : ""}(${compact(px)}, ${fmt.value(py)})`}</title>
          <circle cx={x(px)} cy={y(py)} r={5} fill={color} className="sk-tint sk-tint-strong" />
          <Ink order={si * 4 + (i % 4)} shapes={[gen.circle(x(px), y(py), 10, { seed: ctx.seed + si * 131 + i, roughness: 0.7, stroke: color, strokeWidth: 1.4 })]} />
        </g>,
      );
    });
  });
  parts.push(<Ink key="ax" order={0} shapes={[gen.line(left - 4, top + ph, W - right + 2, top + ph, line(ctx, 1))]} />);
  parts.push(<Ink key="ay" order={0} shapes={[gen.line(left, top - 6, left, top + ph + 2, line(ctx, 2))]} />);
  if (chart.xLabel) parts.push(<text key="xl" x={left + pw / 2} y={H - 6} textAnchor="middle" className="sk-axis-title">{chart.xLabel}</text>);
  if (chart.yLabel) parts.push(<YAxisLabel key="yl" text={chart.yLabel} x={14} y={top + ph / 2} />);
  return <Frame height={H} label={chart}>{parts}</Frame>;
}

function Frame({ height, label, children }: { height: number; label: Chart; children: ReactNode }) {
  const name = [label.title, label.type === "hbar" ? "bar chart" : `${label.type} chart`].filter(Boolean).join(", ");
  return (
    <svg viewBox={`0 0 ${W} ${height}`} className="sk-svg" role="img" aria-label={name}>
      {children}
    </svg>
  );
}

// ------------------------------------------------------------ public

export function useIsDark(): boolean {
  const [dark, setDark] = useState(() => document.documentElement.classList.contains("dark"));
  useEffect(() => {
    const root = document.documentElement;
    const observer = new MutationObserver(() => setDark(root.classList.contains("dark")));
    observer.observe(root, { attributes: true, attributeFilter: ["class"] });
    return () => observer.disconnect();
  }, []);
  return dark;
}

function Swatch({ color, seed }: { color: string; seed: number }) {
  return (
    <svg viewBox="0 0 14 14" width="13" height="13" aria-hidden="true" className="shrink-0">
      <rect x="1" y="1" width="12" height="12" rx="2" fill={color} className="sk-tint" />
      {gen.toPaths(gen.rectangle(1, 1, 12, 12, { seed, roughness: 0.8, stroke: color, strokeWidth: 1.1, fill: color, fillStyle: "hachure", hachureGap: 3, fillWeight: 1 })).map((p, i) => (
        <path key={i} d={p.d} stroke={p.stroke} strokeWidth={p.strokeWidth} fill={p.fill ?? "none"} strokeLinecap="round" />
      ))}
    </svg>
  );
}

function DataTable({ chart }: { chart: Chart }) {
  const fmt = formatter(chart);
  if (chart.type === "scatter") {
    return (
      <table>
        <thead><tr><th>Series</th><th>{chart.xLabel ?? "x"}</th><th>{chart.yLabel ?? "y"}</th></tr></thead>
        <tbody>
          {chart.series.flatMap((s) => s.points.map((p, i) => <tr key={`${s.name}${i}`}><td>{s.name}</td><td>{compact(p[0])}</td><td>{fmt.value(p[1])}</td></tr>))}
        </tbody>
      </table>
    );
  }
  return (
    <table>
      <thead>
        <tr>
          <th>{chart.xLabel ?? ""}</th>
          {chart.series.map((s) => <th key={s.name}>{s.name}</th>)}
        </tr>
      </thead>
      <tbody>
        {chart.labels.map((label, i) => (
          <tr key={`${label}${i}`}>
            <td>{label}</td>
            {chart.series.map((s) => <td key={s.name}>{fmt.value(s.values[i]!)}</td>)}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/** A finished chart card. `animate` draws the ink on once. */
export function SketchChart({ chart, seedSource, animate }: { chart: Chart; seedSource: string; animate: boolean }) {
  const dark = useIsDark();
  const [showData, setShowData] = useState(false);
  const colors = chart.colors?.length ? chart.colors : seriesColors(dark);
  const ctx = useMemo<Ctx>(() => ({ chart, colors, seed: hash(seedSource), fmt: formatter(chart) }), [chart, colors, seedSource]);
  const legend = chart.series.length > 1 && chart.type !== "pie" && chart.type !== "donut";

  return (
    <figure className="sk-card" data-animate={animate ? "" : undefined}>
      {chart.title || chart.subtitle ? (
        <figcaption className="sk-caption">
          {chart.title ? <div className="sk-title">{chart.title}</div> : null}
          {chart.subtitle ? <div className="sk-sub">{chart.subtitle}</div> : null}
        </figcaption>
      ) : null}
      {legend ? (
        <div className="sk-legend-row">
          {chart.series.map((s, i) => (
            <span key={s.name} className="sk-legend-item">
              <Swatch color={colors[i % colors.length]!} seed={ctx.seed + i} />
              {s.name}
            </span>
          ))}
        </div>
      ) : null}
      {chart.type === "pie" || chart.type === "donut" ? (
        <PieChart ctx={ctx} />
      ) : chart.type === "hbar" ? (
        <HBarChart ctx={ctx} />
      ) : chart.type === "scatter" ? (
        <ScatterChart ctx={ctx} />
      ) : (
        <CategoryChart ctx={ctx} />
      )}
      <div className="sk-actions">
        <button type="button" className="sk-link" onClick={() => setShowData((v) => !v)} aria-expanded={showData}>
          {showData ? "Hide data" : "Show data"}
        </button>
      </div>
      {showData ? (
        <div className="sk-data">
          <DataTable chart={chart} />
        </div>
      ) : null}
    </figure>
  );
}
