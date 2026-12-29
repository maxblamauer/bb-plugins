// Sticky notes per thread: a small pad in the thread rail for your own
// reminders. Notes are stored by this plugin's server and never go into the
// conversation, so the agent doesn't see them.
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useRealtime, useRpc } from "@get-bb/plugin-sdk/app";
import type { ExperimentalThreadRailProps } from "@get-bb/plugin-sdk/app";
import type { rpcContract, StickyNote } from "./contract";
import { NOTE_CHANNEL } from "./channels";

type NoteColor = StickyNote["color"];

const COLORS: Record<NoteColor, { paper: string; edge: string; ink: string; darkPaper: string; darkInk: string }> = {
  yellow: { paper: "#fdf1a8", edge: "#e8d36a", ink: "#4a3f12", darkPaper: "#5b5124", darkInk: "#f7ecc0" },
  pink: { paper: "#fbd3dc", edge: "#e9a6b6", ink: "#55222f", darkPaper: "#5c3540", darkInk: "#f8dbe2" },
  blue: { paper: "#cfe6fa", edge: "#97c2e6", ink: "#1d3a52", darkPaper: "#2d4a60", darkInk: "#dcecfa" },
  green: { paper: "#d4efcf", edge: "#9ccf93", ink: "#23441f", darkPaper: "#33503a", darkInk: "#dcf1d8" },
};

function useNote(threadId: string) {
  const rpc = useRpc<typeof rpcContract>();
  const [note, setNote] = useState<StickyNote | null>(null);
  const [loaded, setLoaded] = useState(false);
  useEffect(() => {
    let live = true;
    setLoaded(false);
    rpc
      .call("getNote", { threadId })
      .then((n) => {
        if (!live) return;
        setNote(n);
        setLoaded(true);
      })
      .catch(() => live && setLoaded(true));
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [threadId]);
  useRealtime(NOTE_CHANNEL, (payload) => {
    const p = payload as { threadId?: string; note?: StickyNote | null };
    if (p?.threadId === threadId) setNote(p.note ?? null);
  });
  const save = (text: string, color: NoteColor) => rpc.call("setNote", { threadId, text, color });
  return { note, loaded, save };
}

const isDark = () => document.documentElement.classList.contains("dark");

export function StickyNoteRail({ threadId, visible }: ExperimentalThreadRailProps) {
  const { note, loaded, save } = useNote(threadId);
  const [open, setOpen] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  if (!visible || !loaded) return null;
  const color = note?.color ?? "yellow";
  const c = COLORS[color];
  const has = !!note?.text.trim();
  return (
    <div className="bbc-note-rail">
      <button
        ref={button}
        type="button"
        className="bbc-note-tab"
        data-has={has || undefined}
        aria-expanded={open}
        aria-label={has ? "Open your sticky note" : "Add a sticky note"}
        title={has ? note!.text.slice(0, 120) : "Sticky note (only you see this)"}
        onClick={() => setOpen((o) => !o)}
        style={{ ["--bbc-paper" as string]: c.paper, ["--bbc-edge" as string]: c.edge }}
      >
        <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden>
          <path d="M2.5 2.5h11v7.5l-3.5 3.5h-7.5z" className="bbc-note-sheet" />
          <path d="M10 13.5v-3.5h3.5" className="bbc-note-fold" />
          {has ? (
            <>
              <path d="M5 6h6M5 8.5h3.5" className="bbc-note-lines" />
            </>
          ) : (
            <path d="M8 5.2v4.6M5.7 7.5h4.6" className="bbc-note-lines" />
          )}
        </svg>
      </button>
      {open && button.current
        ? createPortal(
            <NotePad
              anchor={button.current}
              initial={note}
              onClose={() => setOpen(false)}
              onSave={save}
            />,
            document.body,
          )
        : null}
    </div>
  );
}

function NotePad({
  anchor,
  initial,
  onClose,
  onSave,
}: {
  anchor: HTMLElement;
  initial: StickyNote | null;
  onClose(): void;
  onSave(text: string, color: NoteColor): Promise<unknown>;
}) {
  const [text, setText] = useState(initial?.text ?? "");
  const [color, setColor] = useState<NoteColor>(initial?.color ?? "yellow");
  const [saved, setSaved] = useState<"idle" | "saving" | "saved">("idle");
  const [pos, setPos] = useState<{ top: number; right: number } | null>(null);
  const pad = useRef<HTMLDivElement>(null);
  const area = useRef<HTMLTextAreaElement>(null);
  const dirty = useRef(false);
  const latest = useRef({ text, color });
  latest.current = { text, color };

  useLayoutEffect(() => {
    const place = () => {
      const r = anchor.getBoundingClientRect();
      const top = Math.max(12, Math.min(r.top - 8, window.innerHeight - 300));
      setPos({ top, right: Math.max(12, window.innerWidth - r.left + 8) });
    };
    place();
    window.addEventListener("resize", place);
    return () => window.removeEventListener("resize", place);
  }, [anchor]);

  useEffect(() => {
    area.current?.focus();
    const end = area.current?.value.length ?? 0;
    area.current?.setSelectionRange(end, end);
  }, []);

  // Autosave half a second after typing stops, and on close.
  useEffect(() => {
    if (!dirty.current) return;
    setSaved("saving");
    const id = window.setTimeout(() => {
      onSave(text, color).then(() => setSaved("saved"), () => setSaved("idle"));
      dirty.current = false;
    }, 500);
    return () => window.clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [text, color]);
  useEffect(
    () => () => {
      if (dirty.current) void onSave(latest.current.text, latest.current.color);
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  useEffect(() => {
    const down = (e: PointerEvent) => {
      const t = e.target as Node;
      if (pad.current?.contains(t) || anchor.contains(t)) return;
      onClose();
    };
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        onClose();
      }
    };
    document.addEventListener("pointerdown", down, true);
    document.addEventListener("keydown", key, true);
    return () => {
      document.removeEventListener("pointerdown", down, true);
      document.removeEventListener("keydown", key, true);
    };
  }, [anchor, onClose]);

  if (!pos) return null;
  const dark = isDark();
  const c = COLORS[color];
  return (
    <div
      ref={pad}
      className="bbc-note-pad"
      role="dialog"
      aria-label="Sticky note"
      style={{
        top: pos.top,
        right: pos.right,
        ["--bbc-paper" as string]: dark ? c.darkPaper : c.paper,
        ["--bbc-edge" as string]: c.edge,
        ["--bbc-ink" as string]: dark ? c.darkInk : c.ink,
      }}
    >
      <div className="bbc-note-tape" aria-hidden />
      <textarea
        ref={area}
        className="bbc-note-text"
        value={text}
        placeholder="A note to yourself…"
        spellCheck
        onChange={(e) => {
          dirty.current = true;
          setText(e.target.value);
        }}
      />
      <div className="bbc-note-foot">
        <div className="bbc-note-colors" role="radiogroup" aria-label="Note color">
          {(Object.keys(COLORS) as NoteColor[]).map((k) => (
            <button
              key={k}
              type="button"
              role="radio"
              aria-checked={k === color}
              aria-label={k}
              className="bbc-note-swatch"
              style={{ background: COLORS[k].paper, borderColor: COLORS[k].edge }}
              onClick={() => {
                dirty.current = true;
                setColor(k);
              }}
            />
          ))}
        </div>
        <span className="bbc-note-hint">
          {saved === "saving" ? "Saving…" : saved === "saved" ? "Saved · only you see this" : "Only you see this"}
        </span>
      </div>
    </div>
  );
}

export const NOTE_CSS = `
.bbc-note-rail { display: flex; justify-content: center; padding: 6px 0; }
.bbc-note-tab { display: grid; place-items: center; width: 24px; height: 24px; border-radius: 6px; color: var(--color-muted-foreground, currentColor); opacity: .55; transition: opacity 120ms ease, background 120ms ease, transform 120ms ease; }
.bbc-note-tab:hover, .bbc-note-tab[aria-expanded="true"] { opacity: 1; background: color-mix(in srgb, currentColor 8%, transparent); }
.bbc-note-tab[data-has] { opacity: 1; }
.bbc-note-tab[data-has]:hover { transform: rotate(-4deg); }
.bbc-note-sheet { fill: none; stroke: currentColor; stroke-width: 1.2; stroke-linejoin: round; }
.bbc-note-fold { fill: none; stroke: currentColor; stroke-width: 1.2; stroke-linejoin: round; }
.bbc-note-lines { fill: none; stroke: currentColor; stroke-width: 1.2; stroke-linecap: round; }
.bbc-note-tab[data-has] .bbc-note-sheet { fill: var(--bbc-paper); stroke: var(--bbc-edge); }
.bbc-note-tab[data-has] .bbc-note-fold { stroke: var(--bbc-edge); fill: color-mix(in srgb, var(--bbc-edge) 55%, var(--bbc-paper)); }
.bbc-note-tab[data-has] .bbc-note-lines { stroke: color-mix(in srgb, var(--bbc-edge) 70%, #000); }

.bbc-note-pad {
  position: fixed; z-index: 70; width: 248px; padding: 18px 14px 10px;
  background: var(--bbc-paper); color: var(--bbc-ink);
  border-radius: 3px 3px 14px 3px;
  box-shadow: 0 1px 0 color-mix(in srgb, var(--bbc-edge) 60%, transparent), 0 10px 24px -8px rgb(0 0 0 / .28), 0 2px 6px rgb(0 0 0 / .08);
  transform: rotate(-1.2deg); transform-origin: 90% 0;
  animation: bbc-note-in 180ms cubic-bezier(.2,.9,.3,1.2);
}
.bbc-note-tape { position: absolute; top: -9px; left: 50%; width: 64px; height: 18px; translate: -50% 0; rotate: 2deg; background: color-mix(in srgb, #fff 55%, transparent); box-shadow: 0 1px 2px rgb(0 0 0 / .08); border-radius: 2px; }
.bbc-note-text {
  display: block; width: 100%; min-height: 150px; max-height: 50vh; resize: vertical; border: 0; outline: 0; background: transparent; color: inherit;
  font: 14px/1.5 var(--bbc-note-font, ui-rounded, "SF Pro Rounded", system-ui, sans-serif);
  background-image: linear-gradient(to bottom, transparent calc(1.5em - 1px), color-mix(in srgb, var(--bbc-edge) 45%, transparent) calc(1.5em - 1px), color-mix(in srgb, var(--bbc-edge) 45%, transparent) 1.5em);
  background-size: 100% 1.5em; background-attachment: local;
}
.bbc-note-text::placeholder { color: color-mix(in srgb, var(--bbc-ink) 45%, transparent); }
.bbc-note-foot { display: flex; align-items: center; justify-content: space-between; gap: 8px; margin-top: 8px; }
.bbc-note-colors { display: flex; gap: 5px; }
.bbc-note-swatch { width: 14px; height: 14px; border-radius: 50%; border: 1.5px solid; cursor: pointer; }
.bbc-note-swatch[aria-checked="true"] { box-shadow: 0 0 0 2px var(--bbc-paper), 0 0 0 3.5px var(--bbc-ink); }
.bbc-note-hint { font-size: 11px; opacity: .65; white-space: nowrap; }
@keyframes bbc-note-in { from { opacity: 0; transform: rotate(-4deg) translateY(-6px) scale(.96); } }
@media (prefers-reduced-motion: reduce) { .bbc-note-pad { animation: none; } .bbc-note-tab[data-has]:hover { transform: none; } }
`;
