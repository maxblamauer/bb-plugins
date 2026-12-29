---
name: pretty-themes
description: Switch to or edit the palettes contributed by the Pretty Themes plugin (Pretty Light & Dark and its code color variants).
---

# Pretty Themes

Palettes contributed by this plugin show up in Settings → Appearance and in
`bb theme list` under "Plugins".

- Activate the palette: `bb theme set plugin:pretty-themes:pretty`
- With other code colors: `plugin:pretty-themes:pretty-<scheme>`, where scheme
  is one of github, catppuccin, rose-pine, vitesse, everforest, solarized, min.
- Back to default: `bb theme reset`

Every variant uses `themes/pretty.css` (light and dark in one file) and differs
only in `codeTheme`, declared in `package.json` under `bb.themes`. Edit the
CSS, then `bb plugin reload pretty-themes` and re-run `bb theme set`.
