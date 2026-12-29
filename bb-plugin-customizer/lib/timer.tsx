// Thread timer: how long the open thread's current turn has been running,
// and afterwards how long the last one took. Lives in the chip row under the
// message box, after the AI usage chip.
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { experimental_useThread, useBbContext, useRealtime, useRpc } from "@get-bb/plugin-sdk/app";
import type { TurnTimes, rpcContract } from "./contract";
import { TURN_CHANNEL } from "./channels";
import { useComposerSlot } from "./composer-slot";

const BUSY = new Set(["starting", "active", "stopping"]);

/** 4s, 2m 05s, 1h 03m */
export function elapsed(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const sec = total % 60;
  if (h > 0) return `${h}h ${String(m).padStart(2, "0")}m`;
  if (m > 0) return `${m}m ${String(sec).padStart(2, "0")}s`;
  return `${sec}s`;
}

const clock = (ms: number) => new Date(ms).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });

function useTurn(threadId: string | null, busy: boolean): TurnTimes | null {
  const rpc = useRpc<typeof rpcContract>();
  const [turn, setTurn] = useState<TurnTimes | null>(null);
  // When a turn was already running before this plugin started recording,
  // count from the moment this window first saw it.
  const seenBusyAt = useRef<number | null>(null);

  useEffect(() => {
    setTurn(null);
    seenBusyAt.current = null;
    if (!threadId) return;
    let cancelled = false;
    rpc.call("getTurn", { threadId }).then(
      (value) => !cancelled && setTurn(value),
      () => {},
    );
    return () => {
      cancelled = true;
    };
  }, [rpc, threadId]);

  useRealtime(TURN_CHANNEL, (payload) => {
    const p = payload as (TurnTimes & { threadId?: string }) | null;
    if (!p || p.threadId !== threadId) return;
    setTurn({ startedAt: p.startedAt, endedAt: p.endedAt, outcome: p.outcome });
  });

  if (busy && seenBusyAt.current === null) seenBusyAt.current = Date.now();
  if (!busy) seenBusyAt.current = null;

  if (busy && (!turn || turn.outcome !== "running")) {
    return { startedAt: seenBusyAt.current ?? Date.now(), endedAt: null, outcome: "running" };
  }
  if (!busy && turn?.outcome === "running") return null; // stale: stopped while we weren't looking
  return turn;
}

function TimerChip({ threadId }: { threadId: string }) {
  const state = experimental_useThread(threadId);
  const busy = state.status === "ready" && BUSY.has(state.thread.status);
  const turn = useTurn(threadId, busy);
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    if (!busy) return;
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [busy]);

  if (!turn) return null;
  const running = turn.outcome === "running";
  const took = (turn.endedAt ?? now) - turn.startedAt;
  const label = running ? elapsed(Math.max(0, now - turn.startedAt)) : `${turn.outcome === "failed" ? "Stopped after" : "Took"} ${elapsed(took)}`;
  const title = running
    ? `Working since ${clock(turn.startedAt)}`
    : `Started ${clock(turn.startedAt)}, finished ${clock(turn.endedAt ?? now)}`;

  return (
    <span
      title={title}
      aria-label={running ? `Working for ${label}` : label}
      style={{ order: 2 }}
      className="inline-flex h-6 shrink-0 items-center gap-1.5 rounded-md px-1.5 text-xs tabular-nums text-muted-foreground"
    >
      {running ? (
        <span aria-hidden="true" className="bbc-timer-dot" />
      ) : (
        <svg aria-hidden="true" viewBox="0 0 16 16" width="12" height="12" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round">
          <circle cx="8" cy="8.5" r="5.5" />
          <path d="M8 5.5v3l2 1.25M6.5 1.75h3" />
        </svg>
      )}
      <span style={running ? { color: "var(--foreground)" } : undefined}>{label}</span>
      <style>{`
        .bbc-timer-dot { width: 6px; height: 6px; border-radius: 999px; background: var(--primary); animation: bbc-timer-pulse 1.6s ease-in-out infinite; }
        @keyframes bbc-timer-pulse { 0%, 100% { opacity: 1; transform: scale(1); } 50% { opacity: .35; transform: scale(.7); } }
        @media (prefers-reduced-motion: reduce) { .bbc-timer-dot { animation: none; } }
      `}</style>
    </span>
  );
}

/** Mounted once per window (app overlay). */
export function ThreadTimer() {
  const { threadId } = useBbContext();
  const slot = useComposerSlot();
  if (!threadId || !slot) return null;
  return createPortal(<TimerChip key={threadId} threadId={threadId} />, slot);
}
