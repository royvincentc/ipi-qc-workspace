# IPI Microbiology design system — "Nocturne"

Replaces the obsidian/pink/yellow operations direction (December 2026). Full implementation plan, task list and acceptance checks: `docs/superpowers/plans/2026-12-03-nocturne-redesign.md`. That plan is authoritative where this summary is brief.

## Direction

Dark only. A laboratory-at-night workspace built from the original IPI brand inks — obsidian `#0c0e09`, neon `#ff2070`, sun `#fcff1a` (the user kept these over the slate/rose study on 2026-12-03) — with grainy organic blob art in neon and sun on obsidian on sign-in and the overview hero, and flat, quiet working surfaces everywhere else. Content outranks chrome. Bold display type, mono numerals, glass only on floating layers.

References: Render sign-in (corner pixel-field, 337ms blur-in form on `cubic-bezier(.16,1,.3,1)`, letter-split headline), Linear (quiet rail, ⌘K), Raycast (grouped palette, fast interactions), Vercel (1px lines, tabular mono), Stripe (KPI band then table), Resend (art on auth/hero only).

## Tokens

Source: `src/styles/tokens.css` (cascade layer `tokens`). Legacy sheets live in layer `legacy` (`src/styles/legacy.css`) until each route is rebuilt.

| Token | Value | Use |
|---|---|---|
| `--bg-app` | #0c0e09 (obsidian) | page |
| `--surface-1` | #141710 | panels, fields |
| `--surface-2` | #1e2218 | raised, table header |
| `--surface-3` | #272c20 | hover, selected, secondary buttons |
| `--accent` | #ff2070 (neon) | primary action, active nav, focus |
| `--sun` | #fcff1a | secondary highlight, `--accent-action` |
| `--wine` | #0c0e09 | ink on neon and sun fills |
| `--text-1/2/3` | #f6f7f2 / #b8bca9 / #8e9381 | text |
| `--success/warning/critical/info` | #6FD3B0 / #F2B84B / #FF6B5A / #8DB8E0 | QC status (critical is never neon; always labelled) |

Type: Geist (UI), Geist Mono tabular (IDs, numbers), Unbounded (page titles, KPIs, login headline), all self-hosted via `@fontsource-variable`. Radius 10 control / 20 panel / pill. Flat surfaces with 1px lines; glass (`blur 18px`) on top bar, dock, palette, dialogs, menus, select pickers, toasts. Fixed non-animated grain overlay at 6%.

## Shell

Desktop: 72px icon rail (expands to 248px on hover/focus, pinnable) grouped Work / Outputs / Team / System; glass top bar with page title, ⌘K search ("Find a sample anywhere"), primary **Log sample**, status, account. Phone: glass bottom dock (Overview, Samples, Log FAB, Reports, More sheet). Route changes use the View Transitions API through react-router `viewTransition`.

## Motion

Tokens: `--ease-out cubic-bezier(.16,1,.3,1)`, `--ease-std cubic-bezier(.2,0,0,1)`; 100 press / 160 fast / 240 base / 340 enter / 650 scene ms. Enters are opacity + 8–12px rise + blur(6px→0). No bounce. Sign-in and overview hero use `BlobField` (WebGL2 grainy metaballs, 12s seamless loop) falling back to a pre-rendered video loop on constrained or small devices and to a poster under reduced motion or save-data. `PixelField` frames the sign-in seam and drives the workspace arrival. Page headers carry a route `MotionGlyph` (stroke draw-in, slow drift).

All motion honours `prefers-reduced-motion` (spatial motion off, fades ≤150ms) and the `ipi.reception.motion` preference (`src/motion.ts`); scenes pause off-screen and in hidden tabs.

## Accessibility and honesty

Body text ≥4.5:1. Status always has a label or icon, never colour alone. Preserve native dialogs, skip link, visible focus (2px rose ring), dirty-navigation protection, chart keyboard controls, semantic tables, explicit field labels, inert-until-revealed workspace. No fabricated metrics, compliance claims, or sample-release claims; artwork is illustrative.
