// AI usage chip beside the message box: each signed-in provider's plan and how much
// of every usage window (session, week…) is used, with time until it resets.
//
// Data comes from the `provider-usage.v1` RPC contract that provider plugins
// (Claude Code, Codex, ACP agents…) publish — the same source as bb's own
// Provider usage card. Reads use cached measurements; clicking the bar asks
// for a fresh one.
import { useCallback, useEffect, useRef, useState } from "react";
import { useComposerSlot } from "./composer-slot";
import { createPortal } from "react-dom";
import { useRealtime, useSdk } from "@get-bb/plugin-sdk/app";
import { z } from "zod";

const LIST = "provider-usage.v1.listResources";
const GET = "provider-usage.v1.getResource";
const POLL_MS = 2 * 60 * 1000;

interface UsageWindow {
  kind: string | null;
  label: string;
  usedPercent: number;
  resetsAt: string | null;
  model: string | null; // set when a limit applies to one model only
}

export interface ProviderUsage {
  key: string;
  label: string;
  plan: string | null;
  email: string | null;
  observedAt: number | null; // epoch ms of the provider's last measurement
  windows: UsageWindow[];
}

// ----------------------------------------------------------------- pace

const SAMPLES_KEY = "bb-customizer.usage-samples";
type Samples = Record<string, { t: number; p: number }[]>;

function readSamples(): Samples {
  try {
    return JSON.parse(window.localStorage.getItem(SAMPLES_KEY) ?? "{}") as Samples;
  } catch {
    return {};
  }
}

/** Remember each window's percent over time (per window, across reloads). */
function recordSamples(usage: ProviderUsage[]) {
  const all = readSamples();
  const now = Date.now();
  const live = new Set<string>();
  for (const p of usage) {
    for (const w of p.windows) {
      const key = `${p.key}|${w.label}`;
      live.add(key);
      let list = (all[key] ?? []).filter((s) => now - s.t < 3 * 3600_000);
      // A drop means the window reset: start over.
      if (list.length > 0 && w.usedPercent < list[list.length - 1].p) list = [];
      const last = list[list.length - 1];
      if (!last || last.p !== w.usedPercent || now - last.t > 10 * 60_000) list.push({ t: now, p: w.usedPercent });
      all[key] = list.slice(-60);
    }
  }
  for (const key of Object.keys(all)) if (!live.has(key)) delete all[key];
  try {
    window.localStorage.setItem(SAMPLES_KEY, JSON.stringify(all));
  } catch {
    // storage full or blocked: pace just won't show
  }
}

/**
 * At the recent rate (over up to the last hour, needing 10+ minutes of data),
 * how many minutes until this window is full? null = not enough data or idle.
 */
function minutesToFull(p: ProviderUsage, w: UsageWindow): number | null {
  const list = readSamples()[`${p.key}|${w.label}`] ?? [];
  const now = Date.now();
  const first = list.find((s) => now - s.t <= 60 * 60_000);
  const last = list[list.length - 1];
  if (!first || !last || last.t - first.t < 10 * 60_000) return null;
  const perMinute = (last.p - first.p) / ((last.t - first.t) / 60_000);
  if (perMinute <= 0) return null;
  return (100 - w.usedPercent) / perMinute;
}

function duration(minutes: number): string {
  const m = Math.max(1, Math.round(minutes));
  if (m < 60) return `${m}m`;
  const h = Math.floor(m / 60);
  return h < 24 ? `${h}h ${m % 60}m` : `${Math.round(h / 24)}d`;
}

function ago(ms: number): string {
  const m = Math.round((Date.now() - ms) / 60_000);
  return m < 1 ? "just now" : m < 60 ? `${m}m ago` : `${Math.floor(m / 60)}h ago`;
}

// The SDK wants a zod schema; validation happens by hand below.
const ANY = z.unknown() as never;

type Sdk = ReturnType<typeof useSdk>;

function asWindows(value: unknown): UsageWindow[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((w) => {
    const r = w as Record<string, unknown>;
    if (typeof r.usedPercent !== "number" || typeof r.label !== "string") return [];
    return [
      {
        kind: typeof r.kind === "string" ? r.kind : null,
        label: r.label,
        usedPercent: Math.max(0, Math.min(100, r.usedPercent)),
        resetsAt: typeof r.resetsAt === "string" ? r.resetsAt : null,
        model: typeof r.model === "string" && r.model ? r.model : null,
      },
    ];
  });
}

async function loadUsage(sdk: Sdk, refresh: boolean): Promise<ProviderUsage[]> {
  const sources = await sdk.plugins.experimental_discoverRpc({ method: LIST });
  const perSource = await Promise.all(
    sources.map(async ({ pluginId }) => {
      try {
        const list = (await sdk.plugins.callRpc({ pluginId, method: LIST, input: {}, outputSchema: ANY })) as {
          resources?: { id: string; label?: string }[];
        };
        const resources = Array.isArray(list?.resources) ? list.resources : [];
        return await Promise.all(
          resources.map(async (resource): Promise<ProviderUsage | null> => {
            try {
              const got = (await sdk.plugins.callRpc({
                pluginId,
                method: GET,
                input: { resourceId: resource.id, refresh },
                outputSchema: ANY,
              })) as { usage?: Record<string, unknown>; observedAt?: unknown };
              const usage = got?.usage;
              if (!usage || usage.status !== "ok") return null; // signed out, not installed…
              const windows = asWindows(usage.windows);
              if (windows.length === 0) return null;
              return {
                key: `${pluginId}:${resource.id}`,
                label: resource.label ?? pluginId,
                plan: typeof usage.planLabel === "string" ? usage.planLabel : null,
                email: typeof usage.accountEmail === "string" ? usage.accountEmail : null,
                observedAt: typeof got.observedAt === "number" ? got.observedAt : null,
                windows,
              };
            } catch {
              return null;
            }
          }),
        );
      } catch {
        return [];
      }
    }),
  );
  return perSource.flat().filter((p): p is ProviderUsage => p !== null);
}

/** Usage for every provider, refreshed every two minutes and after each turn. */
function useUsage() {
  const sdk = useSdk();
  const [usage, setUsage] = useState<ProviderUsage[]>([]);
  const [busy, setBusy] = useState(false);
  const [, setTick] = useState(0);

  const load = useCallback(
    async (refresh: boolean) => {
      if (refresh) setBusy(true);
      try {
        const next = await loadUsage(sdk, refresh);
        recordSamples(next);
        setUsage(next);
      } catch {
        // keep what we had
      } finally {
        if (refresh) setBusy(false);
      }
    },
    [sdk],
  );

  useEffect(() => {
    void load(false);
    const poll = window.setInterval(() => void load(false), POLL_MS);
    const clock = window.setInterval(() => setTick((n) => n + 1), 30_000); // keep "resets in" current
    return () => {
      window.clearInterval(poll);
      window.clearInterval(clock);
    };
  }, [load]);

  // A finished turn changes usage; give the provider a moment to record it.
  useRealtime("thread-done", () => {
    window.setTimeout(() => void load(false), 4000);
  });

  return { usage, busy, refresh: () => void load(true) };
}

function until(iso: string | null): string | null {
  if (!iso) return null;
  const ms = Date.parse(iso) - Date.now();
  if (!Number.isFinite(ms)) return null;
  if (ms <= 0) return "now";
  const minutes = Math.round(ms / 60_000);
  if (minutes < 60) return `${minutes}m`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ${minutes % 60}m`;
  return new Date(iso).toLocaleDateString(undefined, { weekday: "short" });
}

function windowName(w: UsageWindow): string {
  if (w.kind === "five-hour") return "Session";
  if (w.kind === "weekly") return "This week";
  return w.label;
}

function tone(percent: number): string {
  if (percent >= 95) return "var(--destructive)";
  if (percent >= 80) return "#d97706";
  return "var(--primary)";
}

function Meter({ percent, wide = false, small = false }: { percent: number; wide?: boolean; small?: boolean }) {
  return (
    <span
      aria-hidden="true"
      style={{
        display: wide ? "block" : "inline-block",
        position: "relative",
        width: wide ? "100%" : small ? 28 : 56,
        height: small ? 5 : 6,
        borderRadius: 999,
        overflow: "hidden",
        background: "color-mix(in srgb, var(--foreground) 12%, transparent)",
        verticalAlign: "middle",
      }}
    >
      <span
        style={{
          position: "absolute",
          inset: 0,
          width: `${Math.max(percent, 2)}%`,
          borderRadius: 999,
          background: tone(percent),
        }}
      />
    </span>
  );
}

/** The window that matters most right now: the session, else the fullest. */
function headline(usage: ProviderUsage[]): UsageWindow | null {
  const all = usage.flatMap((p) => p.windows);
  return all.find((w) => w.kind === "five-hour") ?? all.sort((a, b) => b.usedPercent - a.usedPercent)[0] ?? null;
}

function UsageCard({
  usage,
  busy,
  onRefresh,
  anchor,
  onHover,
}: {
  usage: ProviderUsage[];
  busy: boolean;
  onRefresh(): void;
  anchor: DOMRect;
  onHover(inside: boolean): void;
}) {
  // Rendered into <body> with fixed positioning: bb's footer clips overflow.
  return createPortal(
    // pb-2 bridges the gap to the chip so moving the mouse up keeps it open.
    <div
      data-bbc-usage-card=""
      className="fixed z-[1000] pb-2"
      style={{ left: Math.max(8, Math.min(anchor.left, window.innerWidth - 272)), bottom: window.innerHeight - anchor.top }}
      onMouseEnter={() => onHover(true)}
      onMouseLeave={() => onHover(false)}
    >
    <div
      role="dialog"
      aria-label="AI usage"
      className="w-64 space-y-3 rounded-xl border border-border bg-popover p-3 text-left text-xs text-popover-foreground shadow-lg"
    >
      {usage.map((p) => {
        const nearFull = p.windows.some((w) => w.usedPercent >= 90);
        return (
          <div key={p.key} className="space-y-2.5">
            <div>
              <div className="flex items-baseline justify-between">
                <span className="font-medium text-foreground">{p.label}</span>
                {p.plan ? <span className="text-muted-foreground">{p.plan} plan</span> : null}
              </div>
              {p.email ? <div className="truncate text-[11px] text-muted-foreground">{p.email}</div> : null}
            </div>
            {p.windows.map((w) => {
              const reset = until(w.resetsAt);
              const clock = w.resetsAt
                ? new Date(w.resetsAt).toLocaleString(undefined, {
                    ...(Date.parse(w.resetsAt) - Date.now() > 20 * 3600_000 ? { weekday: "short" as const } : {}),
                    hour: "numeric",
                    minute: "2-digit",
                  })
                : null;
              const left = w.resetsAt ? (Date.parse(w.resetsAt) - Date.now()) / 60_000 : null;
              const full = w.usedPercent < 100 ? minutesToFull(p, w) : null;
              return (
                <div key={w.label} className="space-y-1">
                  <div className="flex items-baseline justify-between tabular-nums">
                    <span className="text-foreground">
                      {windowName(w)}
                      {w.model ? <span className="text-muted-foreground"> · {w.model}</span> : null}
                    </span>
                    <span className="font-medium" style={{ color: w.usedPercent >= 80 ? tone(w.usedPercent) : "var(--foreground)" }}>
                      {w.usedPercent}% used
                    </span>
                  </div>
                  <Meter percent={w.usedPercent} wide />
                  {reset ? (
                    <div className="text-[11px] text-muted-foreground">
                      {reset === "now" ? "Resetting now" : /^[A-Z]/.test(reset) ? `Resets ${reset}` : `Resets in ${reset}`}
                      {clock && reset !== "now" ? ` · ${clock}` : null}
                    </div>
                  ) : null}
                  {w.usedPercent >= 100 ? (
                    <div className="text-[11px]" style={{ color: tone(100) }}>Limit reached: paused until the reset</div>
                  ) : full !== null ? (
                    left !== null && full >= left ? (
                      <div className="text-[11px] text-muted-foreground">At this pace you'll stay under the limit</div>
                    ) : (
                      <div className="text-[11px]" style={{ color: tone(Math.max(80, w.usedPercent)) }}>
                        At this pace: full in ~{duration(full)}
                      </div>
                    )
                  ) : null}
                </div>
              );
            })}
            {nearFull ? (
              <p className="rounded-md bg-muted px-2 py-1.5 text-[11px] leading-snug text-muted-foreground">
                At 100%, Claude pauses in every thread until the reset; bb continues paused threads automatically after it.
                Smaller models (Sonnet, Haiku) use less.
              </p>
            ) : null}
            {p.observedAt ? <div className="text-[10px] text-muted-foreground/80">Updated {ago(p.observedAt)}</div> : null}
          </div>
        );
      })}
      <button
        type="button"
        onClick={onRefresh}
        disabled={busy}
        className="w-full rounded-md border border-input py-1 text-[11px] text-muted-foreground hover:bg-state-hover hover:text-foreground disabled:opacity-50"
      >
        {busy ? "Refreshing…" : "Refresh"}
      </button>
    </div>
    </div>,
    document.body,
  );
}

function UsageChip({ usage, busy, onRefresh }: { usage: ProviderUsage[]; busy: boolean; onRefresh(): void }) {
  const [open, setOpen] = useState(false);
  const [hover, setHover] = useState(false);
  const [cardHover, setCardHover] = useState(false);
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (event: Event) => {
      const target = event.target as Element | null;
      const inside = ref.current?.contains(target) || target?.closest?.("[data-bbc-usage-card]");
      if (event instanceof KeyboardEvent ? event.key === "Escape" : !inside) setOpen(false);
    };
    document.addEventListener("pointerdown", close, true);
    document.addEventListener("keydown", close, true);
    return () => {
      document.removeEventListener("pointerdown", close, true);
      document.removeEventListener("keydown", close, true);
    };
  }, [open]);
  const main = headline(usage);
  if (!main) return null;
  const color = tone(main.usedPercent);
  return (
    <span ref={ref} className="relative inline-flex min-w-0" style={{ order: 1 }} onMouseEnter={() => setHover(true)} onMouseLeave={() => setHover(false)}>
      <button
        type="button"
        aria-expanded={open}
        aria-label={`AI usage: ${windowName(main)} ${main.usedPercent}% used`}
        onClick={() => setOpen((v) => !v)}
        className="inline-flex h-6 items-center gap-1.5 rounded-md px-1.5 text-xs tabular-nums text-muted-foreground transition-colors hover:bg-state-hover hover:text-foreground"
      >
        <Meter percent={main.usedPercent} small />
        <span>
          {windowName(main)}{" "}
          <span style={main.usedPercent >= 80 ? { color, fontWeight: 500 } : { color: "var(--foreground)" }}>{main.usedPercent}%</span>
        </span>
      </button>
      {(open || hover || cardHover) && ref.current ? (
        <UsageCard usage={usage} busy={busy} onRefresh={onRefresh} anchor={ref.current.getBoundingClientRect()} onHover={setCardHover} />
      ) : null}
    </span>
  );
}

/** Mounted once per window (app overlay); renders under the message box. */
export function UsageUnderComposer({ enabled }: { enabled: boolean }) {
  const slot = useComposerSlot();
  const { usage, busy, refresh } = useUsage();
  if (!enabled || !slot || usage.length === 0) return null;
  return createPortal(<UsageChip usage={usage} busy={busy} onRefresh={refresh} />, slot);
}
