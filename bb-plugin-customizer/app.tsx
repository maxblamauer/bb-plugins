// Customizer — live appearance controls in the sidebar footer.
//
// A content script owns one <style> element with the override CSS and keeps
// it in sync with the store; the sidebar disclosure edits the store. Settings
// are per window (localStorage), like bb's own light/dark mode.
import { useEffect, useState, useSyncExternalStore } from "react";
import type { ReactNode } from "react";
import { definePluginApp, useRealtime } from "@get-bb/plugin-sdk/app";
import type { ThreadDoneSignal } from "./server";
import { CHIMES, claimChime, playChime } from "@/lib/chimes";
import { cn } from "@/lib/utils";
import { UsageUnderComposer } from "@/lib/usage";
import { ThreadTimer } from "@/lib/timer";
import { DeskPetOverlay, PetPortrait } from "@/lib/pet";
import { JumpList, stepPrompt } from "@/lib/jump-list";
import { CodeColorsPicker } from "@/lib/code-colors";
import { ROW_CSS, RowStatus, useRowData } from "@/lib/row-status";
import { NOTE_CSS, StickyNoteRail } from "@/lib/sticky-note";
import {
  BASELINES,
  READING_PRESETS,
  REPLY_FONTS,
  buildCss,
  getColorMode,
  getSettings,
  resetSettings,
  setColorMode,
  subscribe,
  updateSettings,
  watchOtherWindows,
  type ChimeWhen,
  type ColorMode,
  type CustomizerSettings,
  type Density,
  type DeskPet,
  type DividerRunner,
  type PageStyle,
  type ReadingPreset,
} from "@/lib/store";

const STYLE_ID = "bb-customizer-overrides";

function useSettingsSnapshot(): CustomizerSettings {
  return useSyncExternalStore(subscribe, getSettings, getSettings);
}

const px = (v: number) => `${v}px`;

// ------------------------------------------------------------ controls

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
function Row({ label, value, hint, children }: { label: string; value?: ReactNode; hint?: ReactNode; children: ReactNode }) {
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

function ResetButton({ onClick, label }: { onClick: () => void; label: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={`Reset ${label}`}
      title="Back to theme default"
      className="rounded px-1 text-[11px] text-muted-foreground hover:bg-state-hover hover:text-foreground"
    >
      Reset
    </button>
  );
}

function Segmented<T extends string>(props: {
  label: string;
  value: T;
  options: { id: T; label: string }[];
  onChange: (value: T) => void;
}) {
  return (
    <div
      role="radiogroup"
      aria-label={props.label}
      className="grid gap-0.5 rounded-lg bg-muted p-0.5"
      style={{ gridTemplateColumns: `repeat(${props.options.length}, minmax(0, 1fr))` }}
    >
      {props.options.map((option) => (
        <button
          key={option.id}
          type="button"
          role="radio"
          aria-checked={props.value === option.id}
          onClick={() => props.onChange(option.id)}
          className={cn(
            "h-6 rounded-md text-xs transition-colors",
            props.value === option.id
              ? "bg-background text-foreground shadow-sm"
              : "text-muted-foreground hover:text-foreground",
          )}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}

function SliderRow(props: {
  label: string;
  value: number | null;
  baseline: number;
  min: number;
  max: number;
  step: number;
  format: (value: number) => string;
  onChange: (value: number | null) => void;
  hint?: ReactNode;
}) {
  const shown = props.value ?? props.baseline;
  const id = `bb-customizer-${props.label.replace(/\W+/g, "-").toLowerCase()}`;
  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between gap-2 text-xs">
        <label htmlFor={id} className="font-medium text-foreground">
          {props.label}
        </label>
        <span className="flex items-center gap-1 tabular-nums text-muted-foreground">
          {props.value === null ? "Theme" : props.format(shown)}
          {props.value !== null ? <ResetButton label={props.label} onClick={() => props.onChange(null)} /> : null}
        </span>
      </div>
      <input
        id={id}
        type="range"
        min={props.min}
        max={props.max}
        step={props.step}
        value={shown}
        onChange={(event) => props.onChange(Number(event.currentTarget.value))}
        className={cn("h-4 w-full cursor-pointer accent-primary", props.value === null && "opacity-60")}
      />
      {props.hint ? <p className="text-[11px] leading-snug text-muted-foreground">{props.hint}</p> : null}
    </div>
  );
}

/** A native <select> with the OS arrow replaced by a small chevron. */
function Select(props: { id?: string; label?: string; value: string; onChange: (value: string) => void; children: ReactNode }) {
  return (
    <div className="relative min-w-0 flex-1">
      <select
        id={props.id}
        aria-label={props.label}
        value={props.value}
        onChange={(event) => props.onChange(event.currentTarget.value)}
        className="h-7 w-full min-w-0 cursor-pointer appearance-none rounded-md border border-input bg-background pl-2 pr-7 text-xs text-foreground outline-none hover:border-ring/60 focus-visible:ring-1 focus-visible:ring-ring"
      >
        {props.children}
      </select>
      <svg
        aria-hidden="true"
        viewBox="0 0 16 16"
        className="pointer-events-none absolute right-2 top-1/2 size-3 -translate-y-1/2 text-muted-foreground"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="M4.5 6.25 8 9.75l3.5-3.5" />
      </svg>
    </div>
  );
}

function ModeSwitch() {
  const [mode, setMode] = useState<ColorMode>(() => getColorMode());
  useEffect(() => {
    const sync = () => setMode(getColorMode());
    window.addEventListener("storage", sync);
    window.addEventListener("focus", sync);
    return () => {
      window.removeEventListener("storage", sync);
      window.removeEventListener("focus", sync);
    };
  }, []);
  return (
    <Segmented<ColorMode>
      label="Color mode"
      value={mode}
      options={[
        { id: "light", label: "Light" },
        { id: "dark", label: "Dark" },
        { id: "system", label: "System" },
      ]}
      onChange={(next) => {
        setColorMode(next);
        setMode(next);
      }}
    />
  );
}

function ReadingPicker(props: {
  mode: "light" | "dark";
  presets: ReadingPreset[];
  value: string | null;
  onChange: (value: string | null) => void;
}) {
  const selected = props.presets.find((p) => p.id === props.value) ?? null;
  const swatch = (key: string, label: string, active: boolean, onClick: () => void, page?: string, surround?: string) => (
    <button
      key={key}
      type="button"
      role="radio"
      aria-checked={active}
      aria-label={label}
      title={label}
      onClick={onClick}
      className={cn(
        "flex h-9 items-center justify-center rounded-md border p-1 transition-shadow",
        active ? "border-primary ring-1 ring-primary" : "border-border hover:border-input",
      )}
      style={surround ? { backgroundColor: surround } : undefined}
    >
      {page ? (
        <span className="h-full w-1/2 rounded-sm" style={{ backgroundColor: page }} />
      ) : (
        <span className="text-[10px] text-muted-foreground">Off</span>
      )}
    </button>
  );
  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between text-xs">
        <span className="font-medium text-foreground">{props.mode === "light" ? "Light mode background" : "Dark mode background"}</span>
        <span className="text-muted-foreground">{selected ? selected.label : "Theme"}</span>
      </div>
      <div role="radiogroup" aria-label={`Reading background, ${props.mode} mode`} className="grid grid-cols-7 gap-1">
        {swatch("theme", "Theme default", selected === null, () => props.onChange(null))}
        {props.presets.map((p) =>
          swatch(p.id, p.label, selected?.id === p.id, () => props.onChange(p.id), p.page, p.surround),
        )}
      </div>
      <p className="text-[11px] leading-snug text-muted-foreground">
        {selected ? selected.hint : "The theme's own background."}
      </p>
    </div>
  );
}

// ------------------------------------------------------ divider preview

/** Restart the runner animation on every divider on screen (preview and real). */
function replayDivider() {
  const dividers = Array.from(document.querySelectorAll<HTMLElement>('[data-testid="thread-unread-divider"], [data-bbc-divider-preview]'));
  for (const el of dividers) el.classList.add("bbc-restart");
  void document.body.offsetWidth; // flush styles so the animations really stop
  for (const el of dividers) el.classList.remove("bbc-restart");
}

/**
 * A copy of bb's "New" divider (same markup and classes) so the animation can
 * be tried without waiting for unread messages. "Replay" also restarts the
 * real divider if one is on screen.
 */
function DividerPreview({ runner }: { runner: DividerRunner }) {
  // Remount on change so a newly picked animal plays straight away.
  return (
    <div className="flex items-end gap-1.5 rounded-md border border-border bg-background px-1 pb-1">
      <div
        key={runner}
        data-bbc-divider-preview=""
        aria-hidden="true"
        className="flex min-w-0 flex-1 items-center gap-2 px-2 py-1 text-[10px] font-medium uppercase tracking-wider text-timeline-accent"
      >
        <span className="shrink-0">New</span>
        <span className="h-px min-w-0 flex-1 bg-timeline-accent" aria-hidden="true" />
      </div>
      <button
        type="button"
        onClick={replayDivider}
        disabled={runner === "off"}
        className="mb-0.5 h-6 shrink-0 rounded-md border border-input px-2 text-xs text-foreground hover:bg-state-hover disabled:opacity-40"
      >
        Replay
      </button>
    </div>
  );
}

// ---------------------------------------------------------------- panel

function CustomizerPanel({ dismiss }: { dismiss(): void }) {
  const s = useSettingsSnapshot();
  const dark = useIsDark();
  const set =
    <K extends keyof CustomizerSettings>(key: K) =>
    (value: CustomizerSettings[K]) =>
      updateSettings({ [key]: value } as Partial<CustomizerSettings>);

  return (
    <div className="flex max-h-[50svh] min-h-0 flex-col">
      <div className="flex shrink-0 items-center justify-between border-b border-sidebar-border px-3 py-2">
        <h2 className="text-sm font-medium text-foreground">Customize</h2>
        <button
          type="button"
          onClick={dismiss}
          className="rounded px-1.5 py-0.5 text-xs text-muted-foreground hover:bg-state-hover hover:text-foreground"
        >
          Done
        </button>
      </div>
      <div className="min-h-0 flex-1 space-y-3 overflow-y-auto px-3 py-3">
        <Group title="Appearance">
          <Row label="Color mode">
            <ModeSwitch />
          </Row>
          <ReadingPicker mode="light" presets={READING_PRESETS.light} value={s.readingLight} onChange={set("readingLight")} />
          <ReadingPicker mode="dark" presets={READING_PRESETS.dark} value={s.readingDark} onChange={set("readingDark")} />
          <Row
            label="Page edges"
            hint={s.pageStyle === "card" ? "The conversation sits on a raised card." : s.pageStyle === "flat" ? "A plain page with straight edges, no fade or shadow." : "The page fades softly into the background at its edges."}
          >
            <Segmented<PageStyle>
              label="Page edges"
              value={s.pageStyle}
              options={[
                { id: "soft", label: "Soft" },
                { id: "card", label: "Card" },
                { id: "flat", label: "Flat" },
              ]}
              onChange={set("pageStyle")}
            />
          </Row>
          <SliderRow
            label="Page opacity"
            value={s.pageOpacity}
            baseline={BASELINES.pageOpacity}
            min={0}
            max={100}
            step={5}
            format={(v) => (v === 0 ? "Hidden" : v === 100 ? "Solid" : `${v}%`)}
            onChange={set("pageOpacity")}
            hint="Lower lets the background show through the page."
          />
        </Group>

        <Group title="Text">
          <Row label="Reply font">
            <Select
              id="bb-customizer-reply-font"
              label="Reply font"
              value={s.replyFont ?? ""}
              onChange={(value) => set("replyFont")(value === "" ? null : value)}
            >
              <option value="">Theme default</option>
              {REPLY_FONTS.map((font) => (
                <option key={font.id} value={font.id}>
                  {font.label}
                </option>
              ))}
            </Select>
          </Row>
          <SliderRow label="Reply size" value={s.replySize} baseline={BASELINES.replySize} min={12} max={22} step={0.5} format={px} onChange={set("replySize")} />
          <SliderRow
            label="Overall scale"
            value={s.uiScale}
            baseline={BASELINES.uiScale}
            min={70}
            max={130}
            step={5}
            format={(v) => `${v}%`}
            onChange={set("uiScale")}
            hint="Scales all of bb, sidebar included."
          />
          <Row
            label="Density"
            hint={
              s.density === "relaxed"
                ? "Taller lines and more room between paragraphs and messages."
                : s.density === "compact"
                  ? "Tighter lines and spacing; same text size."
                  : s.density === "dense"
                    ? "Fits the most on screen; same text size."
                    : "The theme's own spacing."
            }
          >
            <Segmented<Density>
              label="Density"
              value={s.density}
              options={[
                { id: "theme", label: "Theme" },
                { id: "relaxed", label: "Relaxed" },
                { id: "compact", label: "Compact" },
                { id: "dense", label: "Dense" },
              ]}
              onChange={set("density")}
            />
          </Row>
        </Group>

        <Group title="Code">
          <Row label="Code block colors">
            <CodeColorsPicker dark={dark} />
          </Row>
        </Group>

        <Group title="Layout">
          <SliderRow
            label="Conversation width"
            value={s.conversationWidth}
            baseline={BASELINES.conversationWidth}
            min={0}
            max={1600}
            step={20}
            format={(v) => (v === 0 ? "Full" : px(v))}
            onChange={(v) => set("conversationWidth")(v !== null && v > 0 && v < 480 ? 480 : v)}
            hint="Slide all the way left for full width."
          />
          <Row label="Focus mode" value="⇧⌘F" hint="Hides the sidebar and everything around the conversation. Esc leaves.">
            <Segmented<"on" | "off">
              label="Focus mode"
              value={s.focusMode ? "on" : "off"}
              options={[
                { id: "off", label: "Off" },
                { id: "on", label: "On" },
              ]}
              onChange={(v) => set("focusMode")(v === "on")}
            />
          </Row>
          <p className="text-[11px] leading-snug text-muted-foreground">
            <span className="font-medium text-foreground">Jump list:</span> the dots at the conversation's right edge mark each message you sent. Hover for the list; ⌥⌘↑ / ⌥⌘↓ steps between them. Switch back to bb's outline in Settings → Appearance → Thread outline.
          </p>
        </Group>

        <Group title="Message box">
          <SliderRow
            label="Text size"
            value={s.messageSize}
            baseline={BASELINES.messageSize}
            min={12}
            max={20}
            step={0.5}
            format={px}
            onChange={set("messageSize")}
            hint="Same size while typing and after sending."
          />
          <SliderRow label="Height" value={s.composerHeight} baseline={BASELINES.composerHeight} min={40} max={240} step={4} format={px} onChange={set("composerHeight")} />
          <Row label="AI usage" hint="Session use next to your folder; hover or click for weekly limits and reset times.">
            <Segmented<"show" | "hide">
              label="AI usage beside the message box"
              value={s.showUsage ? "show" : "hide"}
              options={[
                { id: "show", label: "Show" },
                { id: "hide", label: "Hide" },
              ]}
              onChange={(v) => set("showUsage")(v === "show")}
            />
          </Row>
          <Row label="Thread timer" hint="Counts up while the agent works, then shows how long the last turn took.">
            <Segmented<"show" | "hide">
              label="Thread timer beside the message box"
              value={s.showTimer ? "show" : "hide"}
              options={[
                { id: "show", label: "Show" },
                { id: "hide", label: "Hide" },
              ]}
              onChange={(v) => set("showTimer")(v === "show")}
            />
          </Row>
        </Group>

        <Group title="Companions">
          <Row
            label="“New” divider"
            hint={
              s.newRunner === "off"
                ? "A plain line in the theme color."
                : s.newRunner === "dog"
                  ? "Stevie chases a red frisbee across a strip of grass, then keeps it."
                  : s.newRunner === "space"
                    ? "A rocket streaks along a glowing orbit and parks by a planet."
                    : "Chases a ball of yarn along a fence and pounces on it."
            }
          >
            <div className="space-y-1.5">
              <Segmented<DividerRunner>
                label="New divider animation"
                value={s.newRunner}
                options={[
                  { id: "dog", label: "🐕 Stevie" },
                  { id: "cat", label: "🐈 Cat" },
                  { id: "space", label: "🚀 Space" },
                  { id: "off", label: "Plain" },
                ]}
                onChange={set("newRunner")}
              />
              <DividerPreview runner={s.newRunner} />
            </div>
          </Row>
          <Row
            label="Desk pet"
            hint="Lives above these icons. Naps when nothing runs, paces while threads work, sits up with “!” when one needs you (click it to go there), and hops when one finishes."
          >
            <div role="radiogroup" aria-label="Desk pet" className="grid grid-cols-4 gap-1">
              {(["cat", "dog", "bunny", "off"] as DeskPet[]).map((kind) => (
                <button
                  key={kind}
                  type="button"
                  role="radio"
                  aria-checked={s.pet === kind}
                  onClick={() => set("pet")(kind)}
                  className={cn(
                    "flex h-12 flex-col items-center justify-center gap-0.5 rounded-md border text-[11px] transition-shadow",
                    s.pet === kind ? "border-primary text-foreground ring-1 ring-primary" : "border-border text-muted-foreground hover:border-input",
                  )}
                >
                  {kind === "off" ? <span className="h-5 leading-5">—</span> : <PetPortrait kind={kind} />}
                  {kind === "off" ? "None" : kind === "dog" ? "Stevie" : kind[0]!.toUpperCase() + kind.slice(1)}
                </button>
              ))}
            </div>
          </Row>
        </Group>

        <Group title="Sound">
          <Row label="Chime when a thread finishes">
            <div className="flex items-center gap-1.5">
              <Select
                label="Chime sound"
                value={s.chime ?? ""}
                onChange={(value) => {
                  const next = value === "" ? null : value;
                  set("chime")(next);
                  if (next) playChime(next, s.chimeVolume / 100);
                }}
              >
                <option value="">Off</option>
                {CHIMES.map((chime) => (
                  <option key={chime.id} value={chime.id}>
                    {chime.label}
                  </option>
                ))}
              </Select>
              <button
                type="button"
                disabled={s.chime === null}
                onClick={() => s.chime && playChime(s.chime, s.chimeVolume / 100)}
                className="h-7 shrink-0 rounded-md border border-input px-2 text-xs text-foreground hover:bg-state-hover disabled:opacity-40"
              >
                Play
              </button>
            </div>
          </Row>
          {s.chime !== null ? (
            <>
              <SliderRow
                label="Volume"
                value={s.chimeVolume}
                baseline={60}
                min={0}
                max={100}
                step={5}
                format={(v) => `${v}%`}
                onChange={(v) => set("chimeVolume")(v ?? 60)}
              />
              <Row label="When to play" hint={s.chimeWhen === "background" ? "Only when bb isn't the window you're looking at." : "Every time a thread finishes."}>
                <Segmented<ChimeWhen>
                  label="When to play"
                  value={s.chimeWhen}
                  options={[
                    { id: "always", label: "Always" },
                    { id: "background", label: "Only when away" },
                  ]}
                  onChange={set("chimeWhen")}
                />
              </Row>
            </>
          ) : (
            <p className="text-[11px] leading-snug text-muted-foreground">Pick a sound to set its volume and when it plays.</p>
          )}
        </Group>

        <ResetAll />
      </div>
    </div>
  );
}

/**
 * Kept at the very bottom, away from everyday controls, and asks once
 * before wiping every setting. The question times out after a few seconds.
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
        <div className="space-y-2" role="alertdialog" aria-label="Reset all settings?">
          <p className="text-xs text-foreground">Reset every Customizer setting to its default? This can't be undone.</p>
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

// ---------------------------------------------------------------- usage

/** Only mounts the usage bar (and its polling) while the setting is on. */
function UsageOverlay() {
  const s = useSettingsSnapshot();
  return s.showUsage ? <UsageUnderComposer enabled /> : null;
}

// ------------------------------------------------------- pet, timer, focus

function TimerOverlay() {
  const s = useSettingsSnapshot();
  return s.showTimer ? <ThreadTimer /> : null;
}

function PetOverlay() {
  const s = useSettingsSnapshot();
  return <DeskPetOverlay kind={s.pet} />;
}

function isEditable(target: EventTarget | null): boolean {
  const el = target as HTMLElement | null;
  return !!el && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName) || !!el.closest?.("[contenteditable='true']"));
}

/** While focus mode is on: a quiet "Exit focus" pill, and Esc to leave. */
function FocusExit() {
  const s = useSettingsSnapshot();
  useEffect(() => {
    if (!s.focusMode) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || event.defaultPrevented || isEditable(event.target)) return;
      if (document.querySelector("[role='dialog'], [role='menu'], [data-radix-popper-content-wrapper]")) return;
      updateSettings({ focusMode: false });
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [s.focusMode]);
  if (!s.focusMode) return null;
  return (
    <button
      type="button"
      onClick={() => updateSettings({ focusMode: false })}
      className="fixed right-4 top-3 z-50 inline-flex h-7 items-center gap-1.5 rounded-full border border-border bg-background/90 px-3 text-xs text-muted-foreground opacity-40 shadow-sm backdrop-blur transition-opacity hover:text-foreground hover:opacity-100 focus-visible:opacity-100"
    >
      Exit focus <span className="rounded border border-border px-1 text-[10px]">Esc</span>
    </button>
  );
}

function useIsDark(): boolean {
  const [dark, setDark] = useState(() => document.documentElement.classList.contains("dark"));
  useEffect(() => {
    const root = document.documentElement;
    const observer = new MutationObserver(() => setDark(root.classList.contains("dark")));
    observer.observe(root, { attributes: true, attributeFilter: ["class"] });
    return () => observer.disconnect();
  }, []);
  return dark;
}

// ---------------------------------------------------------------- chime

/** Mounted once per window: plays the chosen chime when a thread finishes. */
function ChimePlayer() {
  useRealtime("thread-done", (payload: unknown) => {
    const signal = payload as Partial<ThreadDoneSignal> | null;
    if (!signal || typeof signal.threadId !== "string" || signal.isChild === true) return;
    const s = getSettings();
    if (s.chime === null) return;
    if (s.chimeWhen === "background" && document.visibilityState === "visible" && document.hasFocus()) return;
    const id = s.chime;
    const volume = s.chimeVolume / 100;
    const key = `${signal.threadId}:${signal.outcome}`;
    // Stagger so several open windows don't all claim at once.
    window.setTimeout(() => {
      if (!claimChime(key)) return;
      playChime(id, volume, signal.outcome === "failed");
    }, Math.random() * 120);
  });
  return null;
}

// ------------------------------------------------------------------ app

export default definePluginApp((app) => {
  app.contentScripts.register({
    id: "apply-overrides",
    mount({ signal }) {
      const style = document.createElement("style");
      style.id = STYLE_ID;
      const render = () => {
        style.textContent = buildCss(getSettings());
        if (style.parentNode !== document.head || document.head.lastElementChild !== style) {
          document.head.appendChild(style);
        }
      };
      render();
      const unsubscribe = subscribe(render);
      const unwatch = watchOtherWindows(signal);
      // bb re-injects theme CSS when the palette changes; keep ours last.
      const observer = new MutationObserver(() => {
        if (document.head.lastElementChild !== style) document.head.appendChild(style);
      });
      observer.observe(document.head, { childList: true });
      return () => {
        observer.disconnect();
        unsubscribe();
        unwatch();
        style.remove();
      };
    },
  });

  app.contentScripts.register({
    id: "extras-css",
    mount() {
      const style = document.createElement("style");
      style.id = "bb-customizer-extras";
      style.textContent = ROW_CSS + NOTE_CSS;
      document.head.appendChild(style);
      return () => style.remove();
    },
  });

  app.slots.experimental_threadRowMetadata({ id: "live-status", order: 0, useData: useRowData, component: RowStatus });
  app.slots.experimental_threadRail({ id: "sticky-note", order: 0, component: StickyNoteRail });

  app.slots.experimental_appOverlay({ id: "chime-player", component: ChimePlayer });
  app.slots.experimental_appOverlay({ id: "usage-under-composer", component: UsageOverlay });
  app.slots.experimental_appOverlay({ id: "thread-timer", component: TimerOverlay });
  app.slots.experimental_appOverlay({ id: "desk-pet", component: PetOverlay });
  app.slots.experimental_appOverlay({ id: "focus-exit", component: FocusExit });

  app.slots.experimental_threadRailOutline({ id: "jump-list", component: JumpList });

  app.commands.register({
    id: "toggle-focus",
    title: "Customizer: toggle focus mode",
    defaultShortcut: { key: "f", mod: true, shift: true },
    run: () => updateSettings({ focusMode: !getSettings().focusMode }),
  });
  app.commands.register({
    id: "previous-prompt",
    title: "Customizer: jump to my previous message",
    defaultShortcut: { key: "ArrowUp", mod: true, alt: true },
    isAvailable: (ctx) => ctx.threadId !== null,
    run: (ctx) => stepPrompt(ctx.threadId, -1),
  });
  app.commands.register({
    id: "next-prompt",
    title: "Customizer: jump to my next message",
    defaultShortcut: { key: "ArrowDown", mod: true, alt: true },
    isAvailable: (ctx) => ctx.threadId !== null,
    run: (ctx) => stepPrompt(ctx.threadId, 1),
  });

  app.experimental_sidebarFooter.register({
    kind: "disclosure",
    id: "customize",
    label: "Customize appearance",
    icon: "Palette",
    component: CustomizerPanel,
  });
});
