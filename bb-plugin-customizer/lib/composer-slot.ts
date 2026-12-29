// One shared <div> kept at the end of the left group of bb's composer footer
// ([folder · new thread] … [approval mode · context ring]). Every chip that
// lives under the message box (AI usage, thread timer) portals into it, so
// they never fight over "who is last". Chips order themselves with CSS order.
import { useEffect, useState } from "react";

let host: HTMLDivElement | null = null;
let current: HTMLElement | null = null;
let users = 0;
let observer: MutationObserver | null = null;
let frame = 0;
const listeners = new Set<(slot: HTMLElement | null) => void>();

function publish(next: HTMLElement | null) {
  if (next === current) return;
  current = next;
  for (const listener of listeners) listener(next);
}

function place() {
  frame = 0;
  if (!host) return;
  // The thread composer sits in the 760px conversation footer.
  const form = Array.from(document.querySelectorAll<HTMLFormElement>("form[data-promptbox]")).find((f) =>
    f.closest(".max-w-\\[760px\\]"),
  );
  if (!form) {
    if (host.isConnected) host.remove();
    publish(null);
    return;
  }
  const footer = form.closest("[data-follow-up-composer-anchor]")?.querySelector("[data-follow-up-composer-footer]");
  const left = footer?.firstElementChild?.firstElementChild;
  if (left instanceof HTMLElement) {
    if (host.parentElement !== left || left.lastElementChild !== host) left.appendChild(host);
    host.style.cssText = "display: flex; align-items: center; gap: 2px; min-width: 0;";
  } else {
    const column = form.closest<HTMLElement>(".max-w-\\[760px\\]") ?? form.parentElement!;
    if (column.lastElementChild !== host) column.appendChild(host);
    host.style.cssText = "display: flex; gap: 2px; padding: 4px 8px;";
  }
  publish(host);
}

function schedule() {
  if (frame === 0) frame = window.requestAnimationFrame(place);
}

function acquire() {
  users += 1;
  if (users > 1) return;
  host = document.createElement("div");
  host.setAttribute("data-bbc-composer-chips", "");
  observer = new MutationObserver(schedule);
  observer.observe(document.body, { childList: true, subtree: true });
  place();
}

function release() {
  users -= 1;
  if (users > 0) return;
  observer?.disconnect();
  observer = null;
  if (frame !== 0) window.cancelAnimationFrame(frame);
  frame = 0;
  host?.remove();
  host = null;
  publish(null);
}

/** The shared chip row under the thread's message box, or null when there is none. */
export function useComposerSlot(): HTMLElement | null {
  const [slot, setSlot] = useState<HTMLElement | null>(current);
  useEffect(() => {
    listeners.add(setSlot);
    acquire();
    setSlot(current);
    return () => {
      listeners.delete(setSlot);
      release();
    };
  }, []);
  return slot;
}
