// Sketch — hand-drawn but clean charts and tables in replies.
//
// ```chart fences in assistant messages render as sketched charts (see
// skills/sketch-charts/SKILL.md for the format). A content script adds the
// handwriting font and gives Markdown tables a pen-and-paper look.
import { useMemo } from "react";
import type { JSX } from "react";
import { definePluginApp } from "@get-bb/plugin-sdk/app";
import type { ExperimentalCodeFenceRendererProps } from "@get-bb/plugin-sdk/app";
import { parseChart } from "./lib/spec";
import { SketchChart } from "./lib/chart";
import { STYLES } from "./lib/styles";
import { parseCompare, parseFlow, parseTimeline, parseTodo, type Parsed } from "./lib/blocks-spec";
import { CompareBlock, FlowBlock, TimelineBlock, TodoBlock } from "./lib/blocks";

const STYLE_ID = "bb-sketch-styles";
const DRAWN_KEY = "bb-sketch.drawn";

/** Charts draw themselves on once; afterwards (scrolling back, reloads) they just appear. */
function firstDraw(key: string): boolean {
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
  return <SketchChart chart={parsed.chart} seedSource={code} animate={animate} />;
}

/** One fence renderer for a non-chart block: parse when closed, draw or fall back to the code. */
function blockFence<T>(name: string, what: string, parse: (code: string) => Parsed<T>, render: (value: T, ctx: { key: string; code: string; animate: boolean }) => JSX.Element) {
  return function BlockFence({ code, status, index, message, Original }: ExperimentalCodeFenceRendererProps) {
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
    return render(parsed.value, { key, code, animate });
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

  app.slots.experimental_codeFenceRenderer({
    id: "chart",
    languages: ["chart", "sketch"],
    component: ChartFence,
  });
  app.slots.experimental_codeFenceRenderer({ id: "todo", languages: ["todo", "checklist"], component: TodoFence });
  app.slots.experimental_codeFenceRenderer({ id: "timeline", languages: ["timeline"], component: TimelineFence });
  app.slots.experimental_codeFenceRenderer({ id: "flow", languages: ["flow", "diagram"], component: FlowFence });
  app.slots.experimental_codeFenceRenderer({ id: "compare", languages: ["compare"], component: CompareFence });
});
