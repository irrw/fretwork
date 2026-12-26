# Fretwork

A mobile-first scale and fingering visualizer for mandolin, guitar, ukulele, and 5-string banjo.

## Features

- Clean, minimal UI focused on the fretboard itself
- Four instruments with common tunings each, including 5-string banjo with its short 5th (drone) string, plus your own: the + chip in the ••• sheet's Tuning row steps each string up or down from the current tuning
- Responsive fretboard scaling (fills available vertical space on tall/desktop viewports, and shrinks to fit narrow windows such as iPad Split View)
- Customizable scale list (hide/show modes, preview unavailable scales)
- Box position selection (two-tap anchoring for full width control; a fret-0 button lets a box include the open strings)
- Highlight by string (tap a string's open note to focus it, alone or intersected with a box)
- Notes outside the focused box/strings fade so the focus area stands out
- Diatonic double-stop overlay (thirds and sixths) within the focus area
- Label modes: note names and intervals (scale degrees), plus an experimental finger-position mode
- Scale loop (beta, from the mode dropdown in the bottom bar): plays the scale in the focus area at a set tempo with a click, lighting up each note as it sounds; tap a note to hear it
- Dark and light themes
- Two-step onboarding tooltip for box selection (with "don't show this again")
- Persistent settings (localStorage)
- Installable as an app (PWA) with offline support and automatic updates
- Share Fretwork with a QR code (••• sheet): a friend scans it to open the app, and gets a one-time install hint

## Local development

```bash
npm install
npm run dev
```

Then open http://localhost:5173/ in your browser (Vite's default port).

`npm test` runs the unit tests (Node's built-in runner, currently covering the double-stop logic in `src/doubleStops.js`). CI runs `npm test` and `npm run build` on every PR.

## Building for production

```bash
npm run build
npm run preview  # preview the build locally
```

The output is in the `dist/` folder, ready for deployment.

## Deployment

This repo is connected to [Vercel](https://vercel.com/): it deploys `main` to production on every push and builds a preview URL for every pull request automatically — no workflow config needed on this side.

A separate GitHub Actions workflow (`.github/workflows/ci.yml`) runs `npm run build` on every PR as an independent build check.

## Making changes

`main` is protected — direct pushes are rejected, changes go through a branch + PR:

```bash
git checkout -b your-branch-name
# make changes, commit
git push -u origin your-branch-name
gh pr create
```

Opening the PR triggers two automatic checks: the `ci.yml` build check (must pass before merge is allowed) and a Vercel preview deploy (a live URL for that branch — useful for checking on an actual phone before it's live). Once the build check is green:

```bash
gh pr merge --squash --delete-branch
```

Merging to `main` auto-deploys to production via Vercel within a minute or two — no manual deploy step.

## Support

Fretwork is free and open source. If it helps your playing, you can support it through [GitHub Sponsors](https://github.com/sponsors/irrw) or [Ko-fi](https://ko-fi.com/reynastudio). In the app, tap **Buy me some strings** at the bottom of the ••• sheet.

## Architecture

See `DECISIONS.md` for product decisions, intent, and design rationale.
