// Stevie: a golden husky mix with a cream chest, legs and muzzle, tall pointed
// ears, icy blue eyes, a red collar with a silver tag, and a big curled plume
// of a tail. Drawn once as SVG markup (side view, facing right, 36×26) and
// used by the desk pet (standing) and the "New" divider (galloping).
//
// Class names match the desk pet's animation hooks: .bbc-legs-a/.bbc-legs-b
// step while walking, .bbc-tail wags, .bbc-ear perks, .bbc-eye-open and
// .bbc-eye-shut swap while napping.

const C = {
  coat: "#cd9a5c",
  shade: "#a8743f",
  cream: "#f3e6d0",
  innerEar: "#e2b48e",
  dark: "#2b2622",
  eye: "#86c6e6",
  collar: "#c02f3f",
  tag: "#cfcfcf",
};

const pivot = (x: number, y: number, rotate: number) => (rotate ? ` transform="rotate(${rotate} ${x + 1.2} ${y + 0.8})"` : "");

/** Straight front leg, slightly tapered, with a small forward paw. */
function frontLeg(x: number, y: number, h: number, rotate = 0): string {
  return `<path d="M${x} ${y}h2.3l-.35 ${h - 1}q1 .15 1.05 .75q0 .3-.4.3h-2.1z" fill="${C.cream}"${pivot(x, y, rotate)}/>`;
}

/** Hind leg: thigh, a hock angled back, then down to the paw. */
function hindLeg(x: number, y: number, h: number, rotate = 0): string {
  const k = y + h * 0.64;
  return `<path d="M${x} ${y}L${x + 2.9} ${y}C${x + 2.8} ${y + h * 0.36} ${x + 1.5} ${y + h * 0.52} ${x + 1.3} ${k}L${x + 1.55} ${y + h - 0.6}q1 .15 1.05 .75q0 .3-.4.3h-2.1L${x - 0.3} ${k}C${x - 0.6} ${y + h * 0.4} ${x - 0.3} ${y + h * 0.18} ${x} ${y}z" fill="${C.cream}"${pivot(x, y, rotate)}/>`;
}

export function stevieParts(pose: "stand" | "run"): string {
  const run = pose === "run";
  const top = 15;
  const h = 9.6; // paws on the ground at y ≈ 24.6
  // a = far hind + far front, b = near pair (they alternate when walking)
  const legsA = run ? hindLeg(9.4, top, h, 40) + frontLeg(21, top, h, -44) : hindLeg(9.4, top, h) + frontLeg(21, top, h);
  const legsB = run ? hindLeg(11.8, top, h, 22) + frontLeg(23, top, h, -24) : hindLeg(11.8, top, h) + frontLeg(23, top, h);
  return [
    // plume tail carried up over the back, lighter underneath
    `<g class="bbc-tail bbc-tail-wag">`,
    `<path d="M9.7 11.5C6.3 11.3 3.6 9.3 3.6 6.4C3.6 4.5 4.9 3.5 6.4 3.8C7.6 4.1 7.4 5.5 7.1 6.5C6.9 8 8.1 9.4 10.3 9.9Z" fill="${C.coat}"/>`,
    `<path d="M8.9 10.8C6.5 10.3 4.6 8.7 4.5 6.4" stroke="${C.cream}" stroke-width="1.1" fill="none" stroke-linecap="round" opacity=".85"/>`,
    `</g>`,
    `<g class="bbc-legs-a">${legsA}</g>`,
    `<g class="bbc-legs-b">${legsB}</g>`,
    // body: level topline, deep chest, tucked waist; neck rising into the head
    `<path d="M8.6 11.3C9.5 9.9 13 9.7 16.5 9.9C19.4 10 21.2 9.3 22.8 7.4L26.3 9.4C26 11.5 25.4 13.5 24.6 15.6C24.1 16.9 23 17.6 21.6 17.4C19.9 17.2 18.6 16.4 16.6 16.2C14.6 16 12.8 16.8 11 17C9.1 17.1 8 15.8 7.9 14.1C7.8 12.9 8 12 8.6 11.3Z" fill="${C.coat}"/>`,
    // darker saddle along the back, hint of the thigh
    `<path d="M9.4 11C12 9.9 17 10.1 21 9.7C18 11 13 11.2 9.4 12.4Z" fill="${C.shade}" opacity=".5"/>`,
    `<path d="M8.6 12.4C8.2 15 9.5 17.2 12 17C13.2 16.8 13.4 14.8 12.6 13Z" fill="${C.shade}" opacity=".28"/>`,
    // cream chest and belly
    `<path d="M22.5 10.6C24.6 11 25.9 12.6 25.3 14.6C24.8 16.4 23.4 17.3 21.8 17.2C22.6 15.3 22.8 13 22.5 10.6Z" fill="${C.cream}"/>`,
    `<path d="M12 16.7C14.6 15.8 17.6 15.9 20.6 16.8C18 17.3 14.6 17.3 12 16.7Z" fill="${C.cream}" opacity=".9"/>`,
    // upright ears set on the back of the skull
    `<g class="bbc-ear"><path d="M24.9 4.8 25.5 1.5 27.1 3.9Z" fill="${C.shade}"/></g>`,
    `<g class="bbc-ear"><path d="M26.5 4 28.1 1 28.9 4.5Z" fill="${C.coat}"/><path d="M27.2 3.9 28 2.1 28.4 4.2Z" fill="${C.innerEar}"/></g>`,
    // wedge-shaped head with a tapered muzzle
    `<path d="M24 6.5C24.6 4.7 26.4 3.8 28.2 4.1C29.4 4.3 30.2 5.1 30.6 6.1C31.8 6.5 33 7.1 33.8 7.9C34.3 8.4 34.1 9.2 33.4 9.4C32 9.8 30.4 9.9 29.2 10.1C27.6 10.4 25.8 10.3 24.8 9.5C24 8.8 23.7 7.6 24 6.5Z" fill="${C.coat}"/>`,
    // husky mask: cream muzzle and cheek, light brow
    `<path d="M27.1 8.7C28.8 8.1 31 8 33.6 8.5C34 9 33.8 9.3 33.3 9.5C31.6 9.9 29.6 10.1 28 10.2C27.2 10.1 26.8 9.4 27.1 8.7Z" fill="${C.cream}"/>`,
    `<ellipse cx="28.5" cy="5.9" rx=".85" ry=".38" fill="${C.cream}" opacity=".8"/>`,
    `<ellipse cx="33.9" cy="8.15" rx=".72" ry=".58" fill="${C.dark}"/>`,
    `<path d="M31.3 9.55q1 .3 2-.1" stroke="#7a5a44" stroke-width=".35" fill="none" stroke-linecap="round"/>`,
    // small almond eye, icy blue
    `<g class="bbc-eye-open"><path d="M28.05 7q.8-.62 1.6 0q-.8.5-1.6 0Z" fill="${C.eye}" stroke="${C.dark}" stroke-width=".22"/><circle cx="28.85" cy="6.98" r=".3" fill="${C.dark}"/></g>`,
    `<path class="bbc-eye-shut" style="display:none" d="M28.05 7.05q.8.35 1.6 0" stroke="${C.dark}" stroke-width=".4" fill="none" stroke-linecap="round"/>`,
    // red collar with a silver tag
    `<path d="M23.5 7.8Q24.5 10.5 26.5 10.7" stroke="${C.collar}" stroke-width="1.15" fill="none" stroke-linecap="round"/>`,
    `<circle cx="25.2" cy="11.7" r=".65" fill="${C.tag}" stroke="#9a9a9a" stroke-width=".22"/>`,
  ].join("");
}

/**
 * A thin dark outline around the whole figure, so the cream legs, chest and
 * muzzle read on any background (white pages included). SVG filter markup:
 * grow the silhouette slightly, color it, and put the drawing on top.
 */
export const OUTLINE_ID = "bbc-pet-outline";
export function outlineFilter(id = OUTLINE_ID, radius = 0.45): string {
  return `<filter id="${id}" x="-15%" y="-15%" width="130%" height="130%" color-interpolation-filters="sRGB">` +
    `<feMorphology in="SourceAlpha" operator="dilate" radius="${radius}" result="grown"/>` +
    `<feFlood flood-color="#3d2a17" flood-opacity=".6"/>` +
    `<feComposite in2="grown" operator="in" result="line"/>` +
    `<feMerge><feMergeNode in="line"/><feMergeNode in="SourceGraphic"/></feMerge></filter>`;
}

/**
 * Stevie as a CSS url(), drawn exactly like the desk pet (same size, outline
 * and colors) but facing left; the divider's animation mirrors her to run right.
 */
export function stevieUrl(pose: "stand" | "run"): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 36 26" overflow="visible"><defs>${outlineFilter("o")}</defs><ellipse cx="19" cy="25.2" rx="11" ry="1.3" fill="#000" opacity=".14"/><g filter="url(#o)"><g transform="translate(36 0) scale(-1 1)">${stevieParts(pose)}</g></g></svg>`;
  return `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
}

/** @deprecated use stevieUrl("run") */
export const stevieRunningUrl = () => stevieUrl("run");
