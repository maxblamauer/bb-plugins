// Parse a ```chart fence body into a normalized chart. Accepts a few shapes so
// agents (and people) don't have to be exact:
//   { "type": "bar", "labels": [...], "series": [{ "name": "...", "data": [...] }] }
//   { "type": "bar", "labels": [...], "values": [...] }
//   { "type": "pie", "data": { "Apples": 3, "Pears": 5 } }
//   { "type": "line", "data": [{ "label": "Mon", "value": 3 }, ...] }
//   { "type": "scatter", "series": [{ "name": "A", "data": [[1, 2], [3, 4]] }] }
// Comments (// …) and trailing commas are tolerated.

export type ChartType = "bar" | "hbar" | "line" | "area" | "pie" | "donut" | "scatter";
export const CHART_TYPES: readonly ChartType[] = ["bar", "hbar", "line", "area", "pie", "donut", "scatter"];

export interface Series {
  name: string;
  values: number[]; // aligned with labels (category charts)
  points: [number, number][]; // scatter only
}

export interface Chart {
  type: ChartType;
  title: string | null;
  subtitle: string | null;
  labels: string[];
  series: Series[];
  stacked: boolean;
  prefix: string;
  unit: string;
  xLabel: string | null;
  yLabel: string | null;
  colors: string[] | null;
}

export type ParseResult = { ok: true; chart: Chart } | { ok: false; error: string };

const TYPE_ALIASES: Record<string, ChartType> = {
  bar: "bar",
  bars: "bar",
  column: "bar",
  columns: "bar",
  hbar: "hbar",
  horizontal: "hbar",
  "horizontal-bar": "hbar",
  barh: "hbar",
  line: "line",
  lines: "line",
  area: "area",
  pie: "pie",
  donut: "donut",
  doughnut: "donut",
  ring: "donut",
  scatter: "scatter",
  points: "scatter",
  dots: "scatter",
};

export function lenientJson(text: string): unknown {
  const cleaned = text
    .replace(/^\s*\/\/.*$/gm, "") // whole-line comments
    .replace(/,\s*([}\]])/g, "$1"); // trailing commas
  return JSON.parse(cleaned);
}

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const str = (v: unknown): string | null => (typeof v === "string" && v.trim() ? v.trim() : typeof v === "number" ? String(v) : null);

function toNumber(v: unknown): number {
  if (typeof v === "number" && Number.isFinite(v)) return v;
  if (typeof v === "string") {
    const n = Number(v.replace(/[$€£,%\s]/g, ""));
    if (Number.isFinite(n)) return n;
  }
  return NaN;
}

function pair(v: unknown): [number, number] | null {
  if (Array.isArray(v) && v.length >= 2) {
    const x = toNumber(v[0]);
    const y = toNumber(v[1]);
    return Number.isFinite(x) && Number.isFinite(y) ? [x, y] : null;
  }
  if (isObj(v)) {
    const x = toNumber(v.x);
    const y = toNumber(v.y);
    return Number.isFinite(x) && Number.isFinite(y) ? [x, y] : null;
  }
  return null;
}

/** [{label, value}] / [{name, value}] / {label: value} → labels + values */
function fromRecords(data: unknown): { labels: string[]; values: number[] } | null {
  if (isObj(data)) {
    const entries = Object.entries(data);
    return { labels: entries.map(([k]) => k), values: entries.map(([, v]) => toNumber(v)) };
  }
  if (Array.isArray(data) && data.length > 0 && data.every(isObj)) {
    const rows = data as Record<string, unknown>[];
    const labelKey = ["label", "name", "x", "category", "key"].find((k) => rows.every((r) => k in r));
    const valueKey = ["value", "y", "count", "amount", "total"].find((k) => rows.every((r) => k in r));
    if (!labelKey || !valueKey) return null;
    return { labels: rows.map((r) => str(r[labelKey]) ?? ""), values: rows.map((r) => toNumber(r[valueKey])) };
  }
  return null;
}

export function parseChart(code: string): ParseResult {
  let raw: unknown;
  try {
    raw = lenientJson(code);
  } catch (error) {
    return { ok: false, error: `Not valid JSON: ${(error as Error).message}` };
  }
  if (!isObj(raw)) return { ok: false, error: "Expected a JSON object like { \"type\": \"bar\", … }." };

  const typeName = (str(raw.type) ?? str(raw.kind) ?? "bar").toLowerCase();
  const type = TYPE_ALIASES[typeName];
  if (!type) return { ok: false, error: `Unknown chart type "${typeName}". Use one of: ${CHART_TYPES.join(", ")}.` };

  let labels: string[] = Array.isArray(raw.labels) ? raw.labels.map((l) => str(l) ?? "") : [];
  let series: Series[] = [];

  if (Array.isArray(raw.series)) {
    series = raw.series.filter(isObj).map((s, i) => {
      const data = Array.isArray(s.data) ? s.data : Array.isArray(s.values) ? s.values : [];
      const points = type === "scatter" ? data.map(pair).filter((p): p is [number, number] => p !== null) : [];
      return { name: str(s.name) ?? str(s.label) ?? `Series ${i + 1}`, values: data.map(toNumber), points };
    });
  } else if (Array.isArray(raw.values) || (Array.isArray(raw.data) && raw.data.every((v) => typeof v === "number" || typeof v === "string"))) {
    const values = (Array.isArray(raw.values) ? raw.values : (raw.data as unknown[])).map(toNumber);
    series = [{ name: str(raw.name) ?? str(raw.yLabel) ?? "Value", values, points: [] }];
  } else if (type === "scatter" && Array.isArray(raw.data)) {
    const points = raw.data.map(pair).filter((p): p is [number, number] => p !== null);
    series = [{ name: str(raw.name) ?? "Points", values: [], points }];
  } else {
    const records = fromRecords(raw.data);
    if (records) {
      labels = records.labels;
      series = [{ name: str(raw.name) ?? str(raw.yLabel) ?? "Value", values: records.values, points: [] }];
    }
  }

  if (series.length === 0) return { ok: false, error: "No data found. Add \"labels\" and \"series\" (or a \"data\" object)." };

  if (type === "scatter") {
    if (series.every((s) => s.points.length === 0)) return { ok: false, error: "Scatter charts need [x, y] pairs in each series' data." };
  } else {
    const longest = Math.max(...series.map((s) => s.values.length));
    if (labels.length === 0) labels = Array.from({ length: longest }, (_, i) => String(i + 1));
    for (const s of series) {
      s.values = labels.map((_, i) => (Number.isFinite(s.values[i]) ? s.values[i]! : 0));
    }
    if ((type === "pie" || type === "donut") && series[0]!.values.some((v) => v < 0)) {
      return { ok: false, error: "Pie and donut charts can't show negative values." };
    }
  }

  return {
    ok: true,
    chart: {
      type,
      title: str(raw.title),
      subtitle: str(raw.subtitle) ?? str(raw.caption),
      labels,
      series,
      stacked: raw.stacked === true,
      prefix: str(raw.prefix) ?? "",
      unit: str(raw.unit) ?? str(raw.suffix) ?? "",
      xLabel: str(raw.xLabel) ?? str(raw.xAxis),
      yLabel: str(raw.yLabel) ?? str(raw.yAxis),
      colors: Array.isArray(raw.colors) ? raw.colors.map((c) => str(c)).filter((c): c is string => c !== null) : null,
    },
  };
}
