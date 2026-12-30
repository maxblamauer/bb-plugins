---
name: customizer
description: Explain or change the Customizer plugin's live appearance controls (reading background, reply font and size, density, conversation width, message box text size and height, AI usage chip, the animated "New" divider, thread chimes, light/dark mode).
---

# Customizer

The Customizer plugin adds a **Customize appearance** (palette icon) item to
the sidebar footer. It opens a panel inside the sidebar with live controls:

- **Mode:** Light / Dark / System (writes bb's own per-window mode setting).
  Focus mode hides the sidebar, thread rail and header actions so only the
  conversation and message box remain; command "Customizer: toggle focus
  mode" (⇧⌘F by default, rebindable), Esc or the "Exit focus" pill leaves.
- **Code colors:** One, GitHub, Catppuccin, Rosé Pine, Vitesse, Everforest,
  Solarized, Minimal. bb takes code colors from the app theme, so each is a
  Pretty Themes variant (`plugin:pretty-themes:pretty-<scheme>`); picking one
  switches the theme. Only offered while a Pretty Light & Dark theme is active.
- **Reading background:** curated page/surround pairs per mode. Light:
  Paper white, Warm paper, Sepia, Soft gray, Sage, Cool mist. Dark: Charcoal, Warm night, Slate, Navy, Dim, Forest. The sidebar
  (and its collapsed icon rail) is tinted halfway between page and surround.
  A Page slider (0–100%, default 100% Solid) sets how strongly the page layer
  behind the conversation shows over the surround; it only has an effect
  with a reading background picked. Light presets darken gray text and links slightly
  to keep contrast; dark presets also retint the composer, menus, sidebar, your
  messages and code blocks. Page edges:
  Soft (faded), Card (rounded with shadow), Flat. Every preset keeps the
  Pretty Light & Dark theme's text at WCAG AA or better.
- **Text:** reply font, reply size, overall scale, density (Theme /
  Relaxed / Compact / Dense; bundles line height, block spacing, heading size, code
  block height and message padding)
- **Layout:** conversation width (far left = full width)
- **Jump list:** replaces bb's thread outline (exclusive slot
  `threadRail.outlineProvider`, pick `customizer/jump-list` or `__builtin__`):
  a dot per prompt you sent, hover for a numbered list, ⌥⌘↑/⌥⌘↓ step.
- **Message box:** thread timer chip (counts the current turn; afterwards
  "Took 4m 12s"; turn times recorded by the server on thread.active/idle/failed);
  AI usage chip in the toolbar row under the box, at the end of its left group after the folder (Show/Hide; a small bar with "Session N%", amber at 80%, red at 95%; hover/click opens a card with plan, session and weekly limits with reset times from the `provider-usage.v1` RPC sources, refreshed every 2 min and after each turn, Refresh button in the card), text size (applies to both the composer and your sent
  bubbles so text doesn't jump on send) and height (60px or less also
  tightens its padding)
- **"New" divider:** (Stevie the dog, Cat, Space or Plain; Space turns the line into a glowing orbit with colored stars, and a rocket with an exhaust trail flies along it and parks by a ringed planet; Cat chases a ball of yarn (which unwinds a red thread) along a wooden fence rail and pounces on it; the scene is always fully drawn; Dog chases a red frisbee along a grass-over-dirt strip, catches it and turns round holding it. Reduced motion shows the finished scene without animating)
- **Desk pet:** Cat, Stevie (the user's dog: golden husky mix, cream chest
  and legs, tall ears, blue eyes, red collar, curled plume tail), Bunny or none, floating just above the sidebar
  footer icons. Naps when nothing runs (wakes now and then to wander), keeps
  busy while threads work (walks, sits, looks around, sniffs, hops, chases its
  tail, stretches, grooms), sits up with "!" when a thread needs input (click
  to open it), hops when one finishes, wiggles with hearts when clicked. Opening a footer
  panel (Customize, Report a bug, …) shoves it up: it flips through the air,
  lands on the panel's top edge and sits dazed with circling stars; closing
  the panel drops it back down with a tumble. A failed thread makes her sit
  and tilt her head with a "?"; a finished turn of 3+ minutes sets off
  zoomies. While a thread has been working 5+ minutes, Stevie fetches a
  tennis ball and drops it with a play bow; clicking the ball (or her) throws
  it and she gallops after it and brings it back.
- **Live status on sidebar rows** (always on; shows only when the user turns
  on Organize → Rows → Metadata in the sidebar): "working 4m" with a shimmer
  while a thread runs (time from the server's turn record), "needs you" in the
  accent when it waits for input, and a "note" mark when it has a sticky note.
- **Sticky notes per thread:** a note icon in the thread rail (under the
  outline) opens a private sticky note (4 paper colors, autosaves). Stored in
  this plugin's kv (`note:<threadId>`), never added to the conversation, so
  agents don't see them. Do not read or edit them unless the user asks.
- **Chime when a thread finishes:** Off, Glass, Soft bell, Marimba, Rise,
  Pop, Droplet (synthesized with Web Audio), volume, play Always or Only
  when away (bb hidden or unfocused). Failed threads play the same chime a
  fourth lower, slower and descending. Sub-agent threads don't chime. The backend relays bb's
  `thread.idle` / `thread.failed` events on the `thread-done` realtime
  channel; only one open window plays each chime.

The "New" unread divider always uses the theme's accent (`--timeline-accent`).

Everything starts at the theme's own value; "Reset" on a row, or "Reset all settings…"
at the bottom of the panel (it asks to confirm), returns to it. Settings are stored per window in localStorage under
`bb-customizer.settings.v2` (v1 settings migrate automatically) and applied
by a content script as `<style id="bb-customizer-overrides">` layered on top
of the active bb theme.

Source: `app.tsx` (panel and content script) and `lib/store.ts` (settings,
presets, CSS generation, mode switching). Rebuild with `bb plugin build` and
reload with `bb plugin reload customizer`.
