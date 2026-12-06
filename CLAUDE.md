# Fretwork

Mobile-first scale and fingering visualizer (Vite + React). See README.md for
features and development, DECISIONS.md for decisions and the roadmap, and
`.claude/skills/run-fretwork/` for running and screenshotting the app.

## Design

- **Read DESIGN.md before any UI work.** It is the source of truth for colors,
  type, layering, motion and voice. Its YAML tokens are mirrored for code in
  `src/design.js` (a test keeps the colors in sync); use those tokens for any
  surface you build or rebuild. The older `THEMES` palette in `src/fretwork.jsx`
  still drives the screens not yet rebuilt.
- **After every UI change, run DESIGN.md's "Critique gate" checklist** against
  light and dark screenshots of the changed screen. Fix any "no" before calling
  the change done.
- Lint DESIGN.md after editing it: `npx @google/design.md lint DESIGN.md`
  (0 errors expected; see DECISIONS.md for the known warnings).
