// The "Sketch style" panel in the sidebar footer: every look setting, with a
// live preview card.
import { useEffect, useMemo, useState } from "react";
import type { ReactNode } from "react";
import { SketchChart } from "./chart";
import { parseChart } from "./spec";
import { MAIN_COLORS, drawKey, mainColor, resetSettings, updateSettings, useSketchSettings, type MainColor, type SketchSettings } from "./settings";

const PREVIEW = `{"type":"bar","title":"Preview","labels":["Mon","Tue","Wed","Thu"],"series":[{"name":"Done","values":[3,5,4,7]},{"name":"Planned","values":[4,4,6,6]}]}`;

function cx(...parts: (string | false | null | undefined)[]) {
  return parts.filter(Boolean).join(" ");
}

/** A titled group of related settings, drawn as a soft card. */
function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="space-y-3 rounded-lg border border-sidebar-border bg-background/40 p-2.5">
      <h3 className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">{title}</h3>
      {children}
    </section>
  );
}

/** One setting: its name (and current value) on top, the control, then a short hint. */
function Row({ label, value, hint, children }: { label: string; value?: string; hint?: ReactNode; children: ReactNode }) {
  return (
    <div className="space-y-1">
      <div className="flex items-baseline justify-between gap-2">
        <span className="text-xs font-medium text-foreground">{label}</span>
        {value ? <span className="truncate text-[11px] text-muted-foreground">{value}</span> : null}
      </div>
      {children}
      {hint ? <p className="text-[11px] leading-snug text-muted-foreground">{hint}</p> : null}
    </div>
  );
}

function Segmented<T extends string>(props: {
  label: string;
  value: T;
  options: { id: T; label: string }[];
  onChange: (v: T) => void;
  /** Buttons per line; more options wrap onto a second line. */
  columns?: number;
}) {
  return (
    <div
      role="radiogroup"
      aria-label={props.label}
      className="grid gap-0.5 rounded-lg bg-muted p-0.5"
      style={{ gridTemplateColumns: `repeat(${props.columns ?? props.options.length}, minmax(0, 1fr))` }}
    >
      {props.options.map((o) => (
        <button
          key={o.id}
          type="button"
          role="radio"
          aria-checked={props.value === o.id}
          onClick={() => props.onChange(o.id)}
          className={cx(
            "h-6 truncate rounded-md px-1 text-xs transition-colors",
            props.value === o.id ? "bg-background text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground",
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

const onOff = [
  { id: "on" as const, label: "On" },
  { id: "off" as const, label: "Off" },
];

export function SketchPanel({ dismiss }: { dismiss(): void }) {
  const s = useSketchSettings();
  const set =
    <K extends keyof SketchSettings>(key: K) =>
    (value: SketchSettings[K]) =>
      updateSettings({ [key]: value } as Partial<SketchSettings>);
  const preview = useMemo(() => parseChart(PREVIEW), []);

  return (
    <div className="flex max-h-[60svh] min-h-0 flex-col">
      <div className="flex shrink-0 items-center justify-between border-b border-sidebar-border px-3 py-2">
        <h2 className="text-sm font-medium text-foreground">Sketch style</h2>
        <button
          type="button"
          onClick={dismiss}
          className="rounded px-1.5 py-0.5 text-xs text-muted-foreground hover:bg-state-hover hover:text-foreground"
        >
          Done
        </button>
      </div>
      <div className="min-h-0 flex-1 space-y-3 overflow-y-auto px-3 py-3">
        <div className="sk-panel-preview" aria-label="Preview">
          {preview.ok ? <SketchChart key={drawKey(s) + s.paper} chart={preview.chart} seedSource={PREVIEW} animate={s.animation !== "never"} /> : null}
          <div className="sk-data sk-panel-table">
            <table>
              <thead>
                <tr><th>Day</th><th>Done</th><th>Planned</th></tr>
              </thead>
              <tbody>
                <tr><td>Mon</td><td>3</td><td>4</td></tr>
                <tr><td>Tue</td><td>5</td><td>4</td></tr>
              </tbody>
            </table>
          </div>
        </div>

        <Group title="Drawing">
          <Row label="Lines" hint="How wobbly the pen strokes are.">
            <Segmented
              label="Lines"
              value={s.roughness}
              options={[
                { id: "neat", label: "Neat" },
                { id: "sketchy", label: "Sketchy" },
                { id: "messy", label: "Messy" },
              ]}
              onChange={set("roughness")}
            />
          </Row>
          <Row label="Font" hint="Titles, labels and table headers.">
            <Segmented
              label="Font"
              value={s.font}
              options={[
                { id: "hand", label: "Handwriting" },
                { id: "reply", label: "Plain" },
              ]}
              onChange={set("font")}
            />
          </Row>
          <Row label="Paper" hint={s.paper === "none" ? "Drawings sit straight on the page, without a card." : "The card behind each drawing."}>
            <Segmented
              label="Paper"
              columns={3}
              value={s.paper}
              options={[
                { id: "dots", label: "Dots" },
                { id: "lines", label: "Lines" },
                { id: "grid", label: "Grid" },
                { id: "plain", label: "Plain" },
                { id: "none", label: "No card" },
              ]}
              onChange={set("paper")}
            />
          </Row>
          <Row label="Draw-on animation" hint="Ink drawing itself in when a card appears.">
            <Segmented
              label="Draw-on animation"
              value={s.animation}
              options={[
                { id: "first", label: "First time" },
                { id: "always", label: "Always" },
                { id: "never", label: "Never" },
              ]}
              onChange={set("animation")}
            />
          </Row>
        </Group>

        <Group title="Colors">
          <Row
            label="Main color"
            value={MAIN_COLORS.find((c) => c.id === s.color)?.label}
            hint="Leads every chart, marks “now” and “our pick”, and highlights table headers."
          >
            <MainColorPicker value={s.color} onChange={set("color")} />
          </Row>
          <Row label="Other chart colors" hint={s.ink === "shades" ? "Lighter and darker versions of the main color." : s.ink === "bright" ? "A punchier set of colors." : "A soft mix of colors."}>
            <Segmented
              label="Other chart colors"
              value={s.ink}
              options={[
                { id: "mixed", label: "Mixed" },
                { id: "shades", label: "Shades" },
                { id: "bright", label: "Bright" },
              ]}
              onChange={set("ink")}
            />
          </Row>
        </Group>

        <Group title="Tables">
          <Row label="Style">
            <Segmented<"on" | "off">
              label="Table style"
              value={s.tables ? "on" : "off"}
              options={[
                { id: "on", label: "Pen and paper" },
                { id: "off", label: "bb default" },
              ]}
              onChange={(v) => set("tables")(v === "on")}
            />
          </Row>
          <Row
            label="Width"
            hint={
              s.tableWidth === "column"
                ? "As wide as the text around them; long cells wrap."
                : s.tableWidth === "full"
                  ? "Every table spans the whole wide area."
                  : "Grows past the text when the content needs room."
            }
          >
            <Segmented
              label="Table width"
              value={s.tableWidth}
              options={[
                { id: "column", label: "Text column" },
                { id: "wide", label: "Wide" },
                { id: "full", label: "Full" },
              ]}
              onChange={set("tableWidth")}
            />
          </Row>
          {s.tables ? (
            <>
              <Row label="Header highlight" hint="Drawn in the main color.">
                <Segmented
                  label="Header highlight"
                  columns={2}
                  value={s.highlightShape}
                  options={[
                    { id: "none", label: "None" },
                    { id: "underline", label: "Underline" },
                    { id: "swipe", label: "Swipe" },
                    { id: "full", label: "Whole cell" },
                  ]}
                  onChange={set("highlightShape")}
                />
              </Row>
              {s.highlightShape !== "none" ? (
                <Row label="Highlight strength">
                  <Segmented
                    label="Highlight strength"
                    value={s.highlightStrength}
                    options={[
                      { id: "light", label: "Light" },
                      { id: "medium", label: "Medium" },
                      { id: "strong", label: "Strong" },
                    ]}
                    onChange={set("highlightStrength")}
                  />
                </Row>
              ) : null}
              <Row label="Row hover tint" hint="Tints the row under the pointer.">
                <Segmented<"on" | "off"> label="Row hover tint" value={s.rowHover ? "on" : "off"} options={onOff} onChange={(v) => set("rowHover")(v === "on")} />
              </Row>
            </>
          ) : (
            <p className="text-[11px] leading-snug text-muted-foreground">Switch to Pen and paper for header highlights and row tints.</p>
          )}
        </Group>

        <Group title="Diagrams">
          <Row label="Mermaid look" hint="Sequence, Gantt, class and other Mermaid diagrams.">
            <Segmented
              label="Mermaid look"
              value={s.mermaid}
              options={[
                { id: "hand", label: "Hand-drawn" },
                { id: "clean", label: "Clean" },
              ]}
              onChange={set("mermaid")}
            />
          </Row>
        </Group>

        <p className="text-[11px] leading-snug text-muted-foreground">Changes apply to every Sketch card right away, in all bb windows.</p>

        <ResetAll />
      </div>
    </div>
  );
}

/**
 * Same as the Customizer's: kept at the very bottom, in red, and asks once
 * before putting every Sketch setting back. The question times out.
 */
function ResetAll() {
  const [asking, setAsking] = useState(false);
  useEffect(() => {
    if (!asking) return;
    const timer = window.setTimeout(() => setAsking(false), 6000);
    return () => window.clearTimeout(timer);
  }, [asking]);
  const red = "var(--destructive-text, var(--destructive, #d33))";
  return (
    <div className="border-t border-sidebar-border pt-3">
      {asking ? (
        <div className="space-y-2" role="alertdialog" aria-label="Reset all Sketch settings?">
          <p className="text-xs text-foreground">Reset every Sketch setting to its default? This can't be undone.</p>
          <div className="flex gap-1.5">
            <button
              type="button"
              autoFocus
              onClick={() => {
                resetSettings();
                setAsking(false);
              }}
              className="h-7 flex-1 rounded-md text-xs font-medium text-white hover:opacity-90"
              style={{ backgroundColor: "var(--destructive, #d33)" }}
            >
              Reset everything
            </button>
            <button
              type="button"
              onClick={() => setAsking(false)}
              className="h-7 flex-1 rounded-md border border-input text-xs text-foreground hover:bg-state-hover"
            >
              Cancel
            </button>
          </div>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => setAsking(true)}
          className="h-7 w-full rounded-md border text-xs font-medium hover:bg-state-hover"
          style={{ color: red, borderColor: `color-mix(in srgb, ${red} 45%, transparent)` }}
        >
          Reset all settings…
        </button>
      )}
    </div>
  );
}

/** Round swatches for the main color; "Theme" follows the theme's accent. */
function MainColorPicker({ value, onChange }: { value: MainColor; onChange: (v: MainColor) => void }) {
  const dark = typeof document !== "undefined" && document.documentElement.classList.contains("dark");
  return (
    <div role="radiogroup" aria-label="Main color" className="flex flex-wrap items-center gap-1.5">
      {MAIN_COLORS.map(({ id, label }) => (
        <button
          key={id}
          type="button"
          role="radio"
          aria-checked={value === id}
          aria-label={label}
          title={label}
          onClick={() => onChange(id)}
          className={cx(
            "size-6 rounded-full transition-transform",
            value === id ? "ring-2 ring-primary ring-offset-1 ring-offset-background" : "hover:scale-110",
            id === "theme" && "grid place-items-center border border-input",
          )}
          style={{ backgroundColor: id === "theme" ? undefined : mainColor(id, dark) }}
        >
          {id === "theme" ? <span className="size-3.5 rounded-full" style={{ backgroundColor: mainColor("theme", dark) }} /> : null}
        </button>
      ))}
    </div>
  );
}
