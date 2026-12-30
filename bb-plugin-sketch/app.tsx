// Sketch — hand-drawn but clean charts and tables in replies.
//
// ```chart fences in assistant messages render as sketched charts (see
// skills/sketch-charts/SKILL.md for the format). A content script adds the
// handwriting font and gives Markdown tables a pen-and-paper look.
import { Fragment, useEffect, useMemo, useRef, useState } from "react";
import type { CSSProperties, JSX } from "react";
import { definePluginApp } from "@get-bb/plugin-sdk/app";
import type { ExperimentalCodeFenceRendererProps } from "@get-bb/plugin-sdk/app";
import { parseChart } from "./lib/spec";
import { SketchChart, hash, useIsDark } from "./lib/chart";
import { STYLES, highlightCss } from "./lib/styles";
import { parseCompare, parseFlow, parseTimeline, parseTodo, type Parsed } from "./lib/blocks-spec";
import { CompareBlock, FlowBlock, TimelineBlock, TodoBlock } from "./lib/blocks";
import { drawKey, getSettings, settingsCss, subscribe, useSketchSettings, watchOtherWindows } from "./lib/settings";
import { SketchPanel } from "./lib/panel";

const STYLE_ID = "bb-sketch-styles";
const DRAWN_KEY = "bb-sketch.drawn";

/** Charts draw themselves on once; afterwards (scrolling back, reloads) they just appear. */
function firstDraw(key: string): boolean {
  const mode = getSettings().animation;
  if (mode === "never") return false;
  if (mode === "always") return true;
  try {
    const seen = new Set<string>(JSON.parse(sessionStorage.getItem(DRAWN_KEY) ?? "[]"));
    if (seen.has(key)) return false;
    seen.add(key);
    sessionStorage.setItem(DRAWN_KEY, JSON.stringify([...seen].slice(-300)));
    return true;
  } catch {
    return true;
  }
}

function Pending({ what = "a chart" }: { what?: string }) {
  return (
    <div className="sk-pending" role="status">
      <svg viewBox="0 0 48 16" width="48" height="16" aria-hidden="true">
        <path d="M2 11c5-6 8 4 13-1s7-5 11 0 8 3 12-2 6-3 8 0" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
      </svg>
      Sketching {what}…
    </div>
  );
}

function ChartFence({ code, status, index, message, Original }: ExperimentalCodeFenceRendererProps) {
  const settings = useSketchSettings();
  const key = `${message.id}#chart#${index}`;
  const parsed = useMemo(() => (status === "streaming" ? null : parseChart(code)), [code, status]);
  const animate = useMemo(() => (parsed?.ok ? firstDraw(key) : false), [parsed, key]);

  if (status === "streaming") return <Pending />;
  if (!parsed || !parsed.ok) {
    return (
      <>
        <Original />
        <p className="sk-error">Couldn't draw this chart: {parsed?.ok === false ? parsed.error : "no data"}</p>
      </>
    );
  }
  return <SketchChart key={drawKey(settings)} chart={parsed.chart} seedSource={code} animate={animate} />;
}

/** One fence renderer for a non-chart block: parse when closed, draw or fall back to the code. */
function blockFence<T>(name: string, what: string, parse: (code: string) => Parsed<T>, render: (value: T, ctx: { key: string; code: string; animate: boolean }) => JSX.Element) {
  return function BlockFence({ code, status, index, message, Original }: ExperimentalCodeFenceRendererProps) {
    const settings = useSketchSettings();
    const key = `${message.id}#${name}#${index}`;
    const parsed = useMemo(() => (status === "streaming" ? null : parse(code)), [code, status]);
    const animate = useMemo(() => (parsed?.ok ? firstDraw(key) : false), [parsed, key]);
    if (status === "streaming") return <Pending what={what} />;
    if (!parsed || !parsed.ok) {
      return (
        <>
          <Original />
          <p className="sk-error">Couldn't draw this {name}: {parsed?.ok === false ? parsed.error : "nothing to draw"}</p>
        </>
      );
    }
    return <Fragment key={drawKey(settings)}>{render(parsed.value, { key, code, animate })}</Fragment>;
  };
}

const TodoFence = blockFence("checklist", "a checklist", parseTodo, (todo, c) => (
  <TodoBlock todo={todo} storageKey={c.key} seedSource={c.code} animate={c.animate} />
));
const TimelineFence = blockFence("timeline", "a timeline", parseTimeline, (timeline, c) => (
  <TimelineBlock timeline={timeline} seedSource={c.code} animate={c.animate} />
));
const FlowFence = blockFence("diagram", "a diagram", parseFlow, (flow, c) => (
  <FlowBlock flow={flow} seedSource={c.code} animate={c.animate} />
));
const CompareFence = blockFence("comparison", "a comparison", parseCompare, (compare, c) => (
  <CompareBlock compare={compare} seedSource={c.code} animate={c.animate} />
));

type MermaidState =
  | { phase: "loading" }
  | { phase: "done"; url: string; width: number; height: number; type: string }
  | { phase: "error"; message: string };

/** ```mermaid blocks, drawn by Mermaid with its hand-drawn look and shown as an image. */
function MermaidFence({ code, status, index, message, Original }: ExperimentalCodeFenceRendererProps) {
  const dark = useIsDark();
  const { mermaid: look, font } = useSketchSettings();
  const box = useRef<HTMLDivElement>(null);
  const [state, setState] = useState<MermaidState>({ phase: "loading" });
  const key = `${message.id}#mermaid#${index}`;
  const animate = useMemo(() => (status === "streaming" ? false : firstDraw(key)), [key, status]);

  useEffect(() => {
    if (status === "streaming") return;
    let cancelled = false;
    let url: string | null = null;
    setState({ phase: "loading" });
    const width = box.current?.getBoundingClientRect().width ?? 0;
    import("./lib/mermaid-render")
      .then(({ renderMermaid }) => renderMermaid(code, { dark, seed: hash(code) % 100000, width: Math.max(0, width - 28), handDrawn: look === "hand", handFont: font === "hand" }))
      .then((img) => {
        url = img.url;
        if (cancelled) URL.revokeObjectURL(img.url);
        else setState({ phase: "done", ...img });
      })
      .catch((error: unknown) => {
        if (!cancelled) setState({ phase: "error", message: error instanceof Error ? error.message.split("\n")[0] : "unknown error" });
      });
    return () => {
      cancelled = true;
      if (url) URL.revokeObjectURL(url);
    };
  }, [code, status, dark, look, font]);

  if (status === "streaming") return <Pending what="a diagram" />;
  if (state.phase === "error") {
    return (
      <>
        <Original />
        <p className="sk-error">Couldn't draw this Mermaid diagram: {state.message}</p>
      </>
    );
  }
  return (
    <figure ref={box} className="sk-card sk-mermaid" data-animate={animate ? "" : undefined}>
      {state.phase === "done" ? (
        <img
          className="sk-mermaid-img"
          src={state.url}
          width={state.width}
          height={state.height}
          style={{ width: state.width, maxWidth: "100%", height: "auto" }}
          alt={`${state.type} diagram`}
          draggable={false}
        />
      ) : (
        <Pending what="a diagram" />
      )}
    </figure>
  );
}

/** Footer icon: a pen drawing a wavy line. Sized and colored by the host. */
function PenIcon({ className, style }: { className?: string; style?: CSSProperties }) {
  return (
    <svg viewBox="0 0 24 24" className={className} style={style} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M14.5 4.5l5 5L9 20H4v-5L14.5 4.5z" />
      <path d="M12.5 6.5l5 5" />
      <path d="M3 22.5c2-1.2 3.5 1.2 5.5 0s3.5 1.2 5.5 0" opacity=".55" />
    </svg>
  );
}

export default definePluginApp((app) => {
  app.contentScripts.register({
    id: "styles",
    mount() {
      const style = document.createElement("style");
      style.id = STYLE_ID;
      style.textContent = STYLES;
      document.head.appendChild(style);
      return () => style.remove();
    },
  });

  app.contentScripts.register({
    id: "settings",
    mount({ signal }) {
      const style = document.createElement("style");
      style.id = "bb-sketch-settings";
      const root = document.documentElement;
      const render = () => {
        const s = getSettings();
        style.textContent = settingsCss(s) + "\n" + highlightCss(s);
        if (s.tables) root.removeAttribute("data-sk-tables");
        else root.setAttribute("data-sk-tables", "off");
      };
      render();
      document.head.appendChild(style);
      const unsubscribe = subscribe(render);
      watchOtherWindows(signal);
      return () => {
        unsubscribe();
        style.remove();
        root.removeAttribute("data-sk-tables");
      };
    },
  });

  app.experimental_icons.register({ name: "sketch/pen", component: PenIcon });

  app.experimental_sidebarFooter.register({
    kind: "disclosure",
    id: "sketch-style",
    label: "Sketch style",
    icon: "sketch/pen",
    component: SketchPanel,
  });

  app.slots.experimental_codeFenceRenderer({
    id: "chart",
    languages: ["chart", "sketch"],
    component: ChartFence,
  });
  app.slots.experimental_codeFenceRenderer({ id: "todo", languages: ["todo", "checklist"], component: TodoFence });
  app.slots.experimental_codeFenceRenderer({ id: "timeline", languages: ["timeline"], component: TimelineFence });
  app.slots.experimental_codeFenceRenderer({ id: "flow", languages: ["flow", "diagram"], component: FlowFence });
  app.slots.experimental_codeFenceRenderer({ id: "compare", languages: ["compare"], component: CompareFence });
  app.slots.experimental_codeFenceRenderer({ id: "mermaid", languages: ["mermaid"], component: MermaidFence });
});
