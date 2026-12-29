// Code colors: bb takes code colors from the app theme, so Pretty Themes ships
// one Pretty Light & Dark theme per code color scheme (same app palette, different code).
// Picking a scheme here switches between those variants.
import { useCallback, useEffect, useState } from "react";
import { useSdk } from "@get-bb/plugin-sdk/app";
import { cn } from "./utils";

interface Palette {
  bg: string;
  fg: string;
  kw: string;
  fn: string;
  str: string;
  com: string;
}
interface Scheme {
  id: string; // "" = the plain Pretty Light & Dark theme (One Light / One Dark Pro)
  label: string;
  light: Palette;
  dark: Palette;
}

export const CODE_SCHEMES: Scheme[] = [
  { id: "", label: "One", light: { bg: "#fafafa", fg: "#383a42", kw: "#a626a4", fn: "#4078f2", str: "#50a14f", com: "#a0a1a7" }, dark: { bg: "#282c34", fg: "#abb2bf", kw: "#c678dd", fn: "#61afef", str: "#98c379", com: "#7f848e" } },
  { id: "github", label: "GitHub", light: { bg: "#ffffff", fg: "#1f2328", kw: "#cf222e", fn: "#8250df", str: "#0a3069", com: "#6e7781" }, dark: { bg: "#0d1117", fg: "#e6edf3", kw: "#ff7b72", fn: "#d2a8ff", str: "#a5d6ff", com: "#8b949e" } },
  { id: "catppuccin", label: "Catppuccin", light: { bg: "#eff1f5", fg: "#4c4f69", kw: "#8839ef", fn: "#1e66f5", str: "#40a02b", com: "#7c7f93" }, dark: { bg: "#1e1e2e", fg: "#cdd6f4", kw: "#cba6f7", fn: "#89b4fa", str: "#a6e3a1", com: "#9399b2" } },
  { id: "rose-pine", label: "Rosé Pine", light: { bg: "#faf4ed", fg: "#575279", kw: "#286983", fn: "#d7827e", str: "#ea9d34", com: "#9893a5" }, dark: { bg: "#232136", fg: "#e0def4", kw: "#3e8fb0", fn: "#ea9a97", str: "#f6c177", com: "#6e6a86" } },
  { id: "vitesse", label: "Vitesse", light: { bg: "#ffffff", fg: "#393a34", kw: "#1e754f", fn: "#59873a", str: "#b56959", com: "#a0ada0" }, dark: { bg: "#121212", fg: "#dbd7ca", kw: "#4d9375", fn: "#80a665", str: "#c98a7d", com: "#758575" } },
  { id: "everforest", label: "Everforest", light: { bg: "#fdf6e3", fg: "#5c6a72", kw: "#f85552", fn: "#35a77c", str: "#8da101", com: "#939f91" }, dark: { bg: "#2d353b", fg: "#d3c6aa", kw: "#e67e80", fn: "#83c092", str: "#a7c080", com: "#859289" } },
  { id: "solarized", label: "Solarized", light: { bg: "#fdf6e3", fg: "#657b83", kw: "#859900", fn: "#268bd2", str: "#2aa198", com: "#93a1a1" }, dark: { bg: "#002b36", fg: "#839496", kw: "#859900", fn: "#268bd2", str: "#2aa198", com: "#586e75" } },
  { id: "min", label: "Minimal", light: { bg: "#ffffff", fg: "#24292e", kw: "#d32f2f", fn: "#6f42c1", str: "#2b5581", com: "#a0a1a7" }, dark: { bg: "#1f1f1f", fg: "#b9b9b9", kw: "#f97583", fn: "#b392f0", str: "#ffab70", com: "#6b737c" } },
];

const PREFIX = "plugin:pretty-themes:pretty";
const themeIdFor = (scheme: string) => (scheme ? `${PREFIX}-${scheme}` : PREFIX);

/** The scheme id of the active theme, or null when the app isn't on a Pretty Light & Dark theme. */
function schemeOf(themeId: string): string | null {
  if (themeId === PREFIX) return "";
  if (!themeId.startsWith(`${PREFIX}-`)) return null;
  const id = themeId.slice(PREFIX.length + 1);
  return CODE_SCHEMES.some((s) => s.id === id) ? id : null;
}

function Sample({ p }: { p: Palette }) {
  return (
    <span
      className="block overflow-hidden whitespace-nowrap rounded-[5px] px-1.5 py-1 text-left font-mono text-[9.5px] leading-[1.35]"
      style={{ background: p.bg, color: p.fg }}
    >
      <span style={{ color: p.kw }}>const</span> <span style={{ color: p.fn }}>greet</span> = (n) =&gt;
      <br />
      {"  "}
      <span style={{ color: p.str }}>{"`hi ${n}`"}</span> <span style={{ color: p.com }}>// ✓</span>
    </span>
  );
}

export function CodeColorsPicker({ dark }: { dark: boolean }) {
  const sdk = useSdk();
  const [active, setActive] = useState<string | null | undefined>(undefined);
  const [busy, setBusy] = useState(false);

  const refresh = useCallback(() => {
    sdk.theme.get().then(
      (t) => setActive(schemeOf(t.themeId)),
      () => setActive(null),
    );
  }, [sdk]);

  useEffect(() => {
    refresh();
    window.addEventListener("focus", refresh);
    return () => window.removeEventListener("focus", refresh);
  }, [refresh]);

  if (active === undefined) return null;
  if (active === null) {
    return (
      <p className="text-[11px] leading-snug text-muted-foreground">
        Code colors come with the Pretty Light & Dark theme (Pretty Themes plugin). Switch to it in Settings → Appearance to pick a scheme here.
      </p>
    );
  }

  const pick = (id: string) => {
    if (id === active || busy) return;
    setBusy(true);
    setActive(id);
    sdk.theme.set(themeIdFor(id)).then(
      () => setBusy(false),
      () => {
        setBusy(false);
        refresh();
      },
    );
  };

  return (
    <div role="radiogroup" aria-label="Code colors" className="grid grid-cols-2 gap-1.5">
      {CODE_SCHEMES.map((scheme) => (
        <button
          key={scheme.id || "one"}
          type="button"
          role="radio"
          aria-checked={active === scheme.id}
          onClick={() => pick(scheme.id)}
          className={cn(
            "space-y-1 rounded-md border p-1 text-left transition-shadow",
            active === scheme.id ? "border-primary ring-1 ring-primary" : "border-border hover:border-input",
          )}
        >
          <Sample p={dark ? scheme.dark : scheme.light} />
          <span className="block px-0.5 text-[11px] text-foreground">{scheme.label}</span>
        </button>
      ))}
    </div>
  );
}
