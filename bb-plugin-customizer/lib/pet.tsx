// Desk pet: a small animal living just above the sidebar footer icons.
//   Nothing running   — long naps; now and then it wakes, yawns, stretches,
//                       wanders a little and settles back down.
//   Threads working   — busy: walks to random spots, sits, looks around,
//                       sniffs, hops, chases its tail, stretches, grooms.
//   A thread needs you — trots to the middle and sits up with "!" (click to go there).
//   A thread finished — happy hops and a heart; after a long one, zoomies.
//   A thread failed   — sits and tilts her head with a "?".
//   A long-running thread — she fetches a ball and drops it for you; click
//                       the ball (or her) to throw it and she'll chase it.
//   Click it any other time for a little love.
import { useEffect, useMemo, useRef, useState } from "react";
import type { CSSProperties, ReactNode } from "react";
import { createPortal } from "react-dom";
import { experimental_useSidebarThreads, useBbNavigate, useRealtime } from "@get-bb/plugin-sdk/app";
import type { DeskPet } from "./store";
import { OUTLINE_ID, outlineFilter, stevieParts } from "./stevie";

type Mood = "napping" | "pacing" | "alert" | "happy" | "confused" | "zoomies";
type Action = "sleep" | "yawn" | "walk" | "sit" | "look" | "sniff" | "hop" | "spin" | "stretch" | "groom" | "alert" | "happy" | "love" | "tossed" | "dizzy" | "tilt" | "zoom" | "play";
/** The ball: on the floor at x, or in her mouth. */
interface Ball {
  x: number;
  held: boolean;
  flying: boolean;
}
/** A finished turn this long earns zoomies. */
const ZOOMIES_AFTER_MS = 3 * 60_000;
/** A thread working this long and she goes to get her ball. */
const BALL_AFTER_MS = 5 * 60_000;
/** The footer jumped under the pet (a panel opened or closed): how far, and which way. */
interface Toss {
  id: number;
  delta: number; // px the pet was below (+) or above (−) its new spot
}
const BUSY = new Set(["starting", "active", "stopping"]);
const PET_W = 36;

// ------------------------------------------------------------ sprites
// Side view, facing right, in a 36×26 box. `.bbc-legs-*` groups animate
// while walking; `.bbc-eye-open` / `.bbc-eye-shut` swap when napping.

function Eyes({ x, y }: { x: number; y: number }) {
  return (
    <>
      <circle className="bbc-eye-open" cx={x} cy={y} r="0.95" fill="#2b2622" />
      <path className="bbc-eye-shut" style={{ display: "none" }} d={`M${x - 1.2} ${y + 0.2}q1.2 1 2.4 0`} stroke="#2b2622" strokeWidth="0.8" fill="none" strokeLinecap="round" />
    </>
  );
}

function Legs({ color, xs, y, h }: { color: string; xs: [number, number, number, number]; y: number; h: number }) {
  const leg = (x: number) => <rect x={x} y={y} width="2.6" height={h} rx="1.3" fill={color} />;
  return (
    <>
      <g className="bbc-legs-a">{leg(xs[0])}{leg(xs[2])}</g>
      <g className="bbc-legs-b">{leg(xs[1])}{leg(xs[3])}</g>
    </>
  );
}

function Cat() {
  const fur = "#e7a35f";
  const dark = "#c57a3c";
  return (
    <>
      <path className="bbc-tail" d="M8 15.5C3.5 14 2.5 8.5 5.5 6.2" stroke={fur} strokeWidth="2.6" fill="none" strokeLinecap="round" />
      <Legs color={dark} xs={[9.2, 12.4, 20, 23]} y={17.5} h={6} />
      <ellipse cx="16.5" cy="15.5" rx="9.5" ry="5.4" fill={fur} />
      <path d="M13 10.6q1 2.2 0 4M16.5 10.2q1 2.4 0 4.4M20 10.6q1 2.2 0 4" stroke={dark} strokeWidth="1.1" fill="none" strokeLinecap="round" />
      <path d="M22.3 8 23 1.9 26.3 5.6Z M26.8 5.4 29.6 1.9 30.2 7.6Z" fill={fur} />
      <path d="M23.3 6.4 23.6 3.6 25.2 5.4Z M27.6 5.2 29.1 3.4 29.4 6.3Z" fill="#f4b6a6" />
      <circle cx="26.5" cy="10" r="5" fill={fur} />
      <Eyes x={28.2} y={9.4} />
      <path d="M31 11.2l.9-.4-.1.9Z" fill="#e58a8a" />
      <path d="M30.6 12.2h3.2M30.6 12.9l2.9.9" stroke="#8a6a52" strokeWidth="0.4" strokeLinecap="round" />
    </>
  );
}

/** Stevie, a golden husky mix (lib/stevie.ts). */
function Dog() {
  return <g dangerouslySetInnerHTML={{ __html: stevieParts("stand") }} />;
}

function Bunny() {
  const fur = "#d8d2ca";
  const dark = "#b5ada3";
  return (
    <>
      <circle cx="7" cy="14.2" r="2.7" fill="#f7f4ef" />
      <Legs color={dark} xs={[10.5, 13, 20.5, 22.8]} y={18.6} h={4.6} />
      <ellipse cx="16" cy="16" rx="9" ry="6" fill={fur} />
      <ellipse className="bbc-ear" cx="23" cy="3.9" rx="1.6" ry="4.6" fill={fur} transform="rotate(-12 23 3.9)" />
      <ellipse className="bbc-ear" cx="25.8" cy="3.7" rx="1.6" ry="4.6" fill={fur} transform="rotate(8 25.8 3.7)" />
      <ellipse cx="25.8" cy="3.9" rx="0.7" ry="3.2" fill="#efb9b4" transform="rotate(8 25.8 3.9)" />
      <circle cx="25.2" cy="11.2" r="4.6" fill={fur} />
      <Eyes x={26.8} y={10.4} />
      <path d="M29.4 12l.8-.3v.8Z" fill="#e59a9a" />
    </>
  );
}

const SPRITES: Record<Exclude<DeskPet, "off">, () => ReactNode> = { cat: Cat, dog: Dog, bunny: Bunny };


// ------------------------------------------------------------ styles

const CSS = `
.bbc-pet-shelf { position: fixed; height: 30px; pointer-events: none; z-index: 15; }
.bbc-pet { position: absolute; bottom: 1px; width: 36px; height: 26px; pointer-events: auto; cursor: pointer; background: none; border: 0; padding: 0; }
.bbc-pet svg { display: block; width: 36px; height: 26px; overflow: visible; }
.bbc-pet-shadow { fill: #000; opacity: .14; }
html.dark .bbc-pet-shadow { opacity: .32; }
.bbc-pet:is([data-action="tossed"]) .bbc-pet-shadow { opacity: 0; }
.bbc-pet-face { transition: transform 140ms ease; }
.bbc-pet-body { transform-origin: 50% 100%; }

/* eyes shut, legs tucked */
.bbc-pet:is([data-action="sleep"], [data-action="yawn"]) .bbc-eye-open { display: none; }
.bbc-pet:is([data-action="sleep"], [data-action="yawn"]) .bbc-eye-shut { display: inline !important; }
.bbc-pet[data-action="sleep"] :is(.bbc-legs-a, .bbc-legs-b) { display: none; }

/* sleep: lie down and breathe, Zzz */
.bbc-pet[data-action="sleep"] .bbc-pet-body { animation: bbc-breathe 3.2s ease-in-out infinite; }
@keyframes bbc-breathe { 0%, 100% { transform: translateY(4px) scaleY(1); } 50% { transform: translateY(4px) scaleY(1.06); } }
.bbc-pet[data-action="sleep"] .bbc-tail { animation: none; }
.bbc-zzz { position: absolute; left: 30px; top: -2px; font: 600 8px/1 ui-rounded, system-ui, sans-serif; color: var(--muted-foreground); opacity: 0; animation: bbc-zzz 3.6s ease-out infinite; }
.bbc-zzz:nth-child(2) { animation-delay: 1.2s; } .bbc-zzz:nth-child(3) { animation-delay: 2.4s; }
@keyframes bbc-zzz { 0% { transform: translate(0, 8px) scale(.6); opacity: 0; } 25% { opacity: .9; } 100% { transform: translate(8px, -6px) scale(1.1); opacity: 0; } }

/* yawn: a slow big stretch upward with eyes shut */
.bbc-pet[data-action="yawn"] .bbc-pet-body { animation: bbc-yawn 1.8s ease-in-out 1; }
@keyframes bbc-yawn { 0%, 100% { transform: scale(1, 1); } 45% { transform: scale(.96, 1.1); } }

/* walk: alternate legs, small bob (bunnies hop) */
.bbc-pet[data-action="walk"] .bbc-legs-a { animation: bbc-step .38s ease-in-out infinite alternate; transform-box: fill-box; transform-origin: 50% 0; }
.bbc-pet[data-action="walk"] .bbc-legs-b { animation: bbc-step .38s ease-in-out infinite alternate-reverse; transform-box: fill-box; transform-origin: 50% 0; }
@keyframes bbc-step { from { transform: rotate(18deg); } to { transform: rotate(-18deg); } }
.bbc-pet[data-action="walk"] .bbc-pet-body { animation: bbc-bob .38s ease-in-out infinite alternate; }
.bbc-pet[data-kind="bunny"][data-action="walk"] .bbc-pet-body { animation: bbc-hop-small .5s ease-in-out infinite; }
@keyframes bbc-bob { from { transform: translateY(0); } to { transform: translateY(-1px); } }
@keyframes bbc-hop-small { 0%, 100% { transform: translateY(0); } 45% { transform: translateY(-4px); } }

/* sit: rear down, front up */
.bbc-pet:is([data-action="sit"], [data-action="alert"], [data-action="groom"]) .bbc-pet-body { transform: translateY(1.5px) rotate(-7deg); }
.bbc-pet:is([data-action="sit"], [data-action="alert"], [data-action="groom"]) .bbc-legs-a { transform: translateY(-2px); }

/* look around: glance back and forth */
.bbc-pet[data-action="look"] .bbc-pet-flip { animation: bbc-look 2.4s steps(1) 1; }
@keyframes bbc-look { 0% { transform: scaleX(1); } 30% { transform: scaleX(-1); } 65% { transform: scaleX(1); } 85% { transform: scaleX(-1); } 100% { transform: scaleX(1); } }

/* sniff: nose to the ground, little nods */
.bbc-pet[data-action="sniff"] .bbc-pet-body { animation: bbc-sniff .32s ease-in-out 7 alternate; }
@keyframes bbc-sniff { from { transform: rotate(5deg) translateY(1px); } to { transform: rotate(9deg) translateY(1.5px); } }

/* hop: two happy jumps */
.bbc-pet:is([data-action="hop"], [data-action="happy"]) .bbc-pet-body { animation: bbc-hop .5s cubic-bezier(.3,.7,.4,1) 4; }
.bbc-pet[data-action="hop"] .bbc-pet-body { animation-iteration-count: 2; }
@keyframes bbc-hop { 0%, 100% { transform: translateY(0) scale(1, 1); } 15% { transform: translateY(0) scale(1.08, .9); } 45% { transform: translateY(-8px) scale(.95, 1.06); } }

/* spin: chase its tail */
.bbc-pet[data-action="spin"] .bbc-pet-flip { animation: bbc-spin .55s linear 3; }
@keyframes bbc-spin { 0% { transform: scaleX(1); } 25% { transform: scaleX(0); } 50% { transform: scaleX(-1); } 75% { transform: scaleX(0); } 100% { transform: scaleX(1); } }
.bbc-pet[data-action="spin"] :is(.bbc-legs-a, .bbc-legs-b) { animation: bbc-step .2s ease-in-out infinite alternate; transform-box: fill-box; transform-origin: 50% 0; }

/* stretch: long low stretch, then shake it off */
.bbc-pet[data-action="stretch"] .bbc-pet-body { animation: bbc-stretch 2.2s ease-in-out 1; }
@keyframes bbc-stretch { 0%, 100% { transform: scale(1, 1); } 35%, 60% { transform: scale(1.16, .84) translateY(1px); } 80% { transform: rotate(-3deg); } 90% { transform: rotate(3deg); } }

/* groom: quick little head bobs while sitting */
.bbc-pet[data-action="groom"] .bbc-pet-body { animation: bbc-groom .22s ease-in-out 10 alternate; }
@keyframes bbc-groom { from { transform: translateY(1.5px) rotate(-7deg); } to { transform: translateY(2.5px) rotate(-3deg); } }

/* alert: ears perk, "!" bubble */
.bbc-pet[data-action="alert"] .bbc-ear { animation: bbc-perk .9s ease-in-out infinite; transform-box: fill-box; transform-origin: 50% 100%; }
@keyframes bbc-perk { 0%, 100% { translate: 0 0; } 50% { translate: 0 -1px; } }
.bbc-bubble { position: absolute; left: 26px; top: -3px; min-width: 12px; height: 12px; padding: 0 3px; border-radius: 6px; background: var(--primary); color: var(--primary-foreground); font: 700 9px/12px system-ui, sans-serif; text-align: center; animation: bbc-bounce 1s ease-in-out infinite; }
@keyframes bbc-bounce { 0%, 100% { transform: translateY(0); } 50% { transform: translateY(-2px); } }

/* love (clicked): wiggle and hearts */
.bbc-pet[data-action="love"] .bbc-pet-body { animation: bbc-wiggle .25s ease-in-out 8 alternate; }
@keyframes bbc-wiggle { from { transform: rotate(-4deg); } to { transform: rotate(4deg); } }
.bbc-heart { position: absolute; left: 22px; top: 0; color: #e5566d; font: 10px/1 system-ui, sans-serif; opacity: 0; animation: bbc-heart 1.3s ease-out 2; }
.bbc-heart:nth-child(2) { left: 10px; animation-delay: .45s; font-size: 8px; }
@keyframes bbc-heart { 0% { transform: translateY(6px) scale(.6); opacity: 0; } 30% { opacity: 1; } 100% { transform: translateY(-10px) scale(1.15); opacity: 0; } }

.bbc-tail { transform-box: fill-box; transform-origin: 100% 100%; animation: bbc-sway 2.4s ease-in-out infinite; }
.bbc-tail-wag { animation-duration: .5s; }
@keyframes bbc-sway { 0%, 100% { transform: rotate(0); } 50% { transform: rotate(-12deg); } }

/* tossed: a panel opened (shoved up, flipped, lands on its top edge) or
   closed (the floor drops away, tumbles down). Starts where the pet was. */
.bbc-pet-toss { transform-origin: 50% 60%; }
.bbc-pet-toss[data-toss="up"] { animation: bbc-toss-up 1.15s both; }
.bbc-pet-toss[data-toss="down"] { animation: bbc-toss-down 1.05s both; }
@keyframes bbc-toss-up {
  0% { transform: translateY(var(--bbc-from)) rotate(0) scale(1, 1); animation-timing-function: ease-out; }
  7% { transform: translateY(var(--bbc-from)) rotate(0) scale(1.28, .68); animation-timing-function: cubic-bezier(.2, .75, .35, 1); }
  48% { transform: translateY(-40px) rotate(-250deg) scale(.95, 1.08); animation-timing-function: ease-in-out; }
  58% { transform: translateY(-44px) rotate(-300deg) scale(1, 1); animation-timing-function: cubic-bezier(.55, 0, .9, .45); }
  80% { transform: translateY(0) rotate(-360deg) scale(1, 1); animation-timing-function: ease-out; }
  86% { transform: translateY(0) rotate(-360deg) scale(1.32, .64); animation-timing-function: ease-out; }
  93% { transform: translateY(-5px) rotate(-360deg) scale(.94, 1.08); animation-timing-function: ease-in; }
  100% { transform: translateY(0) rotate(-360deg) scale(1, 1); }
}
@keyframes bbc-toss-down {
  0% { transform: translateY(var(--bbc-from)) rotate(0); animation-timing-function: ease-out; }
  14%, 24% { transform: translateY(calc(var(--bbc-from) - 9px)) rotate(14deg) scale(.95, 1.08); animation-timing-function: cubic-bezier(.55, 0, .9, .45); }
  76% { transform: translateY(0) rotate(360deg) scale(1, 1); animation-timing-function: ease-out; }
  84% { transform: translateY(0) rotate(360deg) scale(1.3, .66); animation-timing-function: ease-out; }
  92% { transform: translateY(-4px) rotate(360deg) scale(.95, 1.07); animation-timing-function: ease-in; }
  100% { transform: translateY(0) rotate(360deg) scale(1, 1); }
}
.bbc-pet:is([data-action="tossed"], [data-action="dizzy"]) .bbc-eye-open { display: none; }
.bbc-pet:is([data-action="tossed"], [data-action="dizzy"]) .bbc-eye-shut { display: inline !important; }
.bbc-pet[data-action="tossed"] .bbc-legs-a { transform: rotate(28deg); transform-box: fill-box; transform-origin: 50% 0; }
.bbc-pet[data-action="tossed"] .bbc-legs-b { transform: rotate(-28deg); transform-box: fill-box; transform-origin: 50% 0; }
.bbc-pet[data-action="tossed"] .bbc-tail { animation: bbc-sway .18s ease-in-out infinite; }

/* riding: squashed against the panel edge as it pushes up */
.bbc-pet-shelf[data-riding] .bbc-pet-toss { transform: scale(1.22, .72); transform-origin: 50% 100%; transition: transform 90ms ease-out; }
.bbc-pet-shelf[data-riding] .bbc-eye-open { display: none; }
.bbc-pet-shelf[data-riding] .bbc-eye-shut { display: inline !important; }

/* dizzy: sits where it landed, swaying, with stars circling its head */
.bbc-pet[data-action="dizzy"] .bbc-pet-body { animation: bbc-woozy .8s ease-in-out infinite alternate; }
@keyframes bbc-woozy { from { transform: translateY(1.5px) rotate(-9deg); } to { transform: translateY(1.5px) rotate(-3deg) translateX(1px); } }
.bbc-dizzy { position: absolute; left: 17px; top: -9px; width: 20px; height: 8px; transform: scaleY(.45); pointer-events: none; }
.bbc-dizzy-spin { position: absolute; inset: 0; animation: bbc-orbit .9s linear infinite; }
.bbc-dizzy-spin span { position: absolute; left: 50%; top: 50%; margin: -5px 0 0 -4px; font: 9px/1 system-ui, sans-serif; color: #f0b429; text-shadow: 0 0 2px rgb(0 0 0 / .25); }
.bbc-dizzy-spin span:nth-child(1) { transform: rotate(0deg) translateX(10px) rotate(0deg); }
.bbc-dizzy-spin span:nth-child(2) { transform: rotate(120deg) translateX(10px) rotate(-120deg); }
.bbc-dizzy-spin span:nth-child(3) { transform: rotate(240deg) translateX(10px) rotate(-240deg); }
@keyframes bbc-orbit { to { transform: rotate(360deg); } }


/* tilt: a failed thread. Sits, head cocked one way then the other, "?" */
.bbc-pet[data-action="tilt"] .bbc-pet-body { animation: bbc-tilt 2.2s ease-in-out infinite; transform-origin: 70% 60%; transform-box: view-box; }
.bbc-pet[data-action="tilt"] .bbc-legs-a { transform: translateY(-2px); }
.bbc-pet[data-action="tilt"] .bbc-ear { animation: bbc-perk 1.1s ease-in-out infinite; transform-box: fill-box; transform-origin: 50% 100%; }
@keyframes bbc-tilt {
  0%, 100% { transform: translateY(1.5px) rotate(-7deg); }
  15%, 42% { transform: translateY(1.5px) rotate(-17deg); }
  58%, 85% { transform: translateY(1.5px) rotate(3deg); }
}
.bbc-bubble-q { background: var(--muted, #ece7df); color: var(--foreground, #222); box-shadow: 0 0 0 1px color-mix(in srgb, currentColor 18%, transparent); }

/* zoom: full gallop, leaning in, tail going wild */
.bbc-pet[data-action="zoom"] .bbc-legs-a { animation: bbc-gallop .16s linear infinite alternate; transform-box: fill-box; transform-origin: 50% 0; }
.bbc-pet[data-action="zoom"] .bbc-legs-b { animation: bbc-gallop .16s linear infinite alternate-reverse; transform-box: fill-box; transform-origin: 50% 0; }
@keyframes bbc-gallop { from { transform: rotate(38deg); } to { transform: rotate(-42deg); } }
.bbc-pet[data-action="zoom"] .bbc-pet-body { animation: bbc-lope .16s ease-in-out infinite alternate; transform-origin: 50% 100%; }
@keyframes bbc-lope { from { transform: translateY(0) rotate(4deg) scale(1.06, .95); } to { transform: translateY(-2.5px) rotate(-2deg) scale(.97, 1.03); } }
.bbc-pet:is([data-action="zoom"], [data-action="play"], [data-action="happy"]) .bbc-tail { animation: bbc-sway .18s ease-in-out infinite; }

/* play: play bow over the ball, butt up, tail wagging */
.bbc-pet[data-action="play"] .bbc-pet-body { animation: bbc-bow 1.4s ease-in-out infinite; transform-origin: 30% 100%; }
@keyframes bbc-bow { 0%, 100% { transform: rotate(9deg) translateY(1px); } 50% { transform: rotate(6deg) translateY(.5px); } 70% { transform: rotate(10deg) translateY(1.5px); } }

/* the ball on the floor */
.bbc-ball { position: absolute; bottom: 1px; width: 8px; height: 8px; padding: 0; border: 0; background: none; pointer-events: auto; cursor: pointer; transition: left 0ms; }
.bbc-ball[data-flying] { transition: left 700ms cubic-bezier(.25,.6,.45,1); }
.bbc-ball-arc { display: block; }
.bbc-ball[data-flying] .bbc-ball-arc { animation: bbc-ball-arc 700ms both; }
.bbc-ball svg { display: block; }
.bbc-ball[data-flying] svg { animation: bbc-ball-roll 700ms linear both; }
.bbc-ball:hover .bbc-ball-arc { transform: translateY(-1px); }
@keyframes bbc-ball-arc {
  0% { transform: translateY(0); animation-timing-function: cubic-bezier(.2,.7,.4,1); }
  45% { transform: translateY(-30px); animation-timing-function: cubic-bezier(.6,0,.85,.4); }
  78% { transform: translateY(0); animation-timing-function: ease-out; }
  88% { transform: translateY(-5px); animation-timing-function: ease-in; }
  100% { transform: translateY(0); }
}
@keyframes bbc-ball-roll { to { transform: rotate(540deg); } }

@media (prefers-reduced-motion: reduce) {
  .bbc-pet, .bbc-pet *, .bbc-ball, .bbc-ball * { animation: none !important; transition: none !important; }
}
`;

// ------------------------------------------------------------ placement

/**
 * The surface the pet stands on: the top edge of an open footer panel or menu
 * (Customize, Provider usage, the "…" menu — they float above the icons), or
 * the sidebar footer itself. Null while the sidebar is hidden. When the floor
 * changes (a panel opens or closes) the new spot is reported once the panel
 * has finished animating in, with a `toss` so the pet gets flung onto it.
 */
interface Floor {
  rect: DOMRect;
  source: string; // "footer" or "panel:<id>"
}

function readFloor(): Floor | null {
  const footer = document.querySelector<HTMLElement>('[data-testid="sidebar-footer-body"]');
  const fr = footer?.getBoundingClientRect();
  if (!footer || !fr || fr.width < 80 || getComputedStyle(footer).visibility === "hidden") return null;
  const trigger = footer.querySelector<HTMLElement>('[aria-expanded="true"][aria-controls]');
  const id = trigger?.getAttribute("aria-controls");
  const panel = id ? document.getElementById(id) : null;
  if (panel) {
    const pr = panel.getBoundingClientRect();
    if (pr.width > 80 && pr.height > 20 && pr.top < fr.top) return { rect: pr, source: `panel:${id}` };
  }
  return { rect: fr, source: "footer" };
}

const sameRect = (a: DOMRect, b: DOMRect) => a.left === b.left && a.top === b.top && a.width === b.width;

interface FloorState {
  floor: Floor | null;
  toss: Toss | null;
  riding: boolean; // being pushed up by a panel that's still opening
}

function useFloor(): FloorState {
  const [state, setState] = useState<FloorState>({ floor: null, toss: null, riding: false });
  useEffect(() => {
    let frame = 0;
    let ride = 0;
    let committed: Floor | null = null;
    let riding = false;
    let tossId = 0;
    const commit = (next: Floor | null, toss: Toss | null) => {
      committed = next;
      riding = false;
      setState({ floor: next, toss, riding: false });
    };

    // A panel is opening: stick to its top edge every frame while it grows,
    // then (once it stops moving) let the momentum fling the pet up.
    const startRide = () => {
      riding = true;
      const started = performance.now();
      let last: Floor | null = null;
      let still = 0;
      const step = () => {
        ride = 0;
        const now = readFloor();
        if (!now || now.source === "footer") {
          // closed again before it finished opening
          const from = last ?? committed;
          return commit(now, now && from ? { id: ++tossId, delta: from.rect.top - now.rect.top } : null);
        }
        still = last && last.source === now.source && sameRect(last.rect, now.rect) ? still + 1 : 0;
        last = now;
        if (still >= 3 || performance.now() - started > 900) return commit(now, { id: ++tossId, delta: 0 });
        setState({ floor: now, toss: null, riding: true });
        ride = window.requestAnimationFrame(step);
      };
      step();
    };

    const measure = () => {
      frame = 0;
      if (riding) return;
      const now = readFloor();
      const c = committed;
      if (!now || !c) {
        if (now !== c) commit(now, null);
        return;
      }
      if (now.source === c.source && sameRect(now.rect, c.rect)) return;
      if (now.source !== c.source && now.source !== "footer") return startRide(); // opened (or switched) a panel
      const delta = c.rect.top - now.rect.top;
      // Closed a panel (or it jumped): fall from where it stood, right away.
      if (now.source !== c.source || Math.abs(delta) >= 24) return commit(now, { id: ++tossId, delta });
      commit(now, null); // sidebar slid or resized: just follow
    };
    const schedule = () => {
      if (frame === 0) frame = window.requestAnimationFrame(measure);
    };
    const observer = new MutationObserver(schedule);
    observer.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ["data-state", "aria-expanded", "class", "style"] });
    window.addEventListener("resize", schedule);
    const poll = window.setInterval(schedule, 500); // catches slides and panel resizes
    measure();
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", schedule);
      window.clearInterval(poll);
      if (frame !== 0) window.cancelAnimationFrame(frame);
      if (ride !== 0) window.cancelAnimationFrame(ride);
    };
  }, []);
  return state;
}

// ------------------------------------------------------------ mood

function useMood() {
  const { threads } = experimental_useSidebarThreads();
  const [happyAt, setHappyAt] = useState(0);
  const [confusedAt, setConfusedAt] = useState(0);
  const [zoomAt, setZoomAt] = useState(0);
  const [, tick] = useState(0);
  // When each thread's current turn started (server record, else first seen busy).
  const started = useRef<Record<string, number>>({});
  const later = (ms: number) => window.setTimeout(() => tick((n) => n + 1), ms);

  useRealtime("thread-done", (payload) => {
    const p = payload as { isChild?: boolean; outcome?: string } | null;
    if (!p || p.isChild) return;
    if (p.outcome === "failed") {
      setConfusedAt(Date.now());
      later(4600);
    } else if (p.outcome === "completed") {
      setHappyAt(Date.now());
      later(3600);
    }
  });
  useRealtime("turn", (payload) => {
    const p = payload as { threadId?: string; startedAt?: number; endedAt?: number | null; outcome?: string } | null;
    if (!p?.threadId || typeof p.startedAt !== "number") return;
    if (p.outcome === "running") {
      started.current[p.threadId] = p.startedAt;
      return;
    }
    delete started.current[p.threadId];
    const isChild = threads.find((t) => t.id === p.threadId)?.parentThreadId != null;
    if (p.outcome === "completed" && !isChild && p.endedAt && p.endedAt - p.startedAt >= ZOOMIES_AFTER_MS) {
      setZoomAt(Date.now());
      later(6600);
    }
  });

  const visible = threads.filter((t) => !t.isArchived && !t.isHidden);
  const working = visible.filter((t) => BUSY.has(t.status));
  const now = Date.now();
  for (const t of working) started.current[t.id] ??= now;
  const longRun = working.some((t) => now - (started.current[t.id] ?? now) >= BALL_AFTER_MS);

  // Re-check for a long run every half minute while something works.
  const anyWorking = working.length > 0;
  useEffect(() => {
    if (!anyWorking) return;
    const id = window.setInterval(() => tick((n) => n + 1), 30_000);
    return () => window.clearInterval(id);
  }, [anyWorking]);

  const happy = now - happyAt < 3500;
  const confused = now - confusedAt < 4500;
  const zoomies = now - zoomAt < 6500;
  return useMemo(() => {
    const waiting = visible.find((t) => t.hasPendingInteraction) ?? null;
    const mood: Mood = waiting
      ? "alert"
      : confused
        ? "confused"
        : zoomies
          ? "zoomies"
          : happy
            ? "happy"
            : working.length > 0
              ? "pacing"
              : "napping";
    return { mood, waiting, working, longRun };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [threads, happy, confused, zoomies, longRun]);
}

// ------------------------------------------------------------ behavior

const rand = (min: number, max: number) => min + Math.random() * (max - min);

function pick<T>(weighted: [T, number][]): T {
  const total = weighted.reduce((a, [, w]) => a + w, 0);
  let r = Math.random() * total;
  for (const [item, w] of weighted) if ((r -= w) <= 0) return item;
  return weighted[0]![0];
}

interface State {
  x: number;
  facing: 1 | -1;
  action: Action;
  walkMs: number;
}

/** How long each in-place action lasts (ms). */
const DURATION: Partial<Record<Action, () => number>> = {
  yawn: () => 1900,
  sit: () => rand(2500, 5000),
  look: () => 2500,
  sniff: () => 2300,
  hop: () => 1100,
  spin: () => 1700,
  stretch: () => 2300,
  groom: () => 2300,
  love: () => 2200,
  tossed: () => 1150,
  dizzy: () => 1700,
  tilt: () => 4400,
  play: () => rand(6000, 9000),
};

function useBehavior(kind: Exclude<DeskPet, "off">, mood: Mood, width: number, toss: Toss | null, longRun: boolean) {
  const [state, setState] = useState<State>({ x: 12, facing: 1, action: "sleep", walkMs: 0 });
  const ref = useRef(state);
  ref.current = state;
  const [ball, setBallState] = useState<Ball | null>(null);
  const ballRef = useRef(ball);
  ballRef.current = ball;
  const setBall = (b: Ball | null) => {
    ballRef.current = b;
    setBallState(b);
  };
  const [throwAt, setThrowAt] = useState(0);
  const [loveAt, setLoveAt] = useState(0);
  const [resumeAt, setResumeAt] = useState(0);
  const handledToss = useRef(0);
  const reduced = typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  useEffect(() => {
    let timer = 0;
    let cancelled = false;
    const max = Math.max(0, width - PET_W);
    const set = (next: Partial<State>) => setState((s) => ({ ...s, walkMs: 0, ...next }));
    const after = (ms: number, fn: () => void) => {
      timer = window.setTimeout(() => !cancelled && fn(), ms);
    };
    const walkTo = (x: number, then: () => void, speed = 30, gait: Action = speed >= 100 ? "zoom" : "walk") => {
      const from = ref.current.x;
      const to = Math.min(max, Math.max(0, x));
      const ms = (Math.abs(to - from) / speed) * 1000;
      if (ms < 150) return then();
      set({ action: gait, x: to, facing: to >= from ? 1 : -1, walkMs: ms });
      after(ms + 60, then);
    };
    const randomSpot = () => {
      const from = ref.current.x;
      let to = rand(0, max);
      if (Math.abs(to - from) < 40) to = from + (from > max / 2 ? -1 : 1) * rand(40, 90);
      return to;
    };
    const doAction = (action: Action, then: () => void) => {
      set({ action });
      after(DURATION[action]?.() ?? 2000, then);
    };

    if (reduced) {
      set({ action: mood === "napping" ? "sleep" : mood === "alert" ? "alert" : mood === "confused" ? "tilt" : "sit" });
      return;
    }

    const stop = () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
    const center = () => max / 2 + rand(-24, 24);
    /** Pick the ball up where it lies, carry it to `to`, drop it in front, play bow. */
    const fetchBall = (to: number, then: () => void, speed: number) => {
      const b = ballRef.current;
      if (!b) return then();
      const at = Math.min(max, Math.max(0, b.x - 26 + (b.x > ref.current.x ? 0 : 20)));
      walkTo(at, () => {
        setBall({ x: b.x, held: true, flying: false });
        walkTo(to, () => {
          const f = ref.current.facing;
          const x = Math.min(max + 28, Math.max(0, ref.current.x + (f > 0 ? 36 : -10)));
          setBall({ x, held: false, flying: false });
          set({ facing: f });
          doAction("play", then);
        }, 42);
      }, speed);
    };

    if (throwAt && Date.now() - throwAt < 400 && ballRef.current && !ballRef.current.held) {
      // Thrown: watch it fly for a beat, then dash after it and bring it back.
      set({ action: "sit" });
      after(380, () => {
        set({ action: "zoom" });
        fetchBall(center(), () => setResumeAt(Date.now()), 120);
      });
      return stop;
    }

    if (toss && toss.id !== handledToss.current) {
      // Flung onto the new edge: tumble, then sit there dazed for a moment.
      handledToss.current = toss.id;
      doAction("tossed", () => doAction("dizzy", () => setResumeAt(Date.now())));
      return () => {
        cancelled = true;
        window.clearTimeout(timer);
      };
    }

    if (Date.now() - loveAt < 2300) {
      doAction("love", () => setLoveAt(0));
      return () => {
        cancelled = true;
        window.clearTimeout(timer);
      };
    }

    // Interrupted mid-carry: drop it where she stands.
    if (ballRef.current?.held) {
      const f = ref.current.facing;
      setBall({ x: Math.min(max + 28, Math.max(0, ref.current.x + (f > 0 ? 36 : -10))), held: false, flying: false });
    }
    // Ball goes away when the long run is over (she takes it with her).
    if (!longRun && mood !== "pacing" && ballRef.current && !ballRef.current.flying) setBall(null);

    if (mood === "alert") {
      walkTo(max / 2, () => set({ action: "alert", facing: 1 }), 60);
    } else if (mood === "confused") {
      // Something broke: stop, sit, and tilt her head at it.
      set({ action: "tilt" });
    } else if (mood === "zoomies") {
      // A big task finished: tear back and forth across the shelf.
      const legs = [max, 0, max * 0.8, max * 0.1, max / 2];
      const run = (i: number) => {
        if (i >= legs.length) return doAction("hop", () => set({ action: "happy" }));
        walkTo(legs[i]!, () => run(i + 1), 150);
      };
      run(0);
    } else if (mood === "happy") {
      set({ action: "happy" });
    } else if (mood === "pacing") {
      const busy: [Action, number][] = [
        ["walk", 42],
        ["sit", 12],
        ["look", 10],
        ["sniff", 9],
        ["hop", 7],
        ["spin", 5],
        ["stretch", 6],
        ["groom", kind === "dog" ? 2 : 8],
      ];
      const bringBall = () => {
        // From whichever end is farther, so the trip is visible.
        const from = ref.current.x > max / 2 ? 0 : max;
        setBall({ x: from + (from === 0 ? 2 : 26), held: false, flying: false });
        walkTo(from, () => fetchBall(center(), loop, 40), 34);
      };
      const loop = () => {
        if (longRun && kind === "dog" && !ballRef.current && Math.random() < 0.35) return bringBall();
        if (ballRef.current && !ballRef.current.held && Math.random() < 0.18) return doAction("play", loop);
        const next = pick(busy);
        if (next === "walk") walkTo(randomSpot(), loop, rand(26, 40));
        else doAction(next, loop);
      };
      // waking up into work: stretch first if it was asleep
      if (ref.current.action === "sleep") doAction("stretch", loop);
      else loop();
    } else {
      // nothing running: nap, and now and then wake for a short wander
      const nap = () => {
        set({ action: "sleep" });
        after(rand(25000, 50000), wake);
      };
      const wake = () =>
        doAction("yawn", () =>
          doAction("stretch", () =>
            walkTo(randomSpot(), () =>
              doAction(pick<Action>([["sit", 3], ["groom", kind === "dog" ? 1 : 3], ["look", 2], ["sniff", 2]]), () =>
                Math.random() < 0.4 ? walkTo(randomSpot(), () => doAction("sit", nap), 24) : doAction("sit", nap),
              ),
              24,
            ),
          ),
        );
      if (ref.current.action === "sleep") nap();
      else doAction("sit", nap);
    }

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mood, width, kind, loveAt, reduced, toss, resumeAt, throwAt, longRun]);

  const throwBall = () => {
    const max = Math.max(0, width - PET_W);
    const b = ballRef.current;
    if (!b || b.held) return false;
    // Throw it far from where she is.
    const here = ref.current.x;
    const to = here > max / 2 ? rand(0, max * 0.25) : rand(max * 0.75, max + 24);
    setBall({ x: to, held: false, flying: true });
    window.setTimeout(() => {
      const cur = ballRef.current;
      if (cur?.flying) setBall({ ...cur, flying: false });
    }, 720);
    setThrowAt(Date.now());
    return true;
  };

  // keep it on the shelf if the sidebar narrows
  const x = Math.min(state.x, Math.max(0, width - PET_W));
  return { state: { ...state, x }, ball, love: () => setLoveAt(Date.now()), throwBall };
}

// ------------------------------------------------------------ pet

function Pet({ kind, width, toss }: { kind: Exclude<DeskPet, "off">; width: number; toss: Toss | null }) {
  const { mood, waiting, working, longRun } = useMood();
  const { state, ball, love, throwBall } = useBehavior(kind, mood, width, toss, longRun);
  const navigate = useBbNavigate();
  const Sprite = SPRITES[kind];
  const name = kind === "cat" ? "Cat" : kind === "dog" ? "Stevie" : "Bunny";
  const title =
    mood === "alert" && waiting
      ? `Needs you: ${waiting.displayTitle} (click to open)`
      : mood === "happy" || mood === "zoomies"
        ? "A thread just finished!"
        : mood === "confused"
          ? "Something went wrong in a thread"
          : ball && !ball.held && kind === "dog"
            ? "Stevie wants to play (click to throw the ball)"
        : mood === "pacing"
          ? `${working.length} thread${working.length === 1 ? "" : "s"} working`
          : "Napping, nothing running";

  const style: CSSProperties = {
    left: state.x,
    transition: state.walkMs > 0 ? `left ${state.walkMs}ms linear` : "left 0ms",
  };

  return (
    <>
    {ball && !ball.held ? (
      <button
        type="button"
        className="bbc-ball"
        data-flying={ball.flying || undefined}
        style={{ left: ball.x }}
        aria-label="Throw the ball"
        title="Throw the ball"
        onClick={() => throwBall()}
      >
        <span className="bbc-ball-arc">
          <svg viewBox="0 0 8 8" width="8" height="8" aria-hidden="true">
            <BallShape cx={4} cy={4} r={3.4} kind={kind} />
          </svg>
        </span>
      </button>
    ) : null}
    <button
      type="button"
      className="bbc-pet"
      data-kind={kind}
      data-action={state.action}
      style={style}
      title={title}
      aria-label={`${name}: ${title}`}
      onClick={() => (waiting ? navigate.toThread(waiting.id) : throwBall() || love())}
    >
      <div
        key={toss?.id ?? 0}
        className="bbc-pet-toss"
        data-toss={toss ? (toss.delta >= 0 ? "up" : "down") : undefined}
        style={toss ? ({ ["--bbc-from" as string]: `${toss.delta}px` } as CSSProperties) : undefined}
      >
        <div className="bbc-pet-face" style={{ transform: `scaleX(${state.facing})` }}>
          <div className="bbc-pet-flip">
            <svg viewBox="0 0 36 26" aria-hidden="true">
              <defs dangerouslySetInnerHTML={{ __html: outlineFilter() }} />
              <ellipse className="bbc-pet-shadow" cx="17" cy="25.2" rx="11" ry="1.3" />
              <g className="bbc-pet-body" filter={`url(#${OUTLINE_ID})`}>
                <Sprite />
                {ball?.held ? <BallShape cx={33.4} cy={12.6} r={2.3} kind={kind} /> : null}
              </g>
            </svg>
          </div>
        </div>
      </div>
      {state.action === "dizzy" ? (
        <span aria-hidden="true" className="bbc-dizzy">
          <span className="bbc-dizzy-spin">
            <span>✦</span>
            <span>✦</span>
            <span>✦</span>
          </span>
        </span>
      ) : null}
      {state.action === "sleep" ? (
        <span aria-hidden="true">
          <span className="bbc-zzz">z</span>
          <span className="bbc-zzz">z</span>
          <span className="bbc-zzz">Z</span>
        </span>
      ) : null}
      {state.action === "alert" ? <span aria-hidden="true" className="bbc-bubble">!</span> : null}
      {state.action === "tilt" ? <span aria-hidden="true" className="bbc-bubble bbc-bubble-q">?</span> : null}
      {state.action === "happy" || state.action === "love" ? (
        <span aria-hidden="true">
          <span className="bbc-heart">♥</span>
          <span className="bbc-heart">♥</span>
        </span>
      ) : null}
    </button>
    </>
  );
}

function BallShape({ cx, cy, r, kind }: { cx: number; cy: number; r: number; kind: Exclude<DeskPet, "off"> }) {
  const fill = kind === "dog" ? "#cfe24a" : kind === "cat" ? "#e98aa6" : "#f2a65a";
  const seam = kind === "dog" ? "#f7fbe4" : "#ffffff";
  return (
    <g>
      <circle cx={cx} cy={cy} r={r} fill={fill} stroke="rgb(0 0 0 / .22)" strokeWidth={r * 0.14} />
      <path
        d={`M${cx - r * 0.75} ${cy - r * 0.55} Q${cx} ${cy + r * 0.2} ${cx + r * 0.75} ${cy - r * 0.55} M${cx - r * 0.75} ${cy + r * 0.6} Q${cx} ${cy - 0.05} ${cx + r * 0.75} ${cy + r * 0.6}`}
        fill="none"
        stroke={seam}
        strokeWidth={r * 0.2}
        strokeLinecap="round"
      />
    </g>
  );
}

/** Mounted once per window (app overlay). */
export function DeskPetOverlay({ kind }: { kind: DeskPet }) {
  const { floor, toss, riding } = useFloor();
  if (kind === "off" || !floor) return null;
  const { rect } = floor;
  const onPanel = floor.source !== "footer";
  const inset = onPanel ? 14 : 10;
  const width = rect.width - inset * 2;
  return createPortal(
    <div
      className="bbc-pet-shelf"
      // On a panel it must sit above the panel's layer; otherwise stay low.
      style={{ left: rect.left + inset, top: rect.top - 28, width, zIndex: onPanel ? 60 : 15 }}
      data-riding={riding ? "" : undefined}
      aria-live="off"
    >
      <style>{CSS}</style>
      <Pet kind={kind} width={width} toss={toss} />
    </div>,
    document.body,
  );
}

/** Small static portrait for the settings panel. */
export function PetPortrait({ kind }: { kind: Exclude<DeskPet, "off"> }) {
  const Sprite = SPRITES[kind];
  return (
    <svg viewBox="0 0 36 26" width="27" height="20" aria-hidden="true">
      <defs dangerouslySetInnerHTML={{ __html: outlineFilter("bbc-portrait-outline") }} />
      <g filter="url(#bbc-portrait-outline)">
        <Sprite />
      </g>
    </svg>
  );
}
