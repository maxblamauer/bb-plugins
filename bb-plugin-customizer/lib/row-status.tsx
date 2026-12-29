// Live status on sidebar rows: "working 4m" with a soft shimmer while a
// thread runs, "needs you" in the accent when it waits on the user, and a
// small note mark when the thread has a sticky note. Drawn on bb's row
// metadata line (Organize → Rows → Metadata).
import { useEffect, useMemo, useRef, useState } from "react";
import { useRealtime, useRpc, type ExperimentalThreadRowMetadataProps } from "@get-bb/plugin-sdk/app";
import type { ExperimentalThreadRowMetadataDataInput } from "@get-bb/plugin-sdk/app";
import type { rpcContract, TurnTimes } from "./contract";
import { NOTE_CHANNEL, TURN_CHANNEL } from "./channels";

const BUSY = new Set(["starting", "active", "stopping"]);

export interface RowData {
  turns: Record<string, TurnTimes>;
  /** First time this window saw a thread busy, for turns that predate the plugin. */
  seen: Record<string, number>;
  notes: Set<string>;
  now: number;
}

/** Short running time for a row: "<1m", "4m", "1h 05m". */
export function shortElapsed(ms: number): string {
  const min = Math.floor(Math.max(0, ms) / 60000);
  if (min < 1) return "<1m";
  if (min < 60) return `${min}m`;
  return `${Math.floor(min / 60)}h ${String(min % 60).padStart(2, "0")}m`;
}

export function useRowData({ threads }: ExperimentalThreadRowMetadataDataInput): RowData {
  const rpc = useRpc<typeof rpcContract>();
  const [turns, setTurns] = useState<Record<string, TurnTimes>>({});
  const [notes, setNotes] = useState<Set<string>>(new Set());
  const [now, setNow] = useState(Date.now());
  const seen = useRef<Record<string, number>>({});

  const busyIds = useMemo(
    () => threads.filter((t) => BUSY.has(t.status)).map((t) => t.id).sort(),
    [threads],
  );
  const busyKey = busyIds.join(",");

  for (const id of busyIds) seen.current[id] ??= Date.now();
  for (const id of Object.keys(seen.current)) if (!busyIds.includes(id)) delete seen.current[id];

  useEffect(() => {
    if (busyIds.length === 0) return;
    let live = true;
    rpc
      .call("getTurns", { threadIds: busyIds })
      .then((r) => live && setTurns((prev) => ({ ...prev, ...r })))
      .catch(() => {});
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [busyKey]);

  useEffect(() => {
    rpc
      .call("listNotes", {})
      .then((ids) => setNotes(new Set(ids)))
      .catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useRealtime(TURN_CHANNEL, (payload) => {
    const p = payload as { threadId?: string } & Partial<TurnTimes>;
    if (!p?.threadId || typeof p.startedAt !== "number") return;
    const { threadId, ...turn } = p;
    setTurns((prev) => ({ ...prev, [threadId]: turn as TurnTimes }));
  });
  useRealtime(NOTE_CHANNEL, (payload) => {
    const p = payload as { threadId?: string; note?: unknown };
    if (!p?.threadId) return;
    setNotes((prev) => {
      const next = new Set(prev);
      if (p.note) next.add(p.threadId!);
      else next.delete(p.threadId!);
      return next;
    });
  });

  // Minutes are all a row shows; refresh twice a minute while anything runs.
  useEffect(() => {
    if (busyIds.length === 0) return;
    const id = window.setInterval(() => setNow(Date.now()), 30_000);
    setNow(Date.now());
    return () => window.clearInterval(id);
  }, [busyKey]);

  return { turns, seen: seen.current, notes, now };
}

function LiveStatus({ thread, data }: ExperimentalThreadRowMetadataProps<RowData>) {
  if (thread.hasPendingInteraction || thread.indicator === "waiting-for-input") {
    return (
      <span className="bbc-row bbc-row-needs" title="This thread is waiting for you">
        <span className="bbc-row-dot" aria-hidden />
        needs you
      </span>
    );
  }
  if (BUSY.has(thread.status)) {
    const turn = data?.turns[thread.id];
    const start = turn && turn.outcome === "running" ? turn.startedAt : data?.seen[thread.id];
    const label = start ? `working ${shortElapsed((data?.now ?? Date.now()) - start)}` : "working";
    return (
      <span className="bbc-row bbc-row-working" title={start ? `Started ${new Date(start).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}` : undefined}>
        <span className="bbc-row-shimmer">{label}</span>
      </span>
    );
  }
  return null;
}

function NoteMark({ thread, data }: ExperimentalThreadRowMetadataProps<RowData>) {
  if (!data?.notes.has(thread.id)) return null;
  return (
    <span className="bbc-row bbc-row-note" title="Has a sticky note">
      <svg width="10" height="10" viewBox="0 0 10 10" aria-hidden>
        <path d="M1.5 1.5h7v4.5l-2.5 2.5h-4.5z" fill="#f4d35e" stroke="#b8962c" strokeWidth=".8" strokeLinejoin="round" />
        <path d="M6 8.5v-2.5h2.5" fill="none" stroke="#b8962c" strokeWidth=".8" strokeLinejoin="round" />
      </svg>
      note
    </span>
  );
}

export function RowStatus(props: ExperimentalThreadRowMetadataProps<RowData>) {
  const live = LiveStatus(props);
  const note = NoteMark(props);
  if (!live && !note) return null;
  return (
    <span className="bbc-row-line">
      {live}
      {note}
    </span>
  );
}

export const ROW_CSS = `
.bbc-row-line { display: inline-flex; align-items: center; gap: 8px; }
.bbc-row { display: inline-flex; align-items: center; gap: 4px; font-size: 11px; line-height: 1; white-space: nowrap; color: var(--color-muted-foreground, currentColor); font-variant-numeric: tabular-nums; }
.bbc-row-needs { color: var(--color-primary, #c96442); font-weight: 600; }
.bbc-row-dot { width: 6px; height: 6px; border-radius: 50%; background: currentColor; animation: bbc-row-pulse 1.6s ease-in-out infinite; }
.bbc-row-shimmer {
  background: linear-gradient(90deg, currentColor 0%, currentColor 38%, color-mix(in srgb, currentColor 30%, transparent) 50%, currentColor 62%, currentColor 100%);
  background-size: 220% 100%; -webkit-background-clip: text; background-clip: text; -webkit-text-fill-color: transparent;
  animation: bbc-row-shimmer 2.4s linear infinite;
}
.bbc-row-note { opacity: .85; }
@keyframes bbc-row-shimmer { from { background-position: 110% 0; } to { background-position: -110% 0; } }
@keyframes bbc-row-pulse { 0%,100% { opacity: 1; transform: scale(1); } 50% { opacity: .45; transform: scale(.75); } }
@media (prefers-reduced-motion: reduce) { .bbc-row-shimmer, .bbc-row-dot { animation: none; -webkit-text-fill-color: currentColor; } }
`;
