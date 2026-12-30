// Renderers for ```todo, ```timeline, ```flow and ```compare. Same sketchbook
// look as the charts: dotted paper, Kalam, rough ink with soft tints.
import { useLayoutEffect, useMemo, useRef, useState } from "react";
import type { ReactNode } from "react";
import { Ink, gen, hash, seriesColors, useIsDark } from "./chart";
import { meaningColors } from "./settings";
import type { Compare, EventState, Flow, NodeShape, Timeline, Todo } from "./blocks-spec";

type Drawable = ReturnType<typeof gen.rectangle>;

function Card({ title, aside, animate, kind, children }: { title: string | null; aside?: ReactNode; animate: boolean; kind: string; children: ReactNode }) {
  return (
    <figure className={`sk-card sk-${kind}`} data-animate={animate ? "" : undefined}>
      {title || aside ? (
        <figcaption className="sk-caption sk-caption-row">
          {title ? <div className="sk-title">{title}</div> : <span />}
          {aside}
        </figcaption>
      ) : null}
      {children}
    </figure>
  );
}

/** Rough paths at a fixed size, for small inline glyphs. */
function Glyph({ w, h, shapes, className }: { w: number; h: number; shapes: Drawable[]; className?: string }) {
  return (
    <svg viewBox={`0 0 ${w} ${h}`} width={w} height={h} className={className} aria-hidden="true">
      <Ink shapes={shapes} order={0} />
    </svg>
  );
}

function useColors(): string[] {
  return seriesColors(useIsDark());
}

// ------------------------------------------------------------ todo

function loadChecks(key: string): Record<number, boolean> {
  try {
    return JSON.parse(localStorage.getItem(key) ?? "{}");
  } catch {
    return {};
  }
}

export function TodoBlock({ todo, storageKey, seedSource, animate }: { todo: Todo; storageKey: string; seedSource: string; animate: boolean }) {
  const colors = useColors();
  const seed = hash(seedSource);
  const key = `bb-sketch.todo.${storageKey}`;
  const [checks, setChecks] = useState<Record<number, boolean>>(() => loadChecks(key));
  const isDone = (i: number) => checks[i] ?? todo.items[i]!.done;
  const toggle = (i: number) => {
    const next = { ...checks, [i]: !isDone(i) };
    setChecks(next);
    try {
      localStorage.setItem(key, JSON.stringify(next));
    } catch {
      /* storage full or blocked: still toggles for this view */
    }
  };
  const done = todo.items.filter((_, i) => isDone(i)).length;
  const total = todo.items.length;
  const green = meaningColors(useIsDark()).good;
  const barW = 120;
  const fillW = Math.max(0, (barW - 4) * (done / total));

  return (
    <Card
      kind="todo"
      title={todo.title}
      animate={animate}
      aside={
        <span className="sk-progress" aria-label={`${done} of ${total} done`}>
          <svg viewBox={`0 0 ${barW} 12`} width={barW} height={12} aria-hidden="true">
            {fillW > 1 ? (
              <>
                <rect x={2} y={2} width={fillW} height={8} rx={2} fill={green} className="sk-tint-strong sk-tint" />
                <Ink order={1} shapes={[gen.rectangle(2, 2, fillW, 8, { seed: seed + 3, roughness: 0.7, stroke: "none", fill: green, fillStyle: "hachure", hachureGap: 3, fillWeight: 1 })]} />
              </>
            ) : null}
            <Ink order={0} shapes={[gen.rectangle(1, 1, barW - 2, 10, { seed: seed + 1, roughness: 0.8, stroke: "var(--sk-ink)", strokeWidth: 1.1 })]} />
          </svg>
          <span className="sk-progress-text">
            {done}/{total}
          </span>
        </span>
      }
    >
      <ul className="sk-todo-list">
        {todo.items.map((item, i) => {
          const on = isDone(i);
          return (
            <li key={i} data-done={on || undefined}>
              <button type="button" className="sk-check" role="checkbox" aria-checked={on} onClick={() => toggle(i)}>
                <Glyph
                  w={20}
                  h={20}
                  shapes={[
                    gen.rectangle(2.5, 3, 14.5, 14, { seed: seed + i * 11, roughness: 1, bowing: 1.2, stroke: "var(--sk-ink)", strokeWidth: 1.2 }),
                    ...(on
                      ? [gen.linearPath([[5, 10], [9, 15], [18.5, 2]], { seed: seed + i * 11 + 5, roughness: 0.9, stroke: green, strokeWidth: 2.2 })]
                      : []),
                  ]}
                />
              </button>
              <span className="sk-todo-text" onClick={() => toggle(i)}>
                {item.text}
              </span>
            </li>
          );
        })}
      </ul>
    </Card>
  );
}

// ------------------------------------------------------------ timeline

function Dot({ state, color, seed }: { state: EventState; color: string; seed: number }) {
  const shapes: Drawable[] = [];
  if (state === "next") {
    shapes.push(gen.circle(12, 12, 13, { seed, roughness: 0.9, stroke: "var(--sk-ink)", strokeWidth: 1.2, strokeLineDash: [3, 3] }));
  } else {
    shapes.push(gen.circle(12, 12, 14, { seed, roughness: 0.9, stroke: color, strokeWidth: 1.4, fill: color, fillStyle: state === "now" ? "solid" : "hachure", hachureGap: 2.6, fillWeight: 1 }));
    if (state === "now") shapes.push(gen.circle(12, 12, 21, { seed: seed + 1, roughness: 1.1, stroke: color, strokeWidth: 1.1 }));
  }
  return (
    <svg viewBox="0 0 24 24" width={24} height={24} className="sk-tl-dot" data-state={state} aria-hidden="true">
      {state !== "next" ? <circle cx={12} cy={12} r={7} fill={color} className="sk-tint" /> : null}
      <Ink shapes={shapes} order={0} />
    </svg>
  );
}

export function TimelineBlock({ timeline, seedSource, animate }: { timeline: Timeline; seedSource: string; animate: boolean }) {
  const colors = useColors();
  const seed = hash(seedSource);
  const hasDates = timeline.events.some((e) => e.date);
  const label: Record<EventState, string> = { done: "done", now: "now", next: "planned", plain: "" };
  return (
    <Card kind="timeline" title={timeline.title} animate={animate}>
      <ol className="sk-tl" data-dates={hasDates || undefined}>
        {timeline.events.map((e, i) => (
          <li key={i} data-state={e.state} style={{ ["--i" as string]: i }}>
            {hasDates ? <div className="sk-tl-date">{e.date ?? ""}</div> : null}
            <div className="sk-tl-rail">
              <Dot state={e.state} color={e.state === "now" ? colors[0]! : colors[1]!} seed={seed + i * 13} />
            </div>
            <div className="sk-tl-body">
              <div className="sk-tl-title">
                {e.title}
                {e.state === "now" ? <span className="sk-tl-now">now</span> : null}
              </div>
              {e.text ? <div className="sk-tl-text">{e.text}</div> : null}
              {label[e.state] && e.state !== "now" ? <span className="sk-sr">({label[e.state]})</span> : null}
            </div>
          </li>
        ))}
      </ol>
    </Card>
  );
}

// ------------------------------------------------------------ flow

interface Placed {
  id: string;
  label: string[];
  shape: NodeShape;
  color: number | null;
  rank: number;
  x: number; // center
  y: number;
  w: number;
  h: number;
}

const CHAR_W = 7.6;
const LINE_H = 17;

function wrap(text: string, max = 18): string[] {
  const words = text.split(/\s+/);
  const out: string[] = [];
  let cur = "";
  for (const w of words) {
    if (!cur) cur = w;
    else if ((cur + " " + w).length <= max) cur += " " + w;
    else {
      out.push(cur);
      cur = w;
    }
  }
  if (cur) out.push(cur);
  return out.slice(0, 3);
}

function layout(flow: Flow): { nodes: Placed[]; width: number; height: number; dir: "LR" | "TB" } {
  const ids = flow.nodes.map((n) => n.id);
  const out = new Map<string, string[]>(ids.map((id) => [id, []]));
  for (const e of flow.edges) out.get(e.from)?.push(e.to);

  // Drop back edges (cycles) for ranking.
  const state = new Map<string, 0 | 1 | 2>();
  const forward = new Map<string, string[]>(ids.map((id) => [id, []]));
  const visit = (id: string) => {
    state.set(id, 1);
    for (const to of out.get(id) ?? []) {
      const s = state.get(to) ?? 0;
      if (s === 1) continue; // back edge
      forward.get(id)!.push(to);
      if (s === 0) visit(to);
    }
    state.set(id, 2);
  };
  for (const id of ids) if (!state.get(id)) visit(id);

  // Longest-path ranks over the DAG.
  const rank = new Map<string, number>(ids.map((id) => [id, 0]));
  const indeg = new Map<string, number>(ids.map((id) => [id, 0]));
  for (const tos of forward.values()) for (const t of tos) indeg.set(t, (indeg.get(t) ?? 0) + 1);
  const queue = ids.filter((id) => indeg.get(id) === 0);
  while (queue.length) {
    const id = queue.shift()!;
    for (const t of forward.get(id)!) {
      rank.set(t, Math.max(rank.get(t)!, rank.get(id)! + 1));
      indeg.set(t, indeg.get(t)! - 1);
      if (indeg.get(t) === 0) queue.push(t);
    }
  }

  const layers: string[][] = [];
  for (const id of ids) (layers[rank.get(id)!] ??= []).push(id);
  // Order within layers by the mean position of their parents (two sweeps).
  const preds = new Map<string, string[]>(ids.map((id) => [id, []]));
  for (const [from, tos] of forward) for (const t of tos) preds.get(t)!.push(from);
  for (let sweep = 0; sweep < 2; sweep++) {
    for (let r = 1; r < layers.length; r++) {
      const pos = new Map(layers[r - 1]!.map((id, i) => [id, i]));
      const score = (id: string) => {
        const ps = preds.get(id)!.filter((p) => pos.has(p));
        return ps.length ? ps.reduce((a, p) => a + pos.get(p)!, 0) / ps.length : Infinity;
      };
      layers[r] = [...layers[r]!].sort((a, b) => {
        const d = score(a) - score(b);
        return Number.isFinite(d) ? d : 0;
      });
    }
  }

  const byId = new Map(flow.nodes.map((n) => [n.id, n]));
  const size = (id: string) => {
    const n = byId.get(id)!;
    const label = wrap(n.label, n.shape === "diamond" ? 14 : 18);
    const textW = Math.max(...label.map((l) => l.length)) * CHAR_W;
    let w = Math.max(64, textW + 30);
    let h = label.length * LINE_H + 20;
    if (n.shape === "diamond") {
      w = Math.max(90, textW * 1.5 + 30);
      h = Math.max(56, label.length * LINE_H * 1.6 + 26);
    } else if (n.shape === "circle") {
      w = h = Math.max(56, textW + 22, label.length * LINE_H + 26);
    }
    return { label, w, h };
  };
  const sized = new Map(ids.map((id) => [id, size(id)]));

  const GAP_RANK = 64;
  const GAP_NODE = 26;
  const layerSpan = (layer: string[], axis: "w" | "h") => layer.reduce((a, id) => a + sized.get(id)![axis], 0) + GAP_NODE * (layer.length - 1);
  const layerDepth = (layer: string[], axis: "w" | "h") => Math.max(...layer.map((id) => sized.get(id)![axis]));
  const lrWidth = layers.reduce((a, l) => a + layerDepth(l, "w"), 0) + GAP_RANK * (layers.length - 1);
  const dir: "LR" | "TB" = flow.direction ?? (lrWidth > 600 ? "TB" : "LR");

  const placed: Placed[] = [];
  if (dir === "LR") {
    const height = Math.max(...layers.map((l) => layerSpan(l, "h")));
    let x = 0;
    for (const layer of layers) {
      const depth = layerDepth(layer, "w");
      let y = (height - layerSpan(layer, "h")) / 2;
      for (const id of layer) {
        const s = sized.get(id)!;
        const n = byId.get(id)!;
        placed.push({ id, label: s.label, shape: n.shape, color: n.color, rank: rank.get(id)!, x: x + depth / 2, y: y + s.h / 2, w: s.w, h: s.h });
        y += s.h + GAP_NODE;
      }
      x += depth + GAP_RANK;
    }
    return { nodes: placed, width: x - GAP_RANK, height, dir };
  }
  const width = Math.max(...layers.map((l) => layerSpan(l, "w")));
  let y = 0;
  for (const layer of layers) {
    const depth = layerDepth(layer, "h");
    let x = (width - layerSpan(layer, "w")) / 2;
    for (const id of layer) {
      const s = sized.get(id)!;
      const n = byId.get(id)!;
      placed.push({ id, label: s.label, shape: n.shape, color: n.color, rank: rank.get(id)!, x: x + s.w / 2, y: y + depth / 2, w: s.w, h: s.h });
      x += s.w + GAP_NODE;
    }
    y += depth + GAP_RANK * 0.75;
  }
  return { nodes: placed, width, height: y - GAP_RANK * 0.75, dir };
}

/** Where a ray from the node's center toward (tx, ty) leaves its outline. */
function edgePoint(n: Placed, tx: number, ty: number, pad = 4): [number, number] {
  const dx = tx - n.x;
  const dy = ty - n.y;
  if (dx === 0 && dy === 0) return [n.x, n.y];
  const hw = n.w / 2 + pad;
  const hh = n.h / 2 + pad;
  let t: number;
  if (n.shape === "diamond") t = 1 / (Math.abs(dx) / hw + Math.abs(dy) / hh);
  else if (n.shape === "circle") t = hw / Math.hypot(dx, dy);
  else t = Math.min(hw / Math.abs(dx || 1e-9), hh / Math.abs(dy || 1e-9));
  return [n.x + dx * t, n.y + dy * t];
}

const SHAPE_COLOR: Record<NodeShape, number> = { box: 1, round: 0, diamond: 3, circle: 2 };

export function FlowBlock({ flow, seedSource, animate }: { flow: Flow; seedSource: string; animate: boolean }) {
  const colors = useColors();
  const seed = hash(seedSource);
  const { nodes, width, height, dir } = useMemo(() => layout(flow), [flow]);
  const M = 14;
  const W = width + M * 2;
  const H = height + M * 2;
  const at = new Map(nodes.map((n) => [n.id, n]));

  const loops = flow.edges.some((e) => (at.get(e.to)?.rank ?? 0) <= (at.get(e.from)?.rank ?? 0));
  // Room for edges that loop back around the outside.
  const VW = W + (loops && dir === "TB" ? 56 : 0);
  const VH = H + (loops && dir === "LR" ? 46 : 0);
  const parts: ReactNode[] = [];
  const labels: ReactNode[] = [];
  flow.edges.forEach((e, i) => {
    const a = at.get(e.from);
    const b = at.get(e.to);
    if (!a || !b || a === b) return;
    const opts = { seed: seed + 500 + i * 7, roughness: 0.75, bowing: 0.5, stroke: "var(--sk-ink)", strokeWidth: 1.3, ...(e.dashed ? { strokeLineDash: [5, 5] } : {}) };
    const forward = b.rank > a.rank;
    let pts: [number, number][];
    if (forward) {
      const s = dir === "LR" ? edgePoint(a, a.x + 1000, a.y + (b.y - a.y) * 0.15) : edgePoint(a, a.x + (b.x - a.x) * 0.15, a.y + 1000);
      const t = dir === "LR" ? edgePoint(b, b.x - 1000, b.y - (b.y - a.y) * 0.15) : edgePoint(b, b.x - (b.x - a.x) * 0.15, b.y - 1000);
      if (Math.abs((dir === "LR" ? s[1] - t[1] : s[0] - t[0])) < 2) pts = [s, t];
      else {
        const k = 0.42;
        pts =
          dir === "LR"
            ? [s, [s[0] + (t[0] - s[0]) * k, s[1] + (t[1] - s[1]) * 0.12], [t[0] - (t[0] - s[0]) * k, t[1] - (t[1] - s[1]) * 0.12], t]
            : [s, [s[0] + (t[0] - s[0]) * 0.12, s[1] + (t[1] - s[1]) * k], [t[0] - (t[0] - s[0]) * 0.12, t[1] - (t[1] - s[1]) * k], t];
      }
    } else {
      // Back or same-rank edge: loop around the outside.
      const off = 34 + (i % 3) * 8;
      if (dir === "LR") {
        const s = edgePoint(a, a.x, a.y + 1000);
        const t = edgePoint(b, b.x, b.y + 1000);
        const low = Math.max(s[1], t[1]) + off;
        pts = [s, [s[0] - 6, low - 6], [(s[0] + t[0]) / 2, low], [t[0] + 6, low - 6], t];
      } else {
        const s = edgePoint(a, a.x + 1000, a.y);
        const t = edgePoint(b, b.x + 1000, b.y);
        const far = Math.max(s[0], t[0]) + off;
        pts = [s, [far - 6, s[1] - 4], [far, (s[1] + t[1]) / 2], [far - 6, t[1] + 4], t];
      }
    }
    const drawn: Drawable[] = [pts.length === 2 ? gen.line(pts[0]![0], pts[0]![1], pts[1]![0], pts[1]![1], opts) : gen.curve(pts, opts)];
    // Arrowhead
    const [ex, ey] = pts[pts.length - 1]!;
    const [px, py] = pts[pts.length - 2]!;
    const ang = Math.atan2(ey - py, ex - px);
    const head = (d: number): [number, number] => [ex - 10 * Math.cos(ang + d), ey - 10 * Math.sin(ang + d)];
    drawn.push(gen.linearPath([head(0.45), [ex, ey], head(-0.45)], { ...opts, strokeLineDash: undefined, seed: opts.seed + 3, roughness: 0.5 }));
    parts.push(<Ink key={`e${i}`} order={a.rank * 2 + 1} shapes={drawn} />);
    if (e.label) {
      const mid = pts.length === 2 ? [(pts[0]![0] + pts[1]![0]) / 2, (pts[0]![1] + pts[1]![1]) / 2] : pts.length === 4 ? [(pts[1]![0] + pts[2]![0]) / 2, (pts[1]![1] + pts[2]![1]) / 2] : pts[2]!;
      const lw = e.label.length * 6.6 + 10;
      labels.push(
        <g key={`l${i}`}>
          <rect x={mid[0]! - lw / 2} y={mid[1]! - 9} width={lw} height={17} rx={6} className="sk-flow-label-bg" />
          <text x={mid[0]} y={mid[1]! + 4} textAnchor="middle" className="sk-flow-label">
            {e.label}
          </text>
        </g>,
      );
    }
  });

  nodes.forEach((n, i) => {
    const color = colors[(n.color ?? SHAPE_COLOR[n.shape]) % colors.length]!;
    const o = { seed: seed + i * 17, roughness: 0.9, bowing: 0.8, stroke: color, strokeWidth: 1.5 };
    const left = n.x - n.w / 2;
    const top = n.y - n.h / 2;
    let tint: ReactNode;
    let shape: Drawable;
    if (n.shape === "diamond") {
      const p: [number, number][] = [[n.x, top], [n.x + n.w / 2, n.y], [n.x, top + n.h], [left, n.y]];
      tint = <polygon points={p.map((q) => q.join(",")).join(" ")} fill={color} className="sk-tint" />;
      shape = gen.polygon(p, o);
    } else if (n.shape === "circle") {
      tint = <circle cx={n.x} cy={n.y} r={n.w / 2} fill={color} className="sk-tint" />;
      shape = gen.circle(n.x, n.y, n.w, o);
    } else if (n.shape === "round") {
      const r = n.h / 2;
      tint = <rect x={left} y={top} width={n.w} height={n.h} rx={r} fill={color} className="sk-tint" />;
      shape = gen.path(
        `M${left + r} ${top} H${left + n.w - r} A${r} ${r} 0 0 1 ${left + n.w - r} ${top + n.h} H${left + r} A${r} ${r} 0 0 1 ${left + r} ${top} Z`,
        o,
      );
    } else {
      tint = <rect x={left} y={top} width={n.w} height={n.h} rx={5} fill={color} className="sk-tint" />;
      shape = gen.rectangle(left, top, n.w, n.h, o);
    }
    const y0 = n.y - ((n.label.length - 1) * LINE_H) / 2 + 5;
    parts.push(
      <g key={`n${n.id}`}>
        {tint}
        <Ink order={n.rank * 2} shapes={[shape]} />
        <text x={n.x} y={y0} textAnchor="middle" className="sk-flow-node">
          {n.label.map((l, j) => (
            <tspan key={j} x={n.x} dy={j === 0 ? 0 : LINE_H}>
              {l}
            </tspan>
          ))}
        </text>
      </g>,
    );
  });

  return (
    <Card kind="flow" title={flow.title} animate={animate}>
      <svg
        viewBox={`${-M} ${-M} ${VW} ${VH}`}
        className="sk-svg sk-flow-svg"
        style={{ width: VW, maxWidth: "100%" }}
        role="img"
        aria-label={[flow.title, "diagram:", flow.edges.map((e) => `${e.from} to ${e.to}`).join(", ")].filter(Boolean).join(" ")}
      >
        {parts}
        {labels}
      </svg>
    </Card>
  );
}

// ------------------------------------------------------------ compare

/** A rough border drawn at the element's measured size. */
function RoughFrame({ seed, color, strong }: { seed: number; color: string; strong: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState<{ w: number; h: number } | null>(null);
  useLayoutEffect(() => {
    const el = ref.current?.parentElement;
    if (!el) return;
    const measure = () => setSize({ w: el.offsetWidth, h: el.offsetHeight });
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return (
    <div ref={ref} className="sk-frame" aria-hidden="true">
      {size && size.w > 10 ? (
        <svg width={size.w} height={size.h} viewBox={`0 0 ${size.w} ${size.h}`}>
          <Ink
            order={0}
            shapes={[
              gen.rectangle(2, 2, size.w - 4, size.h - 4, {
                seed,
                roughness: 1.1,
                bowing: 1.4,
                stroke: strong ? color : "var(--sk-ink)",
                strokeWidth: strong ? 2 : 1.2,
              }),
            ]}
          />
        </svg>
      ) : null}
    </div>
  );
}

function Mark({ kind, color, seed }: { kind: "pro" | "con"; color: string; seed: number }) {
  const o = { seed, roughness: 0.7, stroke: color, strokeWidth: 1.8 };
  return (
    <Glyph
      w={14}
      h={14}
      className="sk-mark"
      shapes={kind === "pro" ? [gen.linearPath([[2, 7.5], [5.5, 11], [12, 3]], o)] : [gen.line(3, 3, 11, 11, o), gen.line(11, 3, 3, 11, { ...o, seed: seed + 1 })]}
    />
  );
}

export function CompareBlock({ compare, seedSource, animate }: { compare: Compare; seedSource: string; animate: boolean }) {
  const colors = useColors();
  const seed = hash(seedSource);
  const accent = colors[0]!;
  const { good, bad } = meaningColors(useIsDark());
  return (
    <Card kind="compare" title={compare.title} animate={animate}>
      <div className="sk-compare-grid" style={{ ["--cols" as string]: compare.options.length }}>
        {compare.options.map((o, i) => (
          <section key={i} className="sk-option" data-best={o.best || undefined} style={{ ["--accent" as string]: accent }}>
            <RoughFrame seed={seed + i * 31} color={accent} strong={o.best} />
            {o.best ? <span className="sk-pick">our pick</span> : null}
            <h4 className="sk-option-name">{o.name}</h4>
            {o.subtitle ? <p className="sk-option-sub">{o.subtitle}</p> : null}
            {o.facts.length ? (
              <dl className="sk-facts">
                {o.facts.map(([k, v], j) => (
                  <div key={j}>
                    <dt>{k}</dt>
                    <dd>{v}</dd>
                  </div>
                ))}
              </dl>
            ) : null}
            {o.pros.length || o.cons.length ? (
              <ul className="sk-proscons">
                {o.pros.map((p, j) => (
                  <li key={`p${j}`}>
                    <Mark kind="pro" color={good} seed={seed + i * 31 + j * 3 + 7} />
                    <span>{p}</span>
                  </li>
                ))}
                {o.cons.map((c, j) => (
                  <li key={`c${j}`} data-con="">
                    <Mark kind="con" color={bad} seed={seed + i * 31 + j * 3 + 101} />
                    <span>{c}</span>
                  </li>
                ))}
              </ul>
            ) : null}
            {o.verdict ? <p className="sk-verdict">{o.verdict}</p> : null}
          </section>
        ))}
      </div>
    </Card>
  );
}
