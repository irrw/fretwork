---
version: alpha
name: Fretwork
description: Fretboard scale visualizer for guitar, mandolin and ukulele. A luthier's bench — elegant, crafted, thoughtfully detailed — rendered quietly so the music data is the one loud thing.
colors:
  light:
    page: "#F6F1E7"
    surface: "#FFFFFF"
    ink: "#1C1714"
    ink-muted: "#5F5447"
    rule: "#D9CFBF"
    board: "#EFE2CB"
    board-none: "#F6F1E7"
    fret: "#B9B4AA"
    nut: "#D9CCB2"
    inlay: "#A99F8F"
    brass: "#8F6418"
    on-brass: "#FFFFFF"
    teal: "#1F7F77"
    accent: "#1C1714"
    on-accent: "#FFFFFF"
    scrim: "#1C171473"
  dark:
    page: "#14100D"
    surface: "#24201C"
    ink: "#F1EBE1"
    ink-muted: "#B3A795"
    ink-muted-overlay: "#C2B8A8"
    rule: "#3A3029"
    board: "#2F1E17"
    board-none: "#14100D"
    fret: "#6E675E"
    nut: "#7A7064"
    inlay: "#6C5F57"
    brass: "#D3A045"
    on-brass: "#14100D"
    teal: "#46AFA5"
    accent: "#F1EBE1"
    on-accent: "#14100D"
    scrim: "#00000099"
typography:
  display:
    fontFamily: Newsreader
    fontSize: 28px
    fontWeight: 500
    lineHeight: 1.15
  title:
    fontFamily: Newsreader
    fontSize: 22px
    fontWeight: 500
    lineHeight: 1.2
  body:
    fontFamily: IBM Plex Sans
    fontSize: 16px
    fontWeight: 400
    lineHeight: 1.55
  body-sm:
    fontFamily: IBM Plex Sans
    fontSize: 14px
    fontWeight: 400
    lineHeight: 1.5
  label:
    fontFamily: IBM Plex Sans
    fontSize: 14px
    fontWeight: 500
    lineHeight: 1.2
  note:
    fontFamily: IBM Plex Sans
    fontSize: 14px
    fontWeight: 500
    lineHeight: 1
    fontFeature: "\"tnum\" 1"
  caption:
    fontFamily: IBM Plex Sans
    fontSize: 12px
    fontWeight: 400
    lineHeight: 1.4
rounded:
  sm: 6px
  md: 10px
  lg: 14px
  full: 9999px
spacing:
  xs: 4px
  sm: 8px
  md: 12px
  lg: 16px
  xl: 24px
  2xl: 32px
  tap: 44px
motion:
  feedback:
    duration: 120ms
    delay: 0ms
    timingFunction: ease-out
  reveal:
    duration: 180ms
    delay: 0ms
    timingFunction: ease-out
  sheet:
    duration: 200ms
    delay: 0ms
    timingFunction: cubic-bezier(0.2, 0, 0, 1)
  dialog:
    duration: 280ms
    delay: 0ms
    timingFunction: cubic-bezier(0.2, 0, 0, 1)
components:
  note-root:
    backgroundColor: "{colors.light.brass}"
    textColor: "{colors.light.on-brass}"
    typography: "{typography.note}"
    rounded: "{rounded.full}"
    size: 30px
  note-scale:
    backgroundColor: "{colors.light.surface}"
    textColor: "{colors.light.ink}"
    borderColor: "{colors.light.teal}"
    borderWidth: 2px
    typography: "{typography.note}"
    rounded: "{rounded.full}"
    size: 30px
  note-open-out:
    textColor: "{colors.light.ink-muted}"
    typography: "{typography.note}"
  fretboard:
    backgroundColor: "{colors.light.board}"
    fretColor: "{colors.light.fret}"
    fretWidth: 2.5px
    nutColor: "{colors.light.nut}"
    inlayColor: "{colors.light.inlay}"
    inlayShape: diamond
  bottom-bar:
    backgroundColor: "{colors.light.page}"
    textColor: "{colors.light.ink}"
    borderTopColor: "{colors.light.rule}"
    height: 64px
  chip:
    textColor: "{colors.light.ink}"
    borderColor: "{colors.light.rule}"
    typography: "{typography.label}"
    rounded: "{rounded.full}"
    height: 44px
  button-primary:
    backgroundColor: "{colors.light.accent}"
    textColor: "{colors.light.on-accent}"
    typography: "{typography.label}"
    rounded: "{rounded.md}"
    height: 48px
  button-secondary:
    textColor: "{colors.light.ink}"
    typography: "{typography.label}"
    height: 44px
  menu-sheet:
    backgroundColor: "{colors.light.surface}"
    textColor: "{colors.light.ink}"
    rounded: "{rounded.lg}"
    padding: 16px
  dialog:
    backgroundColor: "{colors.light.surface}"
    textColor: "{colors.light.ink}"
    rounded: "{rounded.lg}"
    padding: 24px
  scrim:
    backgroundColor: "{colors.light.scrim}"
---

# Fretwork

Components reference light-mode tokens; in dark mode, resolve the same names under `colors.dark`.

## Overview

Fretwork is a luthier's bench: elegant, crafted, thoughtfully detailed. It is **quiet with one loud moment** — the music data (root notes, active highlights, playback) is loud; everything else recedes.

Character comes from three places, never from decoration:

1. **The fretboard is the hero.** Obsess over note circle size, fret and string weights, nut, inlays, spacing.
2. **Editorial type.** Newsreader used with confidence for titles and scale names; IBM Plex Sans for everything functional.
3. **A player's voice.** Copy is written player to player ("Buy me some strings"), not product-speak.

### The three tiers

Every element belongs to exactly one tier. Decide the tier before designing.

| Tier | What | Stance |
|---|---|---|
| 1. Music | Fretboard, notes, highlights, playback visuals | Leans literal: inspired by handmade instruments. But subdued — it is the canvas for the visualizations. |
| 2. Primary UI | Bottom bar, mode toolbars | Stays out of the way. Matches the page; belongs to the instrument's world. |
| 3. Secondary UI | Menus, sheets, dialogs | Servile and utilitarian. On brand but not bound to the metaphor. Accessibility first. Help the user choose and get back to the music. |

The metaphor's literalness is **per tier**: literal-leaning in tier 1, related in tier 2, absent in tier 3 (where only the spirit — care, precision — carries over).

## Colors

- **Page** is maple (light) or ebony (dark). These are settled; do not "warm up" or "freshen" them.
- **Board** is a low-contrast wood nod: `board` maple-toned in light, rosewood-toned in dark. Target reaction: *"I see the nod to the wood, but it's not distracting from the scales."* Too much contrast is the failure mode; never put a dark wood on the light page or a bright wood on the dark page. `board-none` (no neck color, board = page) is the acceptable fallback.
- **Brass is music only.** Root notes and music data (active box anchor, playback position). Never on buttons, chrome, borders, icons or decoration.
- **Teal** rings in-scale notes. Also music only.
- **Accent (tier 3) is ink.** Primary buttons and selected states in menus use an ink fill with `on-accent` text. No brass, no teal.
- **Dark mode tier 3 secondary text** uses `ink-muted-overlay` to meet AAA on `surface`.

Verified contrast (WCAG 2.2): ink/page ≥15:1 both modes; note labels on root ≥5.2:1 (light) and 8:1 (dark); teal ring vs board ≥3.7:1; brass vs board ≥4.1:1 (light) and 6.7:1 (dark); tier 3 body and secondary text ≥7:1. Frets and inlays are intentionally low contrast (decorative); position is always readable from fret numbers and note circles.

## Typography

- **Newsreader 500** — display and titles: dialog titles, scale names, section headings. Sentence case. One title per surface.
- **IBM Plex Sans** — body, labels, chips, note letters (tabular figures).
- Minimum size 12px (captions only). Body 16px. Note letters 14px/500.
- No ALL-CAPS tracked labels. No third typeface. No italic for emphasis in UI.

## Layout

- **Tight chrome, airy board.** Toolbars and chips are compact; the fretboard gets generous space.
- 4px grid. Tap targets ≥44px, including frets and chips (the visual can be smaller; the hit area cannot).
- Vertical board, nut at top, frets scroll down. Respect safe-area insets.

## Elevation & Depth

Layer order, bottom to top:

1. Fretboard (tier 1)
2. Bottom bar and mode toolbar (tier 2)
3. Menus/sheets (tier 3) — may cover the fretboard
4. Scrim + dialog (tier 3) — always topmost

Rules:

- **A modal is always on top.** Nothing — menus, coach marks, tooltips, toasts — may render above an open dialog or be tappable behind it.
- **Scrim tap dismisses without a choice.** The dialog records no decision and may show again next time.
- **Max one overlay at a time.** Opening a dialog closes any open menu and suppresses coach marks.
- No drop shadows for decoration. Separation comes from surface color, the rule hairline and the scrim.

## Shapes

- Note circles: full round, 30px visual.
- Chips: full round. Buttons: `rounded.md`. Sheets and dialogs: `rounded.lg` (top corners only for bottom sheets).
- Inlays: diamonds. Frets: nickel, 2.5px. No binding.

## Motion & Micro-interaction

Motion must convey an action, expectation, or input. Cosmetic motion is banned in every tier.

- **Tier 1 (music):** the one place glow and pulse are allowed, because they carry meaning — beat pulses synced to tempo, an undulating glow on the expected next choice, color illumination of played notes, movement from fret to fret.
- **Tier 2 (toolbars):** feedback only — beat pulse on the metronome, knob rotation, radial spinner. **No** toggle slides, bounces, or decorative transitions.
- **Tier 3 menus:** minimal and fast (`sheet`, 200ms). Speed is the point.
- **Tier 3 dialogs:** deliberately unhurried (`dialog`, 280ms). Give content room to be read; do not rush the user off a "support the creator" ask.
- **Reduced motion:** swap to static equivalents — pulses become instant color/weight steps on the beat, glows become a static ring. Meaning kept, movement removed.

## Voice & Content Strategy

- Player to player. Warm, plain, specific to the instrument. "Buy me some strings", not "Support our product".
- Sentence case. Verbs first on buttons. No "simply", "just", "seamless", exclamation marks.
- Dialogs may take a short paragraph to explain an ask honestly. Menus use labels only.
- No filler lines ("More features coming soon"). If it isn't actionable, cut it.

## Components

### Interaction model

- **Global (every mode):** instrument, key (picked first), labels (changeable any time), box selection (highlights a region of the board).
- **Modes (mutually exclusive):** Explore (base view), Double-stops (layers over Explore, with its own toolbar), Loop playback (own toolbar; plays the highlighted notes in order).
- The bottom bar has a **mode picker** that always names the current mode. Picking another mode swaps the toolbar and exits the previous mode.
- Global state persists across modes; each mode remembers its own last state (double-stop interval, tempo).

### Notes

- Root: brass fill, `on-brass` letter. In-scale: surface fill, teal 2px ring, ink letter. Out-of-scale open string: bare muted letter.
- Root vs in-scale differ by **fill vs ring**, not hue alone — color is never the only signal.

### Bottom bar and toolbars

- Background = page, hairline top rule. Chips are outlined, ink text.
- One toolbar visible at a time (the current mode's).

### Menus (sheets)

- Rise from the bottom bar, cover the board, never a dialog.
- Selected option = ink fill. One decision per sheet; close on choice.

### Dialogs

- Centered, `surface`, Newsreader title, Plex body.
- **One primary action** (ink fill). Alternatives are secondary text buttons.
- Close via ✕ and scrim tap (no decision recorded).

## Do's and Don'ts

**Hard bans — never ship these:**

1. **Equal-weight dual CTAs.** One primary per surface; the rest are secondary/text.
2. **Brass outside music.** No brass buttons, borders, icons, or backgrounds.
3. **Template cards.** No icon + title + description + arrow rows as a default list pattern.
4. **Decorative effects.** No gradients, glows, shadows, or blur unless they carry meaning (tier 1 cues, the modal scrim).

**Also don't:**

- Stack overlays, or let anything sit above or be tappable behind a dialog.
- Use high-contrast wood on the board.
- Animate a toggle, a chip, or a sheet for flair.
- Add ALL-CAPS labels, a third typeface, or filler copy.

**Do:**

- Decide the tier first, then design.
- Let the board breathe; keep chrome tight.
- Pass WCAG 2.2 AA everywhere, AAA for tier 3 text, 44px targets.

### Critique gate (run after every UI change)

Screenshot the changed screen in light and dark, then answer each with yes/no and fix any "no" before calling the change done:

1. Is every element assigned to one tier, and styled for that tier?
2. Is brass used only on music data?
3. Is there exactly one primary action on each surface?
4. Are there no template cards, decorative effects, or cosmetic motion?
5. Is the board subtle, not contrasting, in both modes?
6. Is nothing above or tappable behind an open dialog?
7. Does all text meet contrast (AA; AAA in tier 3), and are all targets ≥44px?
8. Does the copy sound like a player, with no filler?
