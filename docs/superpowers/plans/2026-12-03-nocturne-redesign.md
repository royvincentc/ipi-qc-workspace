# IPI Dashboard "Nocturne" Redesign — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.
> Planning model: Opus 5.5. Execution model: Sonnet 5.5 (user request).

**Goal:** Replace the IPI QC Microbiology dashboard's look, motion, navigation hierarchy and controls with a single dark, premium design system built from the user's palette (slate/wine/rose/teal/deep-green), including a live grainy-blob WebGL scene, video fallbacks, view transitions and animated vector motifs — fluid on desktop and phone.

**Architecture:** The current UI is raw HTML elements styled by ~13 global stylesheets that each redefine the same tokens and selectors (`.button` in 11 files). Instead of patching that stack, we wrap all legacy CSS in a low-priority CSS cascade layer and build the new system in higher layers, so the new design wins everywhere on day one while legacy files are deleted route by route. Page logic and markup stay; class names that tests and `SelectionMotion` depend on are kept and restyled.

**Tech Stack:** React 19, react-router-dom 7 (data router, `viewTransition`), Vite 6, Tailwind v4 (`@theme` tokens), native `<dialog>`, customizable `<select>` (`appearance: base-select`, progressive), raw WebGL2 (no three.js), `motion` (already installed, currently unused) only where CSS cannot do it, Playwright (standalone `tests/*.browser.mjs` scripts — house pattern).

**Spec:** This document + user brief (2026-12-03) + palette image `C:\Users\Roy\.claude\uploads\4bf372a4-df59-49ae-b876-7219a67fd28a\4a22b7f3-image.webp`. Task 1 rewrites `DESIGN.md` from this plan so executors read one source.

## Palette amendment (2026-12-03, after review gate A)

The user prefers the original palette. **Use obsidian `#0c0e09`, neon `#ff2070`, sun `#fcff1a`** with surfaces `#141710` / `#1e2218` / `#272c20`, text `#f6f7f2` / `#b8bca9` / `#8e9381`, lines `rgba(246,247,242,.13/.28)`, accent-soft `#331220`. `src/styles/tokens.css` is the source of truth. Wherever this plan says rose, read neon; teal, slate or deep green, read sun or the obsidian surfaces; wine, read obsidian ink. The blob scene shades neon rims and sun highlights on obsidian. Status colours are unchanged; critical `#FF6B5A` stays distinct from neon and is always labelled.

## Context

The user authorized a complete overhaul: look, feel, motion, button hierarchy and tab locations. Decisions taken in planning:
- **Dark only.** Light theme and the theme toggle are removed (overrides PRODUCT.md "light and dark" — Task 1 updates PRODUCT.md).
- **Hybrid motion tech.** Live WebGL grainy-blob scene on login + dashboard hero; pre-rendered looping video fallback on constrained devices; CSS/SVG motion inside working screens.
- **Delivery:** fresh trial branch from `origin/master`, phased; user reviews each phase in the browser before the next. Nothing merges to master until the user approves the final phase. Per memory: trial redesigns must be *visibly bold*, not restrained polish.

## Global Constraints

- Branch: `redesign/nocturne` created from fresh `origin/master` (`git fetch origin && git switch -c redesign/nocturne origin/master`). Never push to master.
- Palette (exact): `--ink-slate #2F4454`, `--ink-wine #2E151B`, `--ink-rose #DA7B93`, `--ink-teal #376E6F`, `--ink-deep #1C3334`.
- Dark only: `<html data-theme="dark">` fixed; `color-scheme: dark`.
- Text contrast ≥ 4.5:1 for body text, ≥ 3:1 for large text/UI boundaries. Teal `#376E6F` is a fill/surface colour only, never body text on dark.
- QC status colours must never be confused with the brand rose: **critical/fail = vermilion `#FF6B5A`**, never rose; status always carries a text label or icon, never colour alone.
- Every animation honours `prefers-reduced-motion: reduce` (no spatial motion; fades ≤ 150ms allowed) and the existing `ipi.reception.motion` preference via `useWorkspaceMotion` (`src/motion.ts`). WebGL/video pause when offscreen (IntersectionObserver) or tab hidden.
- No new runtime dependency except self-hosted fonts (`@fontsource-variable/*`). No three.js, no GSAP.
- Do not rename these classes/ids (tests and behaviour depend on them): `.result-entry-row`, `.result-point*`, `.result-pair`, `.result-single`, `.result-toggle-option`, `.analyst-outcome-option`, `.analyst-remarks-field`, `.overall-analyst-remarks`, `.report-optional-details`, `label.field`, `#method-*`, `.swab-method-switcher`, `.account-menu`, `.toast`, `.form-footer`, `.report-confirmation-body`, `.equipment-manual`, `#selection`, `.tabs`, `.intake-mode`, `.worksheet-type-tabs`, `.mobile-menu-button`. Accessible names asserted by tests ("Find a sample anywhere", "Save draft", "Generate DOCX", "Increase/Reduce … quantity", radio names) stay.
- Preserve: native dialogs, skip link, visible focus, dirty-navigation protection, role checks, chart keyboard controls, semantic tables, `hasLoginHandoff` / `rememberLoginHandoff` contract (`src/LoginFilm.tsx:35-50`), inert-until-revealed workspace, demo-data honesty (no fabricated metrics/claims).
- Desktop check width 1440, phone 390; no horizontal page scroll at 390 on any route.

## Review Focus

1. **Legacy `!important` rules beat layered styles** (cascade layers invert for `!important`): e.g. `experience.css:52` focus ring. Expect focus ring = new token on every control → Task 2 test greps computed `outline-color`.
2. **Long tables / wide forms on 390px** (worksheet, reports, environmental patterns): must scroll inside their own container, never the page → Task 9 overflow test across all routes.
3. **WebGL unavailable or context lost** (old iPads, locked-down lab PCs, GPU blocklist): scene must fall back to the video/poster without blank screen or console errors → Task 6 test with `--disable-gpu`/forced `getContext` null.
4. **Customizable `<select>` unsupported** (Firefox/Safari): must still render a styled closed state and a native picker, keyboard intact → Task 4 test asserts select usable via keyboard in Chromium with `base-select` disabled.
5. **Reduced motion toggled mid-session / during login reveal**: everything settles to the final frame immediately, focus lands in workspace → Task 7 test emulates reduced motion during reveal.

---

## File Structure

New (all under `src/`):
- `styles/index.css` — single entry: layer order declaration + imports. `main.tsx` imports only this (plus `tailwind.css`).
- `styles/legacy.css` — `@import "../<old>.css" layer(legacy);` for every legacy sheet, shrinking per phase until deleted.
- `styles/tokens.css` — `@layer tokens`: palette, semantic, type, radius, elevation, motion tokens + Tailwind v4 `@theme`.
- `styles/base.css` — `@layer base`: reset, body, typography, focus, scrollbars, selection, grain overlay.
- `styles/controls.css` — `@layer components`: button family, fields, select, checkbox/radio/switch, tabs, badges, dialog, toast, tooltip, tables, details.
- `styles/shell.css` — `@layer shell`: rail, top bar, mobile dock, more-sheet, command palette, page header.
- `styles/routes/*.css` — `@layer routes`: one file per route group (dashboard, intake-samples, worksheet, reports-oos, library-shared, assistant, settings, login).
- `scene/BlobField.tsx` — WebGL2 grainy metaball scene component with video/poster fallback.
- `scene/blob.frag.glsl.ts` — shader source string (periodic time → seamless loop).
- `components/MotionGlyph.tsx` — animated vector line glyphs per route (stroke-draw + drift).
- `shell/Rail.tsx`, `shell/TopBar.tsx`, `shell/MobileDock.tsx`, `shell/navigation.ts` — extracted from `App.tsx`.
- `public/media/blob-loop.webm`, `blob-loop.mp4`, `blob-poster.avif` — recorded by `scripts/record-blob-loop.mjs`.
- `tests/redesign-shell.browser.mjs` — new Playwright check (house pattern, see `tests/workspace-ui.browser.mjs`).

Removed by the end: `styles.css`, `overhaul.css`, `settings-layout.css`, `experience.css`, `report-design.css`, `route-redesign.css`, `laboratory.css`, `reception.css`, `workspace-theme.css`, `operations.css`, `login-refined.css`, `operations-routes.css`; `WorkflowFilm.tsx`; Remotion parts of `LoginFilm.tsx`; dead `CursorEffects.tsx`, `ScienceMatrix.tsx`, `Workbench.tsx`; deps `remotion`, `@remotion/player`; `public/theme-init.js` theme switching (kept only to set dark meta colour, or inlined).

---

## Design System (values executors must use)

**References adopted:** Render login (measured live: 2D canvas pixel-grid dissolving at the corners, form enters with opacity+translate+blur over **337ms, delay 113ms, `cubic-bezier(0.16,1,0.3,1)`**, letter-split headline that changes per visit); Linear (quiet rail, content outranks chrome, ⌘K for everything, glass only on floating layers); Raycast (grouped palette, footer key hints, 100–150ms interactions); Vercel (1px lines instead of shadows, mono tabular numbers, 4-state status dots); Stripe (one hero KPI band then table; layout-matched skeletons); Resend (3D/grain art on auth + hero only, app surfaces flat).

**Colour tokens (`styles/tokens.css`)**
| Token | Value | Use |
|---|---|---|
| `--bg-app` | `#0D1618` | page |
| `--surface-1` | `#132024` | panels, fields |
| `--surface-2` | `#1C3334` (deep) | raised, table header |
| `--surface-3` | `#2F4454` (slate) | hover, selected nav, secondary buttons |
| `--wine` | `#2E151B` | text on rose, accent-tinted backgrounds |
| `--accent` | `#DA7B93` (rose) | primary action, active nav, focus |
| `--accent-hover` | `#E896AB` | |
| `--accent-soft` | `rgba(218,123,147,.14)` | selected rows, pills |
| `--teal` | `#376E6F` | fills/charts only |
| `--teal-text` | `#7FBDBA` | secondary highlight text |
| `--line` / `--line-strong` | `rgba(222,238,236,.08)` / `.16` | borders |
| `--text-1/2/3` | `#EEF3F2` / `#A9BDBD` / `#7A9496` | text (3 = ≥4.5:1 on `--bg-app`, verify in Task 2) |
| `--success/-warning/-critical/-info` | `#6FD3B0` / `#F2B84B` / `#FF6B5A` / `#8DB8E0` | QC status; each has `-bg` at 14% alpha |
| Chart categorical | rose `#DA7B93`, teal-light `#5FA3A3`, slate-light `#7C98AE`, sand `#E3C48D`, mint `#6FD3B0`, lilac `#B49BD8`, dusk `#8C6A7A` | `ReceptionChart` `RECEPTION_CATEGORIES` |

**Type:** UI `Geist Variable` (`@fontsource-variable/geist`), numbers/IDs `Geist Mono Variable` with `font-variant-numeric: tabular-nums`, display `Unbounded Variable` (`@fontsource-variable/unbounded`) for page titles (28/34px, weight 600), KPI numerals (40–56px) and the login headline (clamp 40–76px). Body 14px/1.5; controls 14px; table 13px.

**Shape & depth:** radius control 10px, panel 20px, pill 999px. Base surfaces flat with 1px `--line`, no shadows. Floating layers (top bar, dock, palette, dialogs, menus, select picker, toast) = glass: `rgba(19,32,36,.72)` + `backdrop-filter: blur(18px) saturate(140%)` + 1px `--line-strong` + `inset 0 1px 0 rgba(255,255,255,.04)`. Global grain: fixed `body::after` SVG `feTurbulence` (`baseFrequency .9`, `numOctaves 3`) data-URI, opacity .06, `mix-blend-mode: overlay`, never animated.

**Motion tokens:** `--ease-out: cubic-bezier(.16,1,.3,1)`, `--ease-std: cubic-bezier(.2,0,0,1)`; `--dur-press 100ms`, `--dur-fast 160ms`, `--dur-base 240ms`, `--dur-enter 340ms`, `--dur-scene 650ms`. Hover/press ≤160ms, no bounce. Enters: opacity + 8–12px translate + `blur(6px→0)` at `--dur-enter`. Stagger 30ms, max 8 items.

## Shell (new hierarchy and tab locations)

- **Desktop ≥1024px — Rail** (`shell/Rail.tsx`): 72px icon rail, expands to 248px on hover/focus-within, or stays open when pinned (`localStorage ipi.rail.pinned`, try/catch). Groups: **Work** (Overview `/`, Samples `/samples`, Worksheet `/worksheet`), **Outputs** (Results & Reports `/reports`, OOS Maker `/oos`, File Library `/library`), **Team** (Shared tools `/shared`, Smart Assistant `/assistant`), **System** (Sync, Settings `/settings` admin-only). Active item: rose 3px indicator + `--accent-soft` pill, reusing `SelectionMotion`'s `.rail-selection`. Brand mark at top = small live blob glyph.
- **Top bar** (`shell/TopBar.tsx`, glass, sticky): left = page title + breadcrumb from `navigation.ts`; centre = ⌘K search pill (opens existing `CommandPalette`, label "Find a sample anywhere"); right = primary **Log sample** button (rose; moved out of the rail — it is the #1 action), Live/Demo status dot, account menu (`.account-menu`). The duplicate `.workspace-tabs` tab strip and the theme toggle are removed.
- **Tablet 768–1023px:** rail locked at 72px, no hover-expand.
- **Phone <768px — Dock** (`shell/MobileDock.tsx`, glass, bottom, `env(safe-area-inset-bottom)`): Overview, Samples, centre rose **Log** FAB (56px), Reports, **More**. More (keeps class `.mobile-menu-button`) opens a bottom sheet (native `<dialog>`, slide-up 340ms, swipe-down to close via pointer events, Escape closes, focus returns to More) with the remaining destinations, Sync, Settings, account. The old slide-in sidebar drawer is removed.
- **Route transitions:** `NavLink`/`Link` get `viewTransition` (react-router 7 data router → `document.startViewTransition`). `main#workspace-main` gets `view-transition-name: page`; old page fades/blur-out 160ms, new page enters 340ms `--ease-out` with 12px rise. Rail/top bar/dock keep their own names so they don't animate. Reduced motion: `::view-transition-group(*) { animation: none }`.
- **Command palette:** Raycast-style glass sheet, grouped results (Destinations, Samples, Actions), footer key hints (↑↓ ⏎ esc), opens with 180ms scale .98→1 + blur.
- `WorkflowFilm` (86px Remotion strip on every route) is removed; replaced by `MotionGlyph` in the page header (Task 8).

## Motion Scene

- **`BlobField`** (`scene/BlobField.tsx`, props `{ variant: 'login' | 'hero'; className?: string }`): WebGL2 full-screen quad. Fragment shader: 6 metaballs as 2D SDF smooth-union, normals from SDF gradient for fake 3D lighting, two-tone shading (rose rim / teal body on slate backdrop, wine and deep-green in shadow), stippled grain from a hash dither (matches the reference image). Positions are periodic in `t` with period **T = 12s** so the loop is seamless. Pointer parallax ≤12px on desktop. DPR capped at 1.5, render scale .75. Pauses when off-screen (IntersectionObserver), on tab hidden, or when `useWorkspaceMotion()` says paused; reduced motion renders one static frame.
- **Fallback chain** (decided once on mount): WebGL2 available && !`isConstrainedDevice()` && width ≥ 768 → shader. Otherwise → `<video muted loop playsinline autoplay poster>` with `public/media/blob-loop.webm` (VP9) + `.mp4` (H.264), grain added by CSS overlay (video compression destroys grain). Reduced motion or `saveData` → `blob-poster.webp` only. `webglcontextlost` → switch to video without remount flash.
- **Video production:** `scripts/record-blob-loop.mjs` (Playwright Chromium, dev server) opens `/?scene=record&variant=login`, where `BlobField` drives `t` deterministically and records exactly T seconds via `canvas.captureStream(30)` + `MediaRecorder` (webm, then mp4 if `MediaRecorder.isTypeSupported('video/mp4')`), plus a `toBlob('image/webp')` poster. Target ≤ 1.5MB per video at 1280×720. The `scene=record` branch only exists when `import.meta.env.DEV`.
- **`PixelField`** (`scene/PixelField.tsx`, 2D canvas, Render-inspired): 14px cells in rose/teal at 6–18% alpha, clustered at the corners (density falls off with distance from each corner, centre empty), each cell has a random lifetime so the field slowly dissolves and regrows. ~60 lines; same pause rules as BlobField. Keeps class `.login-grid-edge`.
- **`MotionGlyph`** (`components/MotionGlyph.tsx`, props `{ route: RouteKey; size?: number }`): animated SVG line art per route built from existing `LabIcons` paths: stroke draw-in 900ms on mount (`stroke-dashoffset`), then a 12s slow drift/breathe loop; static under reduced motion.

---

## Phases and Tasks

Each phase ends with a **review gate**: run the phase's browser checks, send the user desktop (1440) and phone (390) screenshots, wait for approval before starting the next phase. Commit after every task on `redesign/nocturne`.

### Phase A — Foundation

### Task 1: Branch, docs, fonts

**Files:** Modify `DESIGN.md` (rewrite from this plan's Design System/Shell/Motion sections), `PRODUCT.md` (Brand Commitments + Accessibility: dark only), `.gitignore` (add `.playwright-mcp/`), `package.json` (add `@fontsource-variable/geist`, `@fontsource-variable/geist-mono`, `@fontsource-variable/unbounded`).

- [ ] Create branch `redesign/nocturne` from fresh `origin/master`.
- [ ] Rewrite `DESIGN.md`; update `PRODUCT.md` wording "support light and dark modes" → "dark interface only (decided 2026-12-03)".
- [ ] `npm i @fontsource-variable/geist @fontsource-variable/geist-mono @fontsource-variable/unbounded`; `npm run build` passes.
- [ ] Commit `docs(design): nocturne direction, dark only`.

### Task 2: Cascade layers, tokens, base, dark only

**Files:** Create `src/styles/{index,legacy,tokens,base}.css`. Modify `src/main.tsx:5-20` (import only `tailwind.css` + `styles/index.css`), `src/LoginFilm.tsx:4` and `culture-shift.tsx:3`, `collaboration.tsx:40` (move their CSS imports into `legacy.css`), `public/theme-init.js` (always `data-theme="dark"`, meta theme-color `#0D1618`), `src/configuration.tsx:13-15` (`setTheme` removed; resolved theme always `'dark'`), every caller of `setTheme` (grep).

**Interfaces — Produces:** layer order `@layer legacy, tokens, base, components, shell, routes;` declared first in `styles/index.css`; all tokens in the table above as CSS custom properties on `:root`; Tailwind `@theme` maps `--color-accent`, `--color-surface-*`, `--font-sans/mono/display`.

- [ ] Write failing check in new `tests/redesign-shell.browser.mjs` (copy launcher/server pattern from `tests/workspace-ui.browser.mjs`): at `/`, `getComputedStyle(document.body).backgroundColor === 'rgb(13, 22, 24)'`, `html[data-theme] === 'dark'`, focused button `outlineColor === 'rgb(218, 123, 147)'`, and `--text-3` vs `--bg-app` contrast ≥ 4.5 (compute in page).
- [ ] Run `node tests/redesign-shell.browser.mjs` → FAIL.
- [ ] Implement: `legacy.css` = `@import "../<sheet>.css" layer(legacy);` for all 15 legacy sheets in current order; `tokens.css`, `base.css` (reset, body, Geist, focus-visible ring 2px `--accent` offset 2px, scrollbars, `::selection` `--accent-soft`, grain overlay). Legacy `!important` rules beat layers — neutralise each one found by `grep -n "!important" src/*.css` that touches colour/outline/background by deleting it from the legacy file.
- [ ] Run check → PASS; run existing `node tests/workspace-ui.browser.mjs` and `node tests/result-entry.browser.mjs` → still PASS.
- [ ] Commit `feat(theme): layered dark-only foundation`.

**Review gate A:** screenshots of `/`, `/reports`, `/settings` (old layouts, new palette/fonts).

### Phase B — Shell

### Task 3: Rail, top bar, mobile dock, transitions, palette

**Files:** Create `src/shell/navigation.ts`, `Rail.tsx`, `TopBar.tsx`, `MobileDock.tsx`, `src/styles/shell.css`, `tests/navigation.test.ts`. Modify `src/App.tsx` (lines 26-36 nav defs → `navigation.ts`; 186-276 sidebar/top bar → components; 112/160-177/307 mobile drawer → dock + sheet; remove `<WorkflowFilm/>`; add `viewTransition` to links; restyle `CommandPalette` 78-107 markup only if grouping needs it), `src/Experience.tsx` (`SelectionMotion` selectors if rail markup changes; keep `.rail-selection`).

**Interfaces — Produces:**
```ts
export type NavGroup = 'work' | 'outputs' | 'team' | 'system';
export type RouteKey = 'overview'|'intake'|'samples'|'worksheet'|'reports'|'oos'|'library'|'shared'|'assistant'|'settings';
export interface NavItem { key: RouteKey; path: string; label: string; group: NavGroup; icon: ComponentType<LabIconProps>; adminOnly?: boolean; dock?: boolean; rail: boolean } // intake has rail:false (it is the TopBar primary action)
export const NAV_ITEMS: readonly NavItem[];
export function routeKeyFor(pathname: string): RouteKey | null; // '/samples/123' → 'samples', '/reports/9' → 'reports'
```

- [ ] `tests/navigation.test.ts`: every path routed in `App.tsx` (`/`, `/new`, `/samples`, `/worksheet`, `/reports`, `/library`, `/oos`, `/shared`, `/assistant`, `/settings`) has exactly one `NAV_ITEMS` entry; `routeKeyFor('/samples/abc') === 'samples'`, `routeKeyFor('/shared/x') === 'shared'`, `routeKeyFor('/nope') === null`; exactly 4 items have `dock: true` (overview, samples, intake, reports).
- [ ] Extend `tests/redesign-shell.browser.mjs`: 1440 → rail has 9 links (admin), no `.workspace-tabs`, TopBar "Log sample" button navigates to `/new`, ⌘K opens palette, Escape closes; 390 → dock has 5 controls, `.mobile-menu-button` opens sheet, Escape closes and focus returns to it; `document.documentElement.scrollWidth <= 390` on `/`.
- [ ] Run both → FAIL. Implement. Run → PASS; `npx tsx --test tests/navigation.test.ts` PASS; `workspace-ui.browser.mjs` PASS (update only its nav-selector lines if they targeted the removed drawer).
- [ ] Commit `feat(shell): rail, top bar, mobile dock, view transitions`.

**Review gate B.**

### Phase C — Controls

### Task 4: Buttons, fields, select, choice controls, tabs

**Files:** Create `src/styles/controls.css` (`@layer components`). No TSX changes except removing dead `src/components/ui/button.tsx` and `src/lib/utils.ts` if still unimported.

Specs: `.button` 40px (32px `.small`, ≥44px tap on coarse pointers); `.primary` rose fill / wine text, hover `translateY(-1px)` + `0 8px 24px -8px rgba(218,123,147,.55)`, active `scale(.97)` 100ms; `.secondary` `--surface-3` fill + `--line`; `.text-button` ghost; `.icon-button` 36px round; `:disabled` 40% opacity, no hover. Fields (`.field input/textarea/select`): 40px, `--surface-1`, 1px `--line`, radius 10; focus = `--accent` border + `0 0 0 3px var(--accent-soft)`; `:user-invalid` critical border. `<select>`: inside `@supports (appearance: base-select)` use `appearance: base-select` with glass `::picker(select)` entering opacity/translateY(-4px)/scale(.98)→1 over 180ms via `@starting-style`, checked option shows rose check; otherwise `appearance:none` + inline SVG chevron. Checkbox/radio: `appearance:none` 18px, checked rose with check stroke drawn 160ms. Date inputs: `color-scheme: dark`. Segmented controls (`.tabs`, `.intake-mode`, `.worksheet-type-tabs`, `.result-toggle`, `.swab-method-switcher`): `--surface-1` track, `SelectionMotion` pill restyled to `--accent-soft` + rose text, 240ms `--ease-out`.

- [ ] Extend browser check: `.button.primary` bg `rgb(218, 123, 147)`; on `/new` a `<select>` can be opened and changed with keyboard only (focus, Space/ArrowDown, Enter) — run once normally and once with `appearance` forced to `auto` via injected style (fallback path); a checkbox toggles with Space.
- [ ] FAIL → implement → PASS; `result-entry.browser.mjs`, `environmental-equipment.browser.mjs` PASS.
- [ ] Commit `feat(controls): nocturne controls`.

### Task 5: Surfaces, status, tables, dialog, toast

**Files:** `src/styles/controls.css` (append), `src/ui.tsx` (`Empty` gains optional `glyph?: RouteKey` → renders `MotionGlyph`; `Badge` unchanged API).

Specs: `.panel` flat `--surface-1` + `--line`, radius 20, no nested card borders (inner `.panel .panel` → no border). Badges `.badge.{neutral|green|amber|red|blue}` → success/warning/critical/info tokens with 6px leading dot; `.reception-status-badge.status-*` and `.status-dot.live` mapped to the same tokens. Tables (`.data-table`, `.reception-table`, plain `table`): sticky glass header, 44px rows (36px compact), row hover `--surface-3` at 40%, IDs/numbers in Geist Mono tabular, horizontal scroll inside `.table-wrap`/parent with `overflow-x:auto`. Dialog `.workspace-dialog`: glass, enter scale .96→1 + opacity over 240ms with `@starting-style`, backdrop `rgba(13,22,24,.6)` + blur 8px. Toast `.toast`: bottom-centre glass pill (above dock on phone), slide-up 340ms; `.toast.bad` critical icon + border. `details > summary` chevron rotates 160ms. Skeleton `.skeleton` shimmer (static under reduced motion).

- [ ] Extend browser check: `.badge.red` colour = critical `rgb(255, 107, 90)` (not rose); open a dialog on `/reports` → visible, Escape closes; a toast appears after a demo save and is not covered by the dock at 390.
- [ ] FAIL → implement → PASS; existing browser tests PASS.
- [ ] Commit `feat(controls): surfaces, status, tables, overlays`.

**Review gate C.**

### Phase D — Motion

### Task 6: BlobField + video fallback

**Files:** Create `src/scene/BlobField.tsx`, `src/scene/blob.frag.glsl.ts`, `scripts/record-blob-loop.mjs`, `public/media/blob-loop.{webm,mp4}`, `public/media/blob-poster.webp`.

**Interfaces — Produces:** `export function BlobField(props: { variant: 'login' | 'hero'; className?: string }): JSX.Element`; renders `div.blob-field[data-mode="webgl"|"video"|"poster"]`.

- [ ] Browser check (`tests/redesign-shell.browser.mjs`, new section on `/login`): `data-mode="webgl"` at 1440; with `HTMLCanvasElement.prototype.getContext` stubbed to return null via `addInitScript` → `data-mode="video"` and no console errors; with `reducedMotion: 'reduce'` → `data-mode="poster"`; at 390 → `video`; loop seam: in `?scene=record` mode read pixels at `t=0` and `t=12` → identical hash.
- [ ] FAIL → implement shader + component → run `node scripts/record-blob-loop.mjs` to produce media (check sizes ≤1.5MB) → PASS.
- [ ] Commit `feat(scene): grainy blob field with video fallback`.

### Task 7: Login, connecting, arrival (replace Remotion)

**Files:** Modify `src/LoginFilm.tsx` (keep exports `Loading`, `LoginConnecting`, `WorkspaceArrival`, `hasLoginHandoff`, `rememberLoginHandoff` with identical signatures/semantics; remove `LoginFilm` Remotion composition and `@remotion/*` imports), `src/App.tsx:325-389` (login markup), create `src/scene/PixelField.tsx`, `src/styles/routes/login.css`, update `tests/login-film.browser.mjs`. Remove `remotion`, `@remotion/player` from `package.json` once `WorkflowFilm.tsx` is also deleted (delete it here).

Layout: desktop = `BlobField variant="login"` full-bleed left 58% with `PixelField` framing the seam; right 42% = form panel on `--bg-app`. Phone = blob 38vh top, form below. Headline (Unbounded) picked per visit from `["Log the sample.", "Read the plate.", "Prepare the report."]`, letters in `inline-block` spans (with `sr-only` full text, spans `aria-hidden`), each letter opacity/translateY(.4em)/blur(6px)→0 over 420ms `--ease-out`, 18ms stagger. Form panel enters opacity+translateY(12px)+blur(8px)→0 over 337ms, delay 113ms, `cubic-bezier(.16,1,.3,1)`. Keeps a heading "Sign in." and the Google sign-in link (rose primary, full width). `Loading`/`LoginConnecting` = three-circle SVG goo-filter morph loader in rose/teal (`.culture-loading` class kept for the test). `WorkspaceArrival` = PixelField cells sweep diagonally to cover (450ms) then dissolve outward (450ms) revealing the workspace; Skip button, workspace `inert` until done, fallback timeout 2.5s, reduced motion enters immediately and focus moves into the workspace (existing behaviour).

- [ ] Update `tests/login-film.browser.mjs` to the new markup (keep assertions: "Sign in." heading, `.login-arrival` + `[inert]` released after reveal/skip, reduced motion immediate, `.login-grid-edge` present); add: toggling reduced motion during the reveal settles immediately and focus is inside `#workspace-main` (Review Focus 5).
- [ ] FAIL → implement → PASS; `npm run build` passes with Remotion removed; report bundle size before/after.
- [ ] Commit `feat(login): blob scene, pixel field, blur-in form; drop Remotion`.

### Task 8: MotionGlyph + page headers + dashboard hero backdrop

**Files:** Create `src/components/MotionGlyph.tsx`; modify `src/ui.tsx` (`PageTitle` gains optional `glyph?: RouteKey` and `actions?: ReactNode`; renders glyph + Unbounded title), callers of `PageTitle` pass their `RouteKey` (grep `PageTitle`).

- [ ] Browser check: on each primary route `.page-heading svg.motion-glyph` exists and its first path's `stroke-dashoffset` reaches 0 after 1s; under reduced motion it is 0 immediately.
- [ ] FAIL → implement → PASS. Commit `feat(motion): route glyphs in page headers`.

**Review gate D** (include a short screen recording of login → arrival → dashboard if possible via Playwright video).

### Phase E — Pages (each task: restyle in `styles/routes/<group>.css`, then remove that group's selectors from legacy sheets; delete a legacy sheet from `legacy.css` once it is empty of live selectors)

### Task 9: Dashboard rebuild
**Files:** `src/ReceptionDashboard.tsx`, `src/ReceptionChart.tsx` (`RECEPTION_CATEGORIES` → chart categorical palette; echarts theme: transparent bg, `--line` split lines, glass tooltip), `src/styles/routes/dashboard.css`.
New hierarchy: (1) hero band 240px desktop with `BlobField variant="hero"` behind a left-aligned month title + 4 KPI numerals (Unbounded, tabular, fade-in only — never count through interim values); (2) receipts chart (2/3) + sample mix (1/3); (3) logbook table with sticky glass filter bar. The illustrative Receive/Review/Prepare diagram is removed. Phone: hero 180px with poster, KPIs 2×2, chart full width, table scrolls inside its wrapper.
- [ ] Browser check: at 1440 and 390 `/` has no page horizontal overflow, 4 KPI elements, chart canvas present, table rows ≥1 in demo; chart bars keyboard-navigable (existing `:155/:170` handlers). FAIL → implement → PASS. Commit.

### Task 10: Intake, samples, sample detail — `routes/intake-samples.css`; detail page becomes Attio-style: sticky attribute column left, activity/results right; phone stacks. Browser check: overflow at 390 for `/new`, `/samples`, `/samples/:id`; intake form submits in demo. Commit.

### Task 11: Worksheet — `routes/worksheet.css`; sticky first column + glass header, inline-edit focus ring, layout editor in dialog. Check: `/worksheet` overflow contained in table wrapper at 390 (Review Focus 2); Escape/Ctrl+Enter note editing still works. Commit.

### Task 12: Reports, OOS, equipment, culture-shift — `routes/reports-oos.css`; result rows keep all test-referenced classes. Check: `result-entry.browser.mjs`, `environmental-equipment.browser.mjs` PASS; overflow at 390 on `/reports/:id`, `/oos`. Commit.

### Task 13: Library, shared tools, kanban, drawing, assistant, settings — `routes/library-shared.css`, `routes/assistant.css`, `routes/settings.css`. Kanban columns on `--surface-1`, cards lift 2px on drag; assistant composer = floating glass bar; settings nav = vertical segmented list with sliding indicator. Excalidraw keeps its own theme set to dark (`theme="dark"` prop in `drawing.tsx`). Check: overflow at 390 on all four; floating assistant not covering the dock. Commit.

**Review gate E.**

### Phase F — Purge and verify

### Task 14: Remove legacy, final verification
**Files:** delete `src/styles/legacy.css` and every legacy sheet, `src/CursorEffects.tsx`, `src/ScienceMatrix.tsx`, `src/Workbench.tsx`; update `docs/REDESIGN-VERIFICATION.md`.
- [ ] `grep -rn "legacy" src/styles` → none; `npm run build`, `npm test`, all `tests/*.browser.mjs` PASS.
- [ ] Sweep script (in `redesign-shell.browser.mjs`): every route at 390/768/1440 → no page horizontal overflow, no console errors, screenshot saved to `output/redesign/`.
- [ ] Reduced-motion sweep: no running CSS animations except ≤150ms fades (`document.getAnimations()` durations).
- [ ] Run the Impeccable audit (AGENTS.md step 7); fix significant findings.
- [ ] Commit; send the user the screenshot set; ask before merging to master.

---

## Verification (end to end)
- `npm run dev` (Vite 5173 + API 3001, demo mode) → walk login → arrival → every route at 1440 and 390 in the browser pane.
- `npx tsx --test tests/*.test.ts`; `node tests/redesign-shell.browser.mjs`; existing `tests/*.browser.mjs`.
- `npm run build` and compare JS/CSS bundle sizes against master (expect CSS ≪ 520KB, JS smaller after Remotion removal).
- Lighthouse-style spot check on `/login` at 390: no long tasks from the scene (video mode on phone).

## Execution handoff
Execute with **Sonnet 5.5** (user choice): `/model sonnet` (or keep `opusplan` and exit plan mode — it runs Sonnet outside plan mode). Recommended approach: **subagent-driven**, one fresh implementer per task with the review gates above, because tasks 3–13 share the token/class interfaces and a wrong token or renamed class silently breaks later pages.
