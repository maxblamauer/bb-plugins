// Jump list: replaces bb's thread outline at the conversation's right edge.
// A slim track with one dot per prompt you sent; the one you're reading is
// highlighted. Hover the track for a numbered list of every prompt, click to
// jump. Commands step to the previous / next prompt from the keyboard.
import { useEffect, useMemo, useRef, useState } from "react";
import {
  experimental_useConversationOutline,
  experimental_useTimelineViewport,
  useBbNavigate,
} from "@get-bb/plugin-sdk/app";
import type { ExperimentalConversationOutlineItem, ExperimentalThreadRailOutlineProps } from "@get-bb/plugin-sdk/app";

type Item = ExperimentalConversationOutlineItem;

/** What the keyboard commands step through (the most recently shown rail). */
const live: { threadId: string | null; prompts: readonly Item[]; current: number; go: ((seq: number) => void) | null } = {
  threadId: null,
  prompts: [],
  current: -1,
  go: null,
};

export function stepPrompt(threadId: string | null, delta: -1 | 1): void {
  if (!threadId || live.threadId !== threadId || !live.go || live.prompts.length === 0) return;
  const from = live.current < 0 ? (delta > 0 ? -1 : live.prompts.length) : live.current;
  const next = Math.min(live.prompts.length - 1, Math.max(0, from + delta));
  live.current = next;
  live.go(live.prompts[next]!.messageSeq);
}

function label(item: Item): string {
  if (item.preview) return item.preview;
  const a = item.attachmentSummary;
  if (a) return [a.imageCount ? `${a.imageCount} image${a.imageCount > 1 ? "s" : ""}` : "", a.fileCount ? `${a.fileCount} file${a.fileCount > 1 ? "s" : ""}` : ""].filter(Boolean).join(", ");
  return "(empty)";
}

const MAX_DOTS = 28;

export function JumpList({ threadId, visible }: ExperimentalThreadRailOutlineProps) {
  const prompts = experimental_useConversationOutline(threadId, "user", { enabled: visible });
  const replies = experimental_useConversationOutline(threadId, "assistant", { enabled: visible });
  const viewport = experimental_useTimelineViewport();
  const navigate = useBbNavigate();
  const [open, setOpen] = useState(false);
  const closeTimer = useRef(0);
  const listRef = useRef<HTMLOListElement>(null);

  const items = prompts.items;

  // The prompt you're reading: the first one on screen, or the prompt that
  // the reply on screen answers, or the last one at the bottom.
  const current = useMemo(() => {
    if (items.length === 0) return -1;
    if (viewport?.atLatest) return items.length - 1;
    const onScreen = new Set(viewport?.visibleMessageIds ?? []);
    const shown = items.findIndex((p) => onScreen.has(p.id));
    if (shown >= 0) return shown;
    const reply = replies.items.find((r) => onScreen.has(r.id));
    if (!reply) return -1;
    let idx = -1;
    items.forEach((p, i) => {
      if (p.messageSeq <= reply.messageSeq) idx = i;
    });
    return idx;
  }, [items, replies.items, viewport]);

  const go = (seq: number) => navigate.toThread(threadId, { messageSeq: seq });

  useEffect(() => {
    if (!visible) return;
    live.threadId = threadId;
    live.prompts = items;
    live.current = current;
    live.go = go;
  });

  useEffect(() => {
    if (!open || current < 0) return;
    listRef.current?.children[current]?.scrollIntoView({ block: "nearest" });
  }, [open, current]);

  if (!visible || items.length === 0) return null;

  // Many prompts: thin the dots but always keep the current one.
  const stride = Math.max(1, Math.ceil(items.length / MAX_DOTS));
  const dots = items
    .map((item, index) => ({ item, index }))
    .filter(({ index }) => index % stride === 0 || index === current || index === items.length - 1);

  const show = () => {
    window.clearTimeout(closeTimer.current);
    setOpen(true);
  };
  const hide = () => {
    window.clearTimeout(closeTimer.current);
    closeTimer.current = window.setTimeout(() => setOpen(false), 180);
  };

  return (
    <nav aria-label="Your messages in this thread" className="relative flex w-8 justify-center" onMouseEnter={show} onMouseLeave={hide} onFocus={show} onBlur={hide}>
      <style>{CSS}</style>
      <div className="bbc-jl-track">
        {dots.map(({ item, index }) => (
          <button
            key={item.id}
            type="button"
            className="bbc-jl-dot"
            data-current={index === current ? "" : undefined}
            data-passed={current >= 0 && index < current ? "" : undefined}
            aria-label={`Message ${index + 1}: ${label(item).slice(0, 80)}`}
            onClick={() => go(item.messageSeq)}
          />
        ))}
      </div>
      {open ? (
        <div className="bbc-jl-panel" role="dialog" aria-label="Jump to a message">
          <div className="bbc-jl-head">
            <span>Your messages</span>
            <span className="bbc-jl-count">
              {current >= 0 ? `${current + 1} of ${items.length}` : `${items.length}`}
            </span>
          </div>
          <ol ref={listRef} className="bbc-jl-list">
            {items.map((item, index) => (
              <li key={item.id}>
                <button
                  type="button"
                  className="bbc-jl-row"
                  data-current={index === current ? "" : undefined}
                  onClick={() => go(item.messageSeq)}
                >
                  <span className="bbc-jl-num">{index + 1}</span>
                  <span className="bbc-jl-text">
                    {item.senderThreadId ? <span className="bbc-jl-from">From a thread · </span> : null}
                    {label(item)}
                  </span>
                </button>
              </li>
            ))}
          </ol>
          <div className="bbc-jl-foot">⌥⌘↑ / ⌥⌘↓ to step between messages</div>
        </div>
      ) : null}
    </nav>
  );
}

const CSS = `
.bbc-jl-track { position: relative; display: flex; flex-direction: column; align-items: center; gap: 9px; padding: 10px 0; max-height: calc(100vh - 9rem); overflow: hidden; }
.bbc-jl-track::before { content: ""; position: absolute; top: 14px; bottom: 14px; left: 50%; width: 1px; transform: translateX(-50%); background: color-mix(in srgb, var(--foreground) 12%, transparent); }
.bbc-jl-dot { position: relative; width: 7px; height: 7px; border-radius: 999px; border: 1.5px solid color-mix(in srgb, var(--foreground) 28%, transparent); background: var(--background); padding: 0; cursor: pointer; transition: transform 120ms ease, background 120ms ease, border-color 120ms ease; flex-shrink: 0; }
.bbc-jl-dot[data-passed] { background: color-mix(in srgb, var(--foreground) 28%, var(--background)); border-color: transparent; }
.bbc-jl-dot:hover { transform: scale(1.35); border-color: var(--primary); }
.bbc-jl-dot[data-current] { width: 9px; height: 9px; background: var(--primary); border-color: var(--primary); box-shadow: 0 0 0 3px color-mix(in srgb, var(--primary) 22%, transparent); }
.bbc-jl-dot:focus-visible { outline: 2px solid var(--ring); outline-offset: 2px; }
.bbc-jl-panel { position: absolute; right: calc(100% + 4px); top: 50%; transform: translateY(-50%); width: 300px; max-height: min(60vh, 520px); display: flex; flex-direction: column; border-radius: 12px; border: 1px solid var(--border); background: var(--popover); color: var(--popover-foreground); box-shadow: 0 12px 32px rgb(0 0 0 / .16), 0 2px 6px rgb(0 0 0 / .08); overflow: hidden; z-index: 40; animation: bbc-jl-in 120ms ease-out; }
@keyframes bbc-jl-in { from { opacity: 0; transform: translate(4px, -50%); } to { opacity: 1; transform: translate(0, -50%); } }
.bbc-jl-head { display: flex; align-items: baseline; justify-content: space-between; padding: 10px 12px 6px; font-size: 12px; font-weight: 500; }
.bbc-jl-count { font-size: 11px; font-weight: 400; color: var(--muted-foreground); font-variant-numeric: tabular-nums; }
.bbc-jl-list { list-style: none; margin: 0; padding: 0 6px 6px; overflow-y: auto; min-height: 0; }
.bbc-jl-row { display: flex; width: 100%; gap: 8px; align-items: flex-start; text-align: left; padding: 6px 6px; border-radius: 8px; font-size: 12px; line-height: 1.4; color: var(--foreground); background: none; border: 0; cursor: pointer; }
.bbc-jl-row:hover { background: var(--state-hover, color-mix(in srgb, var(--foreground) 6%, transparent)); }
.bbc-jl-row[data-current] { background: color-mix(in srgb, var(--primary) 12%, transparent); }
.bbc-jl-num { flex-shrink: 0; min-width: 18px; height: 18px; border-radius: 999px; display: inline-flex; align-items: center; justify-content: center; font-size: 10px; font-variant-numeric: tabular-nums; color: var(--muted-foreground); background: color-mix(in srgb, var(--foreground) 7%, transparent); }
.bbc-jl-row[data-current] .bbc-jl-num { background: var(--primary); color: var(--primary-foreground); }
.bbc-jl-text { display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
.bbc-jl-from { color: var(--muted-foreground); }
.bbc-jl-foot { border-top: 1px solid var(--border); padding: 6px 12px; font-size: 10.5px; color: var(--muted-foreground); }
@media (prefers-reduced-motion: reduce) { .bbc-jl-panel { animation: none; } }
`;
