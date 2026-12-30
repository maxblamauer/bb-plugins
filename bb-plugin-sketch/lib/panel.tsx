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

function Section({ title, hint, children }: { title: string; hint?: string; children: ReactNode }) {
  return (
    <section className="space-y-1.5">
      <h3 className="text-[11px] font-medium tracking-wide text-muted-foreground">{title}</h3>
      {children}
      {hint ? <p className="text-[11px] leading-snug text-muted-foreground">{hint}</p> : null}
    </section>
  );
}

function Segmented<T extends string>(props: { label: string; value: T; options: { id: T; label: string }[]; onChange: (v: T) => void }) {
  return (
    <div
      role="radiogroup"
      aria-label={props.label}
      className="grid gap-0.5 rounded-lg bg-muted p-0.5"
      style={{ gridTemplateColumns: `repeat(${props.options.length}, minmax(0, 1fr))` }}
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
      <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-3 py-3">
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

        <Section title="Lines">
          <Segmented
            label="Roughness"
            value={s.roughness}
            options={[
              { id: "neat", label: "Neat" },
              { id: "sketchy", label: "Sketchy" },
              { id: "messy", label: "Messy" },
            ]}
            onChange={set("roughness")}
          />
        </Section>

        <Section title="Font">
          <Segmented
            label="Font"
            value={s.font}
            options={[
              { id: "hand", label: "Handwriting" },
              { id: "reply", label: "Plain" },
            ]}
            onChange={set("font")}
          />
        </Section>

        <Section title="Paper">
          <Segmented
            label="Paper"
            value={s.paper}
            options={[
              { id: "dots", label: "Dots" },
              { id: "lines", label: "Lines" },
              { id: "grid", label: "Grid" },
              { id: "plain", label: "Plain" },
              { id: "none", label: "None" },
            ]}
            onChange={set("paper")}
          />
          {s.paper === "none" ? <p className="text-[11px] leading-snug text-muted-foreground">Drawings sit straight on the page, without a card.</p> : null}
        </Section>

        <Section title="Colors" hint="The main color leads every chart and highlights table headers.">
          <MainColorPicker value={s.color} onChange={set("color")} />
          <div className="space-y-1 pt-1">
            <span className="block text-xs text-foreground">Other chart colors</span>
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
          </div>
        </Section>

        <Section title="Draw-on animation">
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
        </Section>

        <Section title="Tables in replies">
          <Segmented<"on" | "off">
            label="Pen-and-paper tables"
            value={s.tables ? "on" : "off"}
            options={[
              { id: "on", label: "Pen and paper" },
              { id: "off", label: "bb default" },
            ]}
            onChange={(v) => set("tables")(v === "on")}
          />
          {s.tables ? (
            <div className="space-y-2.5 pt-1">
              <div className="space-y-1">
                <span className="block text-xs text-foreground">Header highlighter</span>
                <Segmented
                  label="Header highlighter"
                  value={s.highlightShape}
                  options={[
                    { id: "none", label: "None" },
                    { id: "underline", label: "Underline" },
                    { id: "swipe", label: "Swipe" },
                    { id: "full", label: "Whole cell" },
                  ]}
                  onChange={set("highlightShape")}
                />
              </div>
              {s.highlightShape !== "none" ? (
                <div className="space-y-1">
                  <span className="block text-xs text-foreground">Strength</span>
                  <Segmented
                    label="Highlighter strength"
                    value={s.highlightStrength}
                    options={[
                      { id: "light", label: "Light" },
                      { id: "medium", label: "Medium" },
                      { id: "strong", label: "Strong" },
                    ]}
                    onChange={set("highlightStrength")}
                  />
                </div>
              ) : null}
              <div className="space-y-1">
                <span className="block text-xs text-foreground">Tint the row under the pointer</span>
                <Segmented<"on" | "off">
                  label="Row hover tint"
                  value={s.rowHover ? "on" : "off"}
                  options={[
                    { id: "on", label: "On" },
                    { id: "off", label: "Off" },
                  ]}
                  onChange={(v) => set("rowHover")(v === "on")}
                />
              </div>
            </div>
          ) : null}
        </Section>

        <Section title="Mermaid diagrams">
          <Segmented
            label="Mermaid look"
            value={s.mermaid}
            options={[
              { id: "hand", label: "Hand-drawn" },
              { id: "clean", label: "Clean" },
            ]}
            onChange={set("mermaid")}
          />
        </Section>

        <p className="text-[11px] leading-snug text-muted-foreground">
          Changes apply to every Sketch card right away, in all bb windows.
        </p>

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
