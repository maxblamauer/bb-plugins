// Chimes synthesized with Web Audio: no sound files to ship or load.

export interface Chime {
  id: string;
  label: string;
}

export const CHIMES: Chime[] = [
  { id: "glass", label: "Glass" },
  { id: "bell", label: "Soft bell" },
  { id: "marimba", label: "Marimba" },
  { id: "rise", label: "Rise" },
  { id: "pop", label: "Pop" },
  { id: "droplet", label: "Droplet" },
];

let context: AudioContext | null = null;

function audio(): AudioContext | null {
  if (typeof window === "undefined" || typeof window.AudioContext !== "function") return null;
  context ??= new window.AudioContext();
  if (context.state === "suspended") void context.resume();
  return context;
}

interface Note {
  freq: number;
  at: number; // seconds after start
  dur: number; // decay time
  type?: OscillatorType;
  gain?: number; // relative loudness
  glideTo?: number; // pitch to slide to over the note
  partials?: number[]; // extra harmonics as frequency multipliers
}

function play(notes: Note[], volume: number) {
  const ctx = audio();
  if (!ctx) return;
  const master = ctx.createGain();
  master.gain.value = Math.max(0, Math.min(1, volume)) * 0.35;
  master.connect(ctx.destination);
  const start = ctx.currentTime + 0.02;
  let end = start;
  for (const note of notes) {
    for (const [i, mult] of [1, ...(note.partials ?? [])].entries()) {
      const osc = ctx.createOscillator();
      const env = ctx.createGain();
      const t0 = start + note.at;
      const peak = (note.gain ?? 1) * (i === 0 ? 1 : 0.25 / i);
      osc.type = note.type ?? "sine";
      osc.frequency.setValueAtTime(note.freq * mult, t0);
      if (note.glideTo) osc.frequency.exponentialRampToValueAtTime(note.glideTo * mult, t0 + note.dur * 0.6);
      env.gain.setValueAtTime(0.0001, t0);
      env.gain.exponentialRampToValueAtTime(peak, t0 + 0.012);
      env.gain.exponentialRampToValueAtTime(0.0001, t0 + note.dur);
      osc.connect(env).connect(master);
      osc.start(t0);
      osc.stop(t0 + note.dur + 0.05);
      end = Math.max(end, t0 + note.dur + 0.1);
    }
  }
  window.setTimeout(() => master.disconnect(), (end - ctx.currentTime) * 1000 + 200);
}

const DONE: Record<string, Note[]> = {
  glass: [
    { freq: 1318.5, at: 0, dur: 0.9, partials: [2.76] },
    { freq: 1975.5, at: 0.11, dur: 1.1, partials: [2.76], gain: 0.8 },
  ],
  bell: [{ freq: 659.3, at: 0, dur: 1.8, partials: [2, 3, 4.2], gain: 0.9 }],
  marimba: [
    { freq: 523.3, at: 0, dur: 0.35, type: "triangle", partials: [4] },
    { freq: 784, at: 0.12, dur: 0.45, type: "triangle", partials: [4] },
  ],
  rise: [
    { freq: 523.3, at: 0, dur: 0.5, gain: 0.7 },
    { freq: 659.3, at: 0.1, dur: 0.5, gain: 0.7 },
    { freq: 784, at: 0.2, dur: 0.9, gain: 0.8 },
  ],
  pop: [{ freq: 880, at: 0, dur: 0.18, glideTo: 440, gain: 1 }],
  droplet: [{ freq: 1200, at: 0, dur: 0.35, glideTo: 2200, gain: 0.8 }],
};

/**
 * Play a chime. A failed thread gets the same chime a fourth lower, a little
 * slower and with notes falling instead of rising, so it's recognizably yours
 * but clearly "something's off".
 */
export function playChime(id: string, volume: number, failed = false) {
  const notes = DONE[id];
  if (!notes) return;
  if (!failed) return play(notes, volume);
  const pitches = notes.map((n) => n.freq).reverse();
  play(
    notes.map((n, i) => ({
      ...n,
      freq: pitches[i] * 0.75,
      glideTo: n.glideTo ? Math.min(n.glideTo, n.freq) * 0.75 * 0.8 : undefined,
      at: n.at * 1.25,
      dur: n.dur * 1.15,
    })),
    volume,
  );
}

/**
 * Several bb windows all receive the same signal; only the first to claim it
 * plays, so one finished thread is one chime.
 */
export function claimChime(key: string): boolean {
  try {
    const slot = "bb-customizer.chime-claim";
    const now = Date.now();
    const previous = JSON.parse(window.localStorage.getItem(slot) ?? "null") as { key: string; at: number } | null;
    if (previous && previous.key === key && now - previous.at < 3000) return false;
    window.localStorage.setItem(slot, JSON.stringify({ key, at: now }));
    return true;
  } catch {
    return true;
  }
}
