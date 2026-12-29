// Parsers for the non-chart sketch blocks: ```todo, ```timeline, ```flow and
// ```compare. Each takes JSON or a plain-text shorthand, leniently.
import { lenientJson } from "./spec";

export type Parsed<T> = { ok: true; value: T } | { ok: false; error: string };

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const str = (v: unknown): string | null =>
  typeof v === "string" && v.trim() ? v.trim() : typeof v === "number" ? String(v) : null;
const first = (o: Record<string, unknown>, ...keys: string[]): unknown => {
  for (const k of keys) if (o[k] !== undefined) return o[k];
  return undefined;
};
const looksJson = (code: string) => /^\s*[[{]/.test(code);
const lines = (code: string) =>
  code
    .split("\n")
    .map((l) => l.trim())
    .filter((l) => l && !l.startsWith("//"));
/** "# Title" or "title: Title" as the first line. */
function takeTitle(ls: string[]): string | null {
  const m = ls[0]?.match(/^(?:#+\s*|title\s*:\s*)(.+)$/i);
  if (!m) return null;
  ls.shift();
  return m[1]!.trim();
}
function json(code: string): unknown {
  try {
    return lenientJson(code);
  } catch (e) {
    throw new Error(`not valid JSON (${e instanceof Error ? e.message : String(e)})`);
  }
}
function guard<T>(fn: () => T): Parsed<T> {
  try {
    return { ok: true, value: fn() };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : String(e) };
  }
}

// ------------------------------------------------------------ todo

export interface Todo {
  title: string | null;
  items: { text: string; done: boolean }[];
}

export function parseTodo(code: string): Parsed<Todo> {
  return guard(() => {
    if (looksJson(code)) {
      const raw = json(code);
      const o = isObj(raw) ? raw : { items: raw };
      const list = first(o, "items", "tasks", "todo", "steps");
      if (!Array.isArray(list)) throw new Error('expected an "items" list');
      const items = list
        .map((it) => {
          if (typeof it === "string") return { text: it.trim(), done: false };
          if (!isObj(it)) return null;
          const text = str(first(it, "text", "label", "title", "task", "name"));
          if (!text) return null;
          const d = first(it, "done", "checked", "complete", "completed");
          return { text, done: d === true || d === "true" || d === "yes" };
        })
        .filter((x): x is Todo["items"][number] => !!x);
      if (!items.length) throw new Error("no items");
      return { title: str(o.title), items };
    }
    const ls = lines(code);
    const title = takeTitle(ls);
    const items = ls.map((l) => {
      const m = l.match(/^(?:[-*+]|\d+[.)])?\s*(?:\[( |x|X|✓|✔)\])?\s*(.+)$/);
      return { text: (m?.[2] ?? l).trim(), done: !!m?.[1] && m[1] !== " " };
    });
    if (!items.length) throw new Error("no items");
    return { title, items };
  });
}

// ------------------------------------------------------------ timeline

export type EventState = "done" | "now" | "next" | "plain";
export interface Timeline {
  title: string | null;
  events: { date: string | null; title: string; text: string | null; state: EventState }[];
}

function stateOf(v: unknown): EventState | null {
  if (v === true) return "done";
  if (v === false) return "next";
  const s = typeof v === "string" ? v.toLowerCase().trim() : "";
  if (/^(done|complete|completed|shipped|past|finished|x)$/.test(s)) return "done";
  if (/^(now|current|active|in.?progress|doing|today)$/.test(s)) return "now";
  if (/^(next|todo|planned|future|upcoming|later|pending)$/.test(s)) return "next";
  return null;
}

export function parseTimeline(code: string): Parsed<Timeline> {
  return guard(() => {
    if (looksJson(code)) {
      const raw = json(code);
      const o = isObj(raw) ? raw : { events: raw };
      const list = first(o, "events", "items", "milestones", "steps");
      if (!Array.isArray(list)) throw new Error('expected an "events" list');
      const events = list
        .map((it) => {
          if (typeof it === "string") return { date: null, title: it.trim(), text: null, state: "plain" as EventState };
          if (!isObj(it)) return null;
          const title = str(first(it, "title", "label", "name", "event"));
          if (!title) return null;
          return {
            date: str(first(it, "date", "when", "time", "at")),
            title,
            text: str(first(it, "text", "detail", "details", "description", "note")),
            state: stateOf(first(it, "status", "state", "done")) ?? (it.now === true ? "now" : "plain"),
          };
        })
        .filter((x): x is Timeline["events"][number] => !!x);
      if (!events.length) throw new Error("no events");
      return { title: str(o.title), events };
    }
    const ls = lines(code);
    const title = takeTitle(ls);
    const events = ls.map((l) => {
      let rest = l.replace(/^[-*+]\s*/, "");
      let state: EventState = "plain";
      const box = rest.match(/^\[( |x|X|>|\*)\]\s*/);
      if (box) {
        state = box[1] === " " ? "next" : box[1] === ">" || box[1] === "*" ? "now" : "done";
        rest = rest.slice(box[0].length);
      }
      if (/\((now|current|today)\)\s*$/i.test(rest)) {
        state = "now";
        rest = rest.replace(/\s*\((now|current|today)\)\s*$/i, "");
      }
      // "date — title: detail" or "date | title | detail"
      let date: string | null = null;
      const pipe = rest.split(/\s*\|\s*/);
      let titleText = rest;
      let text: string | null = null;
      if (pipe.length >= 2) {
        [date, titleText] = [pipe[0]!, pipe[1]!];
        text = pipe.slice(2).join(" | ") || null;
      } else {
        const dash = rest.match(/^(.{1,24}?)\s+[—–-]{1,2}\s+(.+)$/);
        if (dash) [date, titleText] = [dash[1]!, dash[2]!];
        const colon = titleText.match(/^([^:]{1,80}):\s+(.+)$/);
        if (colon) [titleText, text] = [colon[1]!, colon[2]!];
      }
      return { date, title: titleText.trim(), text, state };
    });
    if (!events.length) throw new Error("no events");
    return { title, events };
  });
}

// ------------------------------------------------------------ flow

export type NodeShape = "box" | "round" | "diamond" | "circle";
export interface Flow {
  title: string | null;
  direction: "LR" | "TB" | null;
  nodes: { id: string; label: string; shape: NodeShape; color: number | null }[];
  edges: { from: string; to: string; label: string | null; dashed: boolean }[];
}

const SHAPES: Record<string, NodeShape> = {
  box: "box", rect: "box", rectangle: "box", square: "box",
  round: "round", rounded: "round", pill: "round", start: "round", end: "round", terminal: "round",
  diamond: "diamond", decision: "diamond", choice: "diamond", if: "diamond",
  circle: "circle", ellipse: "circle", oval: "circle", dot: "circle",
};

/** "Label?" reads as a decision; "(Label)" as round; "{Label}" as diamond; "((Label))" as circle. */
function textNode(raw: string): { label: string; shape: NodeShape | null } {
  const t = raw.trim();
  let m: RegExpMatchArray | null;
  if ((m = t.match(/^\(\((.+)\)\)$/))) return { label: m[1]!.trim(), shape: "circle" };
  if ((m = t.match(/^\((.+)\)$/))) return { label: m[1]!.trim(), shape: "round" };
  if ((m = t.match(/^\{(.+)\}$/))) return { label: m[1]!.trim(), shape: "diamond" };
  if ((m = t.match(/^\[(.+)\]$/))) return { label: m[1]!.trim(), shape: "box" };
  return { label: t, shape: t.endsWith("?") ? "diamond" : null };
}

export function parseFlow(code: string): Parsed<Flow> {
  return guard(() => {
    const nodes = new Map<string, Flow["nodes"][number]>();
    const edges: Flow["edges"] = [];
    const add = (id: string, label?: string | null, shape?: NodeShape | null, color?: number | null) => {
      const prev = nodes.get(id);
      if (prev) {
        if (label) prev.label = label;
        if (shape) prev.shape = shape;
        if (color != null) prev.color = color;
        return;
      }
      nodes.set(id, { id, label: label ?? id, shape: shape ?? "box", color: color ?? null });
    };
    let title: string | null = null;
    let direction: Flow["direction"] = null;

    if (looksJson(code)) {
      const raw = json(code);
      if (!isObj(raw)) throw new Error("expected an object with nodes and edges");
      title = str(raw.title);
      const dir = str(first(raw, "direction", "dir", "layout"))?.toUpperCase();
      direction = dir === "TB" || dir === "TD" || dir === "DOWN" || dir === "VERTICAL" ? "TB" : dir ? "LR" : null;
      const ns = first(raw, "nodes", "steps");
      if (Array.isArray(ns)) {
        for (const n of ns) {
          if (typeof n === "string") {
            const t = textNode(n);
            add(t.label, t.label, t.shape);
          } else if (isObj(n)) {
            const label = str(first(n, "label", "text", "name", "title"));
            const id = str(n.id) ?? label;
            if (!id) continue;
            const shape = SHAPES[(str(first(n, "shape", "type", "kind")) ?? "").toLowerCase()] ?? null;
            const color = typeof n.color === "number" ? n.color : null;
            add(id, label ?? id, shape, color);
          }
        }
      }
      const es = first(raw, "edges", "links", "arrows", "connections");
      if (Array.isArray(es)) {
        for (const e of es) {
          let from: string | null = null;
          let to: string | null = null;
          let label: string | null = null;
          let dashed = false;
          if (Array.isArray(e)) [from, to, label] = [str(e[0]), str(e[1]), str(e[2])];
          else if (typeof e === "string") {
            const m = e.match(/^(.+?)\s*-+>\s*(.+?)(?::\s*(.+))?$/);
            if (m) [from, to, label] = [m[1]!.trim(), m[2]!.trim(), m[3]?.trim() ?? null];
          } else if (isObj(e)) {
            from = str(first(e, "from", "source", "a"));
            to = str(first(e, "to", "target", "b"));
            label = str(first(e, "label", "text"));
            dashed = e.dashed === true || e.style === "dashed";
          }
          if (!from || !to) continue;
          add(from);
          add(to);
          edges.push({ from, to, label, dashed });
        }
      }
    } else {
      // Text: "A -> B -> C", "A -> B: label", "A ..> B" (dashed), "direction: TB".
      const ls = lines(code);
      title = takeTitle(ls);
      for (const l of ls) {
        const d = l.match(/^(?:direction|dir|layout)\s*:\s*(\w+)/i);
        if (d) {
          direction = /^(tb|td|down|vertical)$/i.test(d[1]!) ? "TB" : "LR";
          continue;
        }
        let label: string | null = null;
        let body = l;
        const lab = l.match(/^(.*\S)\s*(?:-+>|\.+>|=+>)\s*([^:]+?)\s*:\s*([^>]+)$/);
        if (lab && !lab[3]!.includes("->")) {
          body = l.slice(0, l.lastIndexOf(":"));
          label = lab[3]!.trim();
        }
        const parts = body.split(/\s*(-+>|\.+>|=+>)\s*/);
        const names: { label: string; shape: NodeShape | null }[] = [];
        const arrows: string[] = [];
        parts.forEach((p, i) => (i % 2 === 0 ? names.push(textNode(p)) : arrows.push(p)));
        names.forEach((n) => add(n.label, n.label, n.shape));
        for (let i = 0; i < names.length - 1; i++) {
          edges.push({
            from: names[i]!.label,
            to: names[i + 1]!.label,
            label: i === names.length - 2 ? label : null,
            dashed: arrows[i]!.startsWith("."),
          });
        }
      }
    }
    if (nodes.size === 0) throw new Error("no nodes");
    if (nodes.size > 40) throw new Error("too many nodes (40 max)");
    return { title, direction, nodes: [...nodes.values()], edges };
  });
}

// ------------------------------------------------------------ compare

export interface Compare {
  title: string | null;
  options: {
    name: string;
    subtitle: string | null;
    pros: string[];
    cons: string[];
    facts: [string, string][];
    verdict: string | null;
    best: boolean;
  }[];
}

const strList = (v: unknown): string[] =>
  Array.isArray(v) ? v.map(str).filter((x): x is string => !!x) : typeof v === "string" ? [v] : [];

export function parseCompare(code: string): Parsed<Compare> {
  return guard(() => {
    if (looksJson(code)) {
      const raw = json(code);
      const o = isObj(raw) ? raw : { options: raw };
      const list = first(o, "options", "items", "choices", "columns");
      if (!Array.isArray(list)) throw new Error('expected an "options" list');
      const best = str(first(o, "best", "pick", "winner", "recommended"));
      const options = list
        .filter(isObj)
        .map((it) => {
          const name = str(first(it, "name", "title", "label", "option")) ?? "Option";
          const f = first(it, "facts", "details", "stats");
          const facts: [string, string][] = isObj(f)
            ? Object.entries(f).map(([k, v]) => [k, str(v) ?? String(v)])
            : [];
          return {
            name,
            subtitle: str(first(it, "subtitle", "summary", "tagline")),
            pros: strList(first(it, "pros", "good", "plus", "strengths")),
            cons: strList(first(it, "cons", "bad", "minus", "weaknesses")),
            facts,
            verdict: str(first(it, "verdict", "bestFor", "best_for", "note")),
            best: it.best === true || it.recommended === true || (!!best && best === name),
          };
        });
      if (!options.length) throw new Error("no options");
      if (options.length > 4) throw new Error("compare up to 4 options");
      return { title: str(o.title), options };
    }
    // Text: "## Name" (append " *" or "(best)" to mark the pick), then "+ pro", "- con", "key: value", "> verdict".
    const ls = lines(code);
    let title: string | null = null;
    const options: Compare["options"] = [];
    for (const l of ls) {
      const h = l.match(/^(#{1,3})\s*(.+)$/);
      if (h && (h[1]!.length >= 2 || options.length > 0 || title !== null)) {
        let name = h[2]!.trim();
        const isBest = /\s*(\*|\(best\)|\(pick\)|★)\s*$/i.test(name);
        name = name.replace(/\s*(\*|\(best\)|\(pick\)|★)\s*$/i, "");
        options.push({ name, subtitle: null, pros: [], cons: [], facts: [], verdict: null, best: isBest });
        continue;
      }
      if (h) {
        title = h[2]!.trim();
        continue;
      }
      const cur = options[options.length - 1];
      if (!cur) continue;
      let m: RegExpMatchArray | null;
      if ((m = l.match(/^(?:\+|✓|✔|pro:)\s*(.+)$/i))) cur.pros.push(m[1]!.trim());
      else if ((m = l.match(/^(?:-|✗|✘|con:)\s*(.+)$/i))) cur.cons.push(m[1]!.trim());
      else if ((m = l.match(/^>\s*(.+)$/))) cur.verdict = m[1]!.trim();
      else if ((m = l.match(/^([^:]{1,30}):\s+(.+)$/))) cur.facts.push([m[1]!.trim(), m[2]!.trim()]);
      else if (!cur.subtitle) cur.subtitle = l;
    }
    if (!options.length) throw new Error('no options (start each with "## Name")');
    if (options.length > 4) throw new Error("compare up to 4 options");
    return { title, options };
  });
}
