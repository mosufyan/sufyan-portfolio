# Arcade: tech mini-games for visitors

**Date:** 2026-12-19  
**Status:** Draft — awaiting owner review

## Goal

Give visitors a set of short, polished, tech-themed browser games (in the spirit of Google's built-in games) that show off engineering craft and are fun enough to share. The owner controls the whole feature and each game individually from Site Controls.

## Decisions already made

| Topic | Decision |
|---|---|
| Games | All 10: Packet Runner, Firewall Defender, Techle, Terminal CTF, On-Call Hero, Container Tetris, Phish or Legit?, Pipeline Snake, Code Typer, Scale It! |
| Entry points | Navbar "Play" button, command palette entries, a dedicated Arcade section on the page |
| Scores | Personal best only, stored in the visitor's browser. No public leaderboard. |
| One vs many | Owner enables any subset. One enabled game opens directly; two or more show a picker. |

## Owner controls (Site Controls → new "Arcade" group)

New fields on `PortfolioSettings` in `src/utils/ownerGovernance.ts`:

| UI label | Key | Type | Default |
|---|---|---|---|
| Arcade | `enableArcade` | boolean | `false` |
| Enabled games | `arcadeGamesEnabled` | string[] of game ids | all 10 ids |
| Featured game | `arcadeFeaturedGame` | game id or `''` | `''` (first enabled game) |

Rules:

- The master switch hides every entry point and the section. Defaulting to `false` means nothing appears on the live site until the owner turns it on.
- `arcadeGamesEnabled` is sanitized against the fixed id list (unknown ids dropped, duplicates removed, order normalized to catalog order). An empty list behaves like the master switch being off.
- `arcadeFeaturedGame` must be in `arcadeGamesEnabled`; otherwise it falls back to `''`.
- All three fields go into `toPublicPortfolioSettings` (visitors need them; none are sensitive).
- `firestore.rules`: add the keys to both `hasOnly` lists and validate with optional-presence checks (the `enableRoleFit` pattern) so existing settings docs stay valid. The list check is `size() <= 10` and `hasOnly([...ids])`. Run `test:rules` to confirm the rule expression cost stays under the limit.
- Owner Assistant: register the three keys in `ownerAssistantActions.ts` as `low` risk so "turn on the arcade" / "disable Techle" work through the existing confirm flow.
- Backup & Restore picks the fields up automatically because they live on the settings doc.

Console UI: a toggle, then one checkbox row per game (icon, name, one-line description, rough play length), then a "Featured game" select limited to checked games. A small note under the list: "One game checked → visitors go straight into it."

## Visitor experience

**Entry points** (all hidden when the arcade is off or no game is enabled):

1. **Navbar "Play" button** with a gamepad icon. Opens the launcher.
2. **Command palette:** "Play a game" plus one "Play: <game name>" entry per enabled game.
3. **Arcade section** on the page (after the existing content sections, before Contact): a responsive grid of game cards (icon art drawn in SVG, name, one-liner, "Play" button, personal best if any). Section is skipped entirely when off.
4. **Deep links:** `#arcade` opens the launcher, `#arcade/<game-id>` opens a game directly (ignored if that game is disabled).

**Launcher:** a large modal using the existing focus trap. If exactly one game is enabled it opens that game immediately. Otherwise it shows the picker with the featured game first. Esc or the close button exits; the back arrow returns to the picker.

**Every game:**

- Start screen (title, how to play, controls), play, game-over screen (score, personal best, "Play again", "Back to arcade").
- Keyboard and touch controls; on-screen buttons on touch devices where a keyboard is needed.
- Pauses when the tab is hidden or the modal loses focus.
- Uses theme CSS variables for colours, so light/dark and accent themes apply.
- `prefers-reduced-motion`: no screen shake, no particles, slower speed curve.
- Score and status changes are announced through an `aria-live` region.
- Game UI text (buttons, instructions) goes through the existing i18n catalog in all 8 languages. Game *content* (tech words, code snippets, emails, terminal output) stays in English and says so where it matters (Techle shows an "English words" tag).

## Screen sizes and themes

Every game must be fully playable, not just viewable, on phone, tablet, and laptop, in both light and dark themes. A game does not ship until it passes the checks in Testing for all three device sizes and both themes.

**Target sizes:**

| Device | Reference viewports | Input |
|---|---|---|
| Phone | 360×740, 390×844 (portrait); 844×390 (landscape) | Touch |
| Tablet | 768×1024, 820×1180 (portrait); 1180×820 (landscape) | Touch, optional keyboard |
| Laptop / desktop | 1280×800, 1440×900, 1920×1080 | Keyboard, mouse, trackpad |

**Layout rules:**

- The launcher modal is full-screen on phones (using `100dvh` so mobile browser toolbars don't hide controls), and a centred large modal on tablets and laptops.
- Each game declares a logical play area (for example 800×450 for Packet Runner). The canvas scales to fit the space available while keeping its aspect ratio, and is redrawn at the device pixel ratio so it stays sharp. Game rules run in logical units, so difficulty and scoring are identical on every screen.
- The layout recalculates on resize and orientation change using a `ResizeObserver`, without restarting the game.
- Touch targets are at least 44×44 px. On-screen controls sit in the thumb zone at the bottom and respect safe-area insets (notches and home indicators).
- While a game is running, the page behind it doesn't scroll, and swipes inside the play area don't trigger browser back/forward or pull-to-refresh (`touch-action` and `overscroll-behavior` set on the game surface).
- On touch devices the HUD (score, timer, lives) moves above the play area instead of overlapping it.
- Text in the HUD and menus uses the site's type scale and stays readable at 200% browser zoom.

**How each game adapts on touch screens:**

| Game | Phone / tablet controls | Layout notes |
|---|---|---|
| Packet Runner | Tap = jump, swipe down = duck | Best in landscape; portrait works with a shorter, wider lane |
| Firewall Defender | Drag anywhere to move the shield; auto-fire while touching | Portrait uses a taller field with fewer columns |
| Techle | On-screen keyboard (always shown on touch) | Grid tiles shrink to fit; keyboard stays visible above the safe area |
| Terminal CTF | Native keyboard plus a row of shortcut chips (`ls`, `cat`, `grep`, `hint`, Tab, ↑) | Mission panel becomes a collapsible drawer on phones; the terminal stays visible above the on-screen keyboard (`visualViewport` aware) |
| On-Call Hero | Tap a tile | 3×3 grid on phones and tablets, fills the space evenly |
| Container Tetris | On-screen pad: ← → rotate, soft drop, hard drop; swipe gestures as an alternative | Side panel (next pod, score) moves above the board on phones |
| Phish or Legit? | Swipe the card left/right or tap the two buttons | Designed portrait-first; centred card on wide screens |
| Pipeline Snake | Swipe to turn, or an on-screen d-pad | Grid cell count stays fixed; cells scale |
| Code Typer | Native keyboard; snippets wrap at smaller widths | Shorter snippets offered on phones; WPM maths unchanged |
| Scale It! | Tap a component, then tap a slot (drag also works) | Component palette becomes a bottom sheet on phones; canvas pans and pinch-zooms |

If a phone is in an orientation that suits a game badly (Packet Runner in narrow portrait, for example), the game still runs but shows a one-time "Rotate for a bigger view" hint. It never blocks play.

**Light and dark themes:**

- Games never hard-code colours. Every colour comes from the site's theme CSS variables (background, surface, text, muted text, accent, success, warning, danger), so the existing light/dark themes and accent themes in `lightTheme.css` and `accentThemes.css` apply automatically.
- Canvas games read these variables through `engine/canvas.ts` into a palette object, and re-read them when the theme changes (watching the theme attribute on the root element). Switching themes mid-game updates colours instantly without restarting.
- Neon glow effects are used in dark mode only. In light mode the same elements use solid fills and outlines so they stay crisp on a light background.
- Text and important game objects meet WCAG AA contrast (4.5:1 for text, 3:1 for objects) in both themes. Status colours are never the only signal: Techle tiles also get a pattern/marker option, red vs green packets differ in shape, and alerting tiles also show an icon.
- SVG card art in the Arcade section uses `currentColor` and theme variables, so it also follows the theme.

## The games

| # | Id | Game | Core loop | Rough play length |
|---|---|---|---|---|
| 1 | `packet-runner` | Packet Runner | Endless runner: jump firewalls, duck timeout drones, speed ramps up | 30 s–3 min |
| 2 | `firewall-defender` | Firewall Defender | Shoot red attack packets (SQLi, XSS, DDoS, bot), let green requests through; false positives cost points; waves | 2–4 min |
| 3 | `techle` | Techle | 6 guesses at a 5-letter tech word; one puzzle per day (UTC); copy emoji grid to clipboard | 2–5 min |
| 4 | `terminal-ctf` | Terminal CTF | Simulated shell with a virtual file system; 5 missions, each ends in a `FLAG{...}`; 3 hint tokens | 5–15 min |
| 5 | `oncall-hero` | On-Call Hero | 3×3 service grid; click alerting services before the error budget burns; 60 s rounds | 1 min |
| 6 | `container-tetris` | Container Tetris | Tetris with pods; full row = "Node fully scheduled"; levels speed up | 2–10 min |
| 7 | `phish-or-legit` | Phish or Legit? | 10 rounds drawn from a curated set; swipe/tap; explanation after each answer | 2–3 min |
| 8 | `pipeline-snake` | Pipeline Snake | Snake eats commits, avoids failing tests | 1–5 min |
| 9 | `code-typer` | Code Typer | Type a code snippet; live WPM and accuracy; Python / TypeScript / Bash / YAML | 30–60 s |
| 10 | `scale-it` | Scale It! | Place components on a canvas within a budget, run a traffic simulation, hit the latency target; 5 levels | 5–10 min |

Game-specific notes:

- **Techle:** curated list of about 300 five-letter tech words. Valid guesses come from that list plus a larger allowed-guess list. The day's word is chosen from the date, so everyone gets the same puzzle. Share text contains only the puzzle number and emoji grid.
- **Terminal CTF:** fully simulated — a pure command parser over an in-memory file system (`ls`, `cd`, `cat`, `grep`, `find`, `base64 -d`, `ssh <host>` to switch fake hosts, `help`, `hint`, `submit`). No `eval`, no network, no real shell. When both the CTF and the existing `sufyanctl` terminal are enabled, `sufyanctl` gains a `ctf` command that opens the game.
- **Phish or Legit?:** content uses fictional company names and domains only (no real brand trademarks). About 30 items so 10-round games don't repeat quickly.
- **Code Typer:** fixed snippets shipped with the game; typed text is only compared, never executed.
- **Scale It!:** the simulation is a simple per-component capacity and latency model computed per tick, not individual request objects. Components can be placed with the keyboard (select a component, then a slot) as well as by dragging.
- **Firewall Defender / Packet Runner / Snake / Tetris / On-Call Hero:** canvas-rendered with a fixed-timestep loop.

## Architecture

```
src/arcade/
  registry.ts          # id, title, blurb, icon, controls, playLength, load: () => import('./games/<id>')
  ArcadeLauncher.tsx   # modal: picker or direct launch, deep-link handling
  ArcadeSection.tsx    # page section with game cards
  ArcadeNavButton.tsx
  useArcadeSettings.ts # reads enableArcade / arcadeGamesEnabled / arcadeFeaturedGame from effective settings
  engine/
    useGameLoop.ts     # requestAnimationFrame, fixed timestep, pause on hidden/blur
    canvas.ts          # theme palette from CSS variables, re-read on theme change; light/dark render styles
    input.ts           # keyboard + touch/pointer/swipe mapping, on-screen control layouts
    viewport.ts        # fit logical play area to container, DPR, orientation, visualViewport
    scores.ts          # localStorage `arcade:best:<id>`, validated and clamped, try/catch
  games/<id>/
    logic.ts           # pure game rules (no DOM) — unit tested
    <Game>.tsx         # rendering + input wiring
    content.ts         # word lists, snippets, missions, emails (where relevant)
```

Shared game contract:

```ts
type ArcadeGameProps = {
  onExit: () => void;
  onFinish: (score: number) => void;
  reducedMotion: boolean;
};
```

- Each game is its own lazily loaded chunk; a disabled game's code is never downloaded. The main bundle only gains the registry, nav button, section, and launcher shell.
- No new runtime dependencies. Everything is React + canvas + existing `motion` and `lucide-react`.
- The command palette, navbar, and page layout read `useArcadeSettings` the same way they read other `enable*` flags today.

## Telemetry

Only when `enableSiteTelemetry` is on, through the existing engagement beacon:

- `arcade_open` (entry point: nav / palette / section / deep link)
- `game_start` (game id)
- `game_end` (game id, score bucket, duration bucket)

The event names are added to the existing allowlist. Owner Insights gets an "Arcade" card: opens, plays per game, average duration. No raw scores or free text are sent.

## Security

- Games make no network requests and never execute visitor input (no `eval`, `new Function`, or `innerHTML`).
- localStorage holds only best scores and Techle's daily progress; values are parsed defensively and clamped.
- No change to the Content Security Policy is needed (canvas and inline SVG only).
- The share action copies text to the clipboard; it never opens third-party URLs automatically.

## Performance budget

- Main bundle growth: ≤ 8 KB gzipped for the arcade shell.
- Each game chunk: ≤ 40 KB gzipped (Scale It! and Terminal CTF: ≤ 60 KB).
- `ci:bundle-size` is extended to check the arcade chunks.
- Game loops stop completely when paused or closed.

## Testing

- **Unit (Vitest):** each `logic.ts` — collisions and scoring (runner, shooter, snake, tetris), Techle letter evaluation including repeated letters, CTF command parsing and mission completion, Scale It! simulation maths, score storage sanitizing.
- **Settings:** sanitize and public-slice tests in `ownerGovernance.test.ts`; Firestore rules tests for valid/invalid arcade fields and old docs without them.
- **E2E (Playwright):** arcade hidden when off; single-game direct launch; picker with several games; disabled game deep link ignored; palette entries match enabled games; axe scan of the launcher and one game; reduced-motion run.
- **Device and theme matrix (Playwright):** every game runs on a phone (390×844, touch), tablet (820×1180, touch), and laptop (1440×900, keyboard) project, each in light and dark theme. For each combination the test starts the game, performs a scripted input (tap, swipe, or key press), confirms the game reacts (score or state changes), confirms no control is cut off or overlapped by the on-screen controls, and saves a screenshot for visual review. Phone landscape and an orientation change mid-game are covered for the canvas games.
- **Theme switch:** one test per canvas game switches theme mid-game and confirms the game keeps running and the colours change.
- **Contrast:** axe colour-contrast checks run on the start and game-over screens in both themes.

## Delivery phases

Each phase ships as its own release/PR.

1. **Platform + 2 games:** settings, console group, rules, entry points, launcher, section, telemetry, Packet Runner, Techle.
2. **Quick wins:** Firewall Defender, On-Call Hero, Phish or Legit?, Code Typer.
3. **Classics + CTF:** Pipeline Snake, Container Tetris, Terminal CTF (with the `sufyanctl` hook).
4. **Showpiece:** Scale It!

The arcade stays off on the live site until the owner enables it, so each phase can be deployed safely before the next one is finished.

## Out of scope

- Public leaderboards, accounts, or nicknames.
- Multiplayer.
- Translating game content (word lists, snippets, emails) into other languages.
