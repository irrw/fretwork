# Custom tunings (spec)

Status: **built** (Dec 26 2026; see "As built" at the end). Entry method and edit flow decided by iván on Dec 7 2026; range and starting tuning on Dec 9. No open questions. Requested by iván on Dec 7 2026: players
have asked to make their own tunings. A **+** button at the end of the tuning
chips opens a form; the saved tuning shows as another chip. This spec
supersedes the "Custom tunings (idea)" notes in DECISIONS.md and answers the
questions listed there.

## Where it lives today

- Tunings are plain data in `src/music.js`: `INSTRUMENTS[key].tunings` maps a
  name to the open strings, low to high as drawn. A string is a note name, or
  `{ note, startFret }` for banjo's short 5th string.
- Real pitch comes from `INSTRUMENTS[key].octaves` (per tuning, with a
  `default`), joined in `tuningStrings()`. Playback, the scale loop and the
  double-stop pitch order (`bottom`/`top` on re-entrant tunings) all read it.
- The picker is the Tuning row of chips in the ••• sheet (`OptionGrid` in
  `src/fretwork.jsx`). The chosen name is saved as `tuningName` in
  `fretwork.prefs.v1`; an unknown name falls back to the instrument's first
  tuning.

## What changes

### 1. The + chip

- A 44px round icon chip with a plus, last in the Tuning row, labelled
  "Add a tuning" for screen readers.
- Custom tunings sit after the built-ins, in the order they were made, as
  plain chips. Selected = ink fill with `on-accent` text (DESIGN.md: no brass
  in tier 3). The Tuning row is rebuilt to DESIGN.md as part of this work:
  sentence-case group label ("Tuning", not mono caps), 44px chips.
- When the instrument has at least one custom tuning, a caption under the row
  reads "Tap your tuning again to edit or delete it." It goes away after the
  first edit (flag in prefs).

### 2. The form

Tapping + swaps the ••• sheet's content for a **New tuning** view in the same
sheet (back chevron, Newsreader title). It is not a dialog: one overlay at a
time, and the neck above stays visible so the player sees what they're
building. The sheet grows to fit; on short phones it scrolls.

**Entering notes. Decided (iván, Dec 7 2026): option A, one stepper column per string.**

- Columns read left to right, low to high, matching the strings on the neck.
  Each column: a + button, the note, a − button, how far it has moved
  ("−2", "+1"), and the string number ("6 low" … "1 high").
- The form **starts from the selected tuning** (decided, iván, Dec 9 2026). Each tap moves the string one
  semitone and keeps its real pitch, so stepping the low E of Standard down
  two gives D2, not "some D". This is how the octave question in
  DECISIONS.md gets answered: the player never types an octave, and Playback
  sounds right.
- Range per string (decided, iván, Dec 9 2026): up to 7 semitones down and 5 up from that string's
  pitch in the instrument's first built-in tuning (Standard on guitar). The button at the limit is
  disabled with a muted style. That covers the common alternate and
  down-tuned setups without letting a string go somewhere it can't.
- Changed strings get an underline, so the change isn't shown by color
  alone.
- Notes use the app's sharp spelling (`NOTES`), shown with ♯.

Options considered (mocked up):

| | How notes go in | Trade-off |
|---|---|---|
| **A (chosen)** | Steppers per string, from the current tuning | Real pitch kept, no keyboard. A big retune takes several taps. |
| **B** | Type the letters ("DADF#AD") | Fast if you know the letters. The keyboard covers the neck, `#`/`b` parsing is fiddly, octave guessed (nearest to standard). |
| **C** | Tap a string, pick from a 12-note grid | Clear. More taps, octave guessed. |

**Name.** Optional text field, up to 24 characters. Empty names it by its
notes, low to high, with the banjo drone in lower case ("CGDGCE",
"gCGCD"). Names must be unique within the instrument (built-ins included);
a clash shows "You already have a tuning called Open C6."

**Validation.**

- Same notes and octaves as an existing tuning (built-in or custom): no new
  chip. The note under the steppers reads "Same notes as DADGAD. Saving
  selects it instead." and the button reads "Use DADGAD".
- Unchanged from the starting tuning: the save button stays disabled.
- Limit: 12 custom tunings per instrument. At the limit the + chip is
  replaced by a caption, "Delete one to add another."

**Buttons.** One primary ("Save tuning"), and Cancel as a text button
(DESIGN.md: one primary per surface). Save selects the new tuning, returns
to the ••• sheet and leaves it open, so the player sees the chip land. The
back chevron and Cancel discard without asking.

**Live preview.** The neck does not change while stepping; it changes on
save. A live preview would mean a temporary tuning that the rest of the app
(Playback, double stops) has to treat as real, for little gain.

### 3. Edit and delete

**Decided (iván, Dec 7 2026): tap the selected chip again.**


- Tapping a custom chip that is already selected opens the same form as
  **Edit tuning**, filled in. Built-ins open nothing (they stay fixed, so
  there's always a known-good tuning).
- Save changes keeps the chip's position. Editing to match another tuning
  shows the same "Same notes as…" message and the button reads "Use Open D",
  which selects it and leaves the custom one unchanged.
- **Delete tuning** is a text button in place of Cancel. It deletes at
  once, returns to the ••• sheet with the instrument's first tuning selected
  (if the deleted one was active), and shows a toast "Deleted Open C6" with
  **Undo** for 6 seconds. No confirm dialog.
- Considered and not chosen (mocked up): a pencil edit mode on the Tuning row with a pencil
  on each custom chip, like the scale list.

### 4. Per instrument

- A custom tuning belongs to one instrument and has that instrument's string
  count: 6 columns on guitar, 5 on banjo, 4 on mandolin and ukulele.
- **Banjo:** the 5th (drone) string keeps `startFret: 5`; only its note
  changes. Its column is labelled "5 short".
- **Ukulele:** re-entrant Standard works with no special case, because the
  stepper moves each string from its own real pitch (G4 stays above C4).
- **Mandolin:** each column is a course (a pair tuned in unison), same as the
  built-ins.
- Switching instruments shows that instrument's customs only.

### 5. Saved data

Stored in `fretwork.prefs.v1` under a new key, so nothing else changes shape:

```js
customTunings: {
  guitar: [
    { id: "c-k3x9", name: "Open C6", strings: [
      { note: "C", octave: 2 }, { note: "G", octave: 2 }, { note: "D", octave: 3 },
      { note: "G", octave: 3 }, { note: "C", octave: 4 }, { note: "E", octave: 4 } ] },
  ],
  banjo: [
    { id: "c-p2a1", name: "gCGCD", strings: [
      { note: "G", octave: 4, startFret: 5 }, { note: "C", octave: 3 }, ... ] },
  ],
}
```

- Each string stores its own octave, so `tuningStrings()` doesn't need an
  `octaves` entry for customs. `tuningName` keeps working by name; a stable
  `id` lets a rename keep the selection.
- `tuningStrings()` gains a lookup that merges built-ins and the current
  instrument's customs; the reset effect in `fretwork.jsx` (which checks the
  saved tuning is valid) uses the same merged list.
- Bad or partial saved data (wrong string count, unknown note) is dropped on
  load, quietly, like the rest of prefs.
- Not shared through the QR code (that shares the app, not state).

### 6. Everything else just works

Double stops (#30, #35), chord fills (#39), Playback tunes (#41) and the
scale loop already read strings and octaves from `tuningStrings()`, so they
work on custom tunings with no changes. Tests to add: a custom tuning in the
double-stops matrix test, a tune fitted to a custom tuning, prefs round-trip
and bad-data drop, and the stepper range limits.

## Mockups

[`mockups/index.html`](mockups/index.html), rendered light and dark. Frames:
the + chip and a custom chip in the ••• sheet; option A, chosen (with the duplicate
message, and with a name); option B; option C; edit (chosen); pencil
mode (not chosen); banjo.

![Custom tunings, light](mockups/custom-tunings-light.png)
![Custom tunings, dark](mockups/custom-tunings-dark.png)

## Out of scope

- Editing, hiding or reordering built-in tunings.
- Capo (a different feature: it moves the nut, not the strings).
- More strings than the instrument has (7-string guitar, 6-string banjo).
- Importing or sharing tunings by link.

## Open questions

None. iván settled the last two on Dec 9 2026: the stepper range stays at
7 semitones down and 5 up, and the form starts from the selected tuning.

## As built (Dec 26 2026)

Code: `src/customTunings.js` (pure data: stepping, limits, names, duplicate
and name checks, saved-data cleanup), `src/tuningForm.jsx` (the form), and
the Tuning row and handlers in `src/fretwork.jsx`. Tests:
`src/customTunings.test.js`, plus a custom-tuning case for every instrument
in `src/tunes.test.js`. Built on the ••• sheet rebuild (#49), so the chips
are its `choiceChip`s.

Where the build differs from the text above:

- **Stepper range** is 7 below the lowest and 5 above the highest pitch each
  string has across the instrument's built-in tunings. For guitar that is
  Drop D's D2 at the bottom rather than Standard's E2. Without it, ukulele's
  Baritone (D3 G3 B3 E4, an octave and more below Standard's high G) would
  start the form outside its own range.
- **Undo** is an inline line under the Tuning row ("Deleted Open C6 ·
  Undo"), shown for 6 seconds, instead of a floating toast. It stays inside
  the sheet, so nothing stacks over it (DESIGN.md: one overlay at a time).
- Tuning selection is still saved by name (`tuningName`); renaming the
  selected tuning updates it. The `id` keeps edits and Undo pointing at the
  right entry.
- The "Tap your tuning again" hint goes away the first time a custom tuning
  is opened for editing (`tuningEditTipSeen` in prefs).

![Built, light](built/custom-tunings-built-light.png)
![Built, dark](built/custom-tunings-built-dark.png)
