// Mermaid, loaded only when a reply has a ```mermaid block (app.tsx imports
// this module dynamically, so it becomes its own chunk).
//
// Safety: the diagram text comes from the model, so it is treated as
// untrusted. Mermaid runs with securityLevel "strict" (labels sanitized, no
// click handlers or scripts), and the SVG it returns is shown as an <img>,
// where nothing can run and nothing can reach the bb page.
import mermaid, { type SvgRenderOptions } from "mermaid";
import { handDrawn } from "@mermaid-js/plugin-hand-drawn";
import { KALAM_FACES } from "./font";
import { PLAIN_FONT } from "./settings";

const HAND = `'Sketch Kalam', 'Noteworthy', 'Chalkboard SE', 'Segoe Print', cursive`;

let ready: Promise<void> | null = null;

function setup(): Promise<void> {
  ready ??= (async () => {
    await mermaid.registerPlugins([handDrawn]);
    mermaid.initialize({
      startOnLoad: false,
      securityLevel: "strict",
      handDrawn: true,
      fontFamily: HAND,
      theme: "base",
    } as Parameters<typeof mermaid.initialize>[0]);
    // Labels are measured with the page's fonts; make sure Kalam is loaded first.
    try {
      await Promise.all([
        document.fonts.load(`400 16px 'Sketch Kalam'`),
        document.fonts.load(`700 16px 'Sketch Kalam'`),
      ]);
    } catch {
      // Measure with the fallback font instead.
    }
  })();
  return ready;
}

/** Colors that match the Sketch cards: pencil ink on paper. */
function themeVariables(dark: boolean) {
  return dark
    ? {
        darkMode: true,
        background: "transparent",
        primaryColor: "#2b2925",
        secondaryColor: "#33302b",
        tertiaryColor: "#2f2c28",
        primaryBorderColor: "#cfc9bd",
        secondaryBorderColor: "#cfc9bd",
        tertiaryBorderColor: "#cfc9bd",
        primaryTextColor: "#ece8df",
        secondaryTextColor: "#ece8df",
        tertiaryTextColor: "#ece8df",
        lineColor: "#cfc9bd",
        textColor: "#ece8df",
        edgeLabelBackground: "#262420",
        flowchartEdgeLabelBackground: "#262420",
        flowchartEdgeLabelColor: "#ece8df",
        noteBkgColor: "#3a352a",
        noteTextColor: "#ece8df",
        noteBorderColor: "#b9a77a",
        fontFamily: HAND,
        fontSize: "16px",
      }
    : {
        darkMode: false,
        background: "transparent",
        primaryColor: "#fbf8f1",
        secondaryColor: "#f3eee3",
        tertiaryColor: "#f7f3ea",
        primaryBorderColor: "#5a5348",
        secondaryBorderColor: "#5a5348",
        tertiaryBorderColor: "#5a5348",
        primaryTextColor: "#2d2a24",
        secondaryTextColor: "#2d2a24",
        tertiaryTextColor: "#2d2a24",
        lineColor: "#5a5348",
        textColor: "#2d2a24",
        edgeLabelBackground: "#f7f5ef",
        flowchartEdgeLabelBackground: "#f7f5ef",
        flowchartEdgeLabelColor: "#2d2a24",
        noteBkgColor: "#fff5c7",
        noteTextColor: "#2d2a24",
        noteBorderColor: "#c9b25c",
        fontFamily: HAND,
        fontSize: "16px",
      };
}

export interface MermaidImage {
  /** An object URL for the SVG; revoke it when done. */
  url: string;
  width: number;
  height: number;
  type: string;
}

let counter = 0;

export async function renderMermaid(
  code: string,
  opts: { dark: boolean; seed: number; width: number; handDrawn: boolean; handFont: boolean },
): Promise<MermaidImage> {
  await setup();
  // handDrawnSeed comes from the hand-drawn plugin, so core's types don't list it.
  const options = {
    config: {
      handDrawn: opts.handDrawn,
      handDrawnSeed: opts.seed,
      fontFamily: opts.handFont ? HAND : PLAIN_FONT,
      themeVariables: { ...themeVariables(opts.dark), fontFamily: opts.handFont ? HAND : PLAIN_FONT },
    },
    availableWidth: opts.width > 0 ? opts.width : undefined,
  } as SvgRenderOptions;
  const result = await mermaid.render(`sk-mermaid-${++counter}`, code, options);

  // An <img> can't see the page's fonts, so carry the handwriting font inside.
  let svg = result.svg.replace(/<svg\b([^>]*)>/, (open, attrs: string) => {
    const ns = /\sxmlns=/.test(attrs) ? "" : ` xmlns="http://www.w3.org/2000/svg"`;
    return opts.handFont ? `<svg${ns}${attrs}><style>${KALAM_FACES}</style>` : `<svg${ns}${attrs}>`;
  });
  // Drop anything script-like defensively, even though strict mode already removes it.
  svg = svg.replace(/<script[\s\S]*?<\/script>/gi, "").replace(/<foreignObject[\s\S]*?<\/foreignObject>/gi, "");

  const url = URL.createObjectURL(new Blob([svg], { type: "image/svg+xml" }));
  return { url, width: result.width, height: result.height, type: result.diagramType };
}
