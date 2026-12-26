# Playback: play a tune and light up the notes (spec, experimental)

Status: **built as Experimental** (Dec 7 2026, same PR as this spec). Side
quest requested by iván on Dec 6 2026. Code: `src/tunes.js` (ABC → events,
fitting, fingering, double-stop lookup), `src/tunes/` (the ABC files and the
list), the tune path in `src/scaleLoop.js`, and the toolbar and Play sheet in
`src/fretwork.jsx`. Tests: `src/tunes.test.js`.

## The idea

Piano learning tools light up the key you're meant to press. Fretwork can do
the same on the neck: pick a tune, hit play, and each note lights up on the
fretboard as it sounds, the way Loop playback already lights up the scale. When
the tune plays two notes at once and they form a double stop, both light up in
the double-stop chord colors.

It builds on what has shipped:

- **Loop playback** (`src/scaleLoop.js`, #29): Web Audio pluck synth,
  look-ahead scheduling on the audio clock, count-in, click, speed trainer,
  and the note that's sounding pops and glows on the neck.
- **Double stops** (`src/doubleStops.js`, #30, #35, #36) with chord-colored
  fills (#39, open at the time of writing): which pairs of notes are 3rds and
  6ths, and which chord (I, IV, V…) each belongs to.
- **Mode dropdown** in the bottom bar (#38): Explore, Double stops, Loop
  playback. Double stops and Loop can run together.
- **DESIGN.md**: playback visuals are tier 1 (music), so glow and pulse are
  allowed there because they carry meaning; the toolbar is tier 2; sheets are
  tier 3.

## What changes

### 1. "Loop playback" becomes "Playback"

The mode is renamed **Playback**. What it plays is a choice inside the mode:

- **Scale loop**: today's behavior, unchanged (the highlighted notes, in
  order, over and over). With no frets or strings selected it plays one
  octave from the lowest root, each note at its lowest fret, so it stays in
  open position (about frets 0–5). This is on purpose (iván, Dec 9 2026): it
  does not follow double stops' "no box = whole neck" rule. Select a box to
  loop higher up the neck.
- **A tune**: one of the bundled presets. Later, tunes the player adds.

The mode sheet keeps three rows (Explore, Double stops, Playback). The
mode chip says "Playback". Double stops and Playback can still run together,
with the same stacking (Playback toolbar at the bottom).

Saved preferences: `fretwork.prefs.v1` keeps the `loop` key for the shared
settings (BPM, click, count-in, trainer) so nobody loses them, and gains
`loop.source`: `"scale"` (default, so existing users see no change) or a
tune id such as `"soldiers-joy"`.

### 2. Picking a tune

**Decided (iván, Dec 7 2026): option A, a tune chip in the Playback
toolbar.** Left to right, the toolbar reads: **tune chip, Play, tempo
controls** (−, BPM, +), then the settings button. Tapping the tune chip opens
a **Play** sheet: Scale loop first, then a "Tunes" group; it closes on pick.

- The tune chip comes first because it says *what* will play before the
  player reaches for Play. With Scale loop as the source it reads "Scale".
- The chip takes the room left over and truncates long titles on narrow
  phones ("Turkey in the…"); the full title is in the sheet.
- Tap tempo moves from the toolbar into the settings panel to make room.
- Keeps one toolbar row, so the neck keeps its height (core priority 1), and
  the Mode sheet stays at three choices. User-added tunes get an "Add a
  tune" row at the bottom of the Play sheet later.

Options considered (mocked up in [`mockups/`](mockups/), light and dark):

| | Where the tune is picked | Why not |
|---|---|---|
| **A (chosen)** | Tune chip in the Playback toolbar, opening a Play sheet. | |
| **B** | A strip of tune chips stacked above today's transport. | Costs a second toolbar row (about 60px of neck). |
| **C** | Tunes listed under Playback in the Mode sheet. | The Mode sheet grows with every tune and mixes modes with content. |

![Options, dark](mockups/playback-options-dark.png)
![Options, light](mockups/playback-options-light.png)

### 3. Playing a tune

- **Play** works as today: count-in (if on), then the tune. It repeats until
  stopped, like the scale loop. The speed trainer (+5 BPM every 2 passes)
  applies to tunes too; it's how players work a tune up to speed.
- **Tempo**: the first time a tune is picked, BPM comes from its `Q:` field
  (100 for Soldier's Joy). After that the tune remembers the last BPM the
  player used for it.
- **Settings that don't apply to tunes** (notes per beat, direction, time
  signature) hide while a tune is the source. The tune's own meter drives the
  beat dots.
- **Where you are**: there's no room for beat dots in the one-row toolbar,
  so the position ("A part · bar 3 of 8") shows as a caption in the Play
  sheet and the beat pulses on the Play button. Settle the exact spot during
  the build's Critique gate.
- **Key**: picking a tune sets the key and scale from its `K:` field
  (`K:D` → D Major, `K:A Mix` → A Mixolydian), so the scale on the neck is
  the tune's scale and every tune note has a token to light. See open
  question 2 for what happens when the player changes key afterward.

### 4. What lights up

- **The note sounding now** looks exactly like Loop playback today: the token
  scales up with a brass ring and glow (brass is allowed: playback position
  is music data).
- **The next note** gets a quiet dashed brass ring, the "keys that light up
  before you press them" part of the piano idea. DESIGN.md allows "an
  undulating glow on the expected next choice"; v1 uses a static ring, and
  with reduced motion it stays static anyway. (Open question 4.)
- **Two notes at once** (an ABC chord such as `[F2d2]`):
  - If the two positions form a double stop (a 3rd or 6th that
    `computeDoubleStops` would draw on that instrument: same string-span
    rules, same 4-fret stretch limit), both notes fill with the chord color
    and the connecting line is drawn, matching PR 39's fills.
  - The chord color comes from the tune's chord symbol in effect (`"A"` over
    a D tune = V, magenta), as long as both notes belong to that chord. If
    there's no chord symbol, it isn't one of the double-stop chips (for
    example the ♭VII `G` chord in Old Joe Clark), or the pair isn't in it,
    fall back to the pair's first chord from `computeDoubleStops`, then to
    the plain double-stop line color.
  - If the two notes aren't a 3rd or 6th (a 5th, an octave, a drone), both
    light with the normal playback ring, no line.
- This works whether or not Double stops mode is on. If it is on, its pairs
  stay drawn underneath and the lit pair sits on top.

Code impact: `useScaleLoop` exposes one `playingKey` today. It becomes
`playingKeys` (a set), plus `nextKeys` and `playingPair` (the pair object and
chord color, or null).

### 5. Fingering: where each note goes on the neck

ABC says which pitches to play, not where. A tune needs one position
(string, fret) per note, chosen once when the tune, instrument, tuning or
focus area changes, never during playback.

- **Candidates**: every (string, fret) on the neck that sounds the pitch.
- **Choose the path** with a shortest-path pass over the whole tune (Viterbi):
  the cost of moving from one note to the next is the fret distance from the
  current hand position, plus a small cost for changing strings, plus a
  larger one for shifting position. Open strings are cheap in first position,
  the way bluegrass mandolin and guitar play these tunes.
- **Double stops**: the two notes must sit on different strings, and on a
  valid double-stop string span for the instrument where one exists (guitar
  6ths skip a string).
- **Focus area**: if a fret box and/or strings are selected, positions inside
  it are strongly preferred, so a player can practice a tune "up the neck".
  Notes that don't fit fall back to the nearest position outside, at full
  strength, so nothing silently disappears.
- **Range**: if a tune goes below the instrument's lowest note or above its
  15th fret, shift the whole tune by octaves until it fits. Mandolin (fiddle
  tuning) plays these tunes as written. Guitar shifts down an octave when the
  top doesn't fit. Ukulele (re-entrant, high G) shifts up when a note falls
  below C4. Single notes that still don't fit fold by an octave.
- Pure function in its own module with unit tests (each tune on each
  instrument: every note gets a position, no position jumps more than N frets
  between neighbors, double stops land on legal pairs).

### 6. The tunes

Three public-domain bluegrass and old-time standards, in keys that sit well
on mandolin, fiddle and guitar. The files are in [`src/tunes/`](../../../src/tunes/):

| Tune | Key | Origin | Double stops in the arrangement |
|---|---|---|---|
| [Soldier's Joy](../../../src/tunes/soldiers-joy.abc) | D major | Traditional, 18th century | F♯–D 6ths (I) at the cadences; D–F♯ 3rd and C♯–E 3rd (V) in the B part |
| [Old Joe Clark](../../../src/tunes/old-joe-clark.abc) | A Mixolydian | Traditional, Appalachian | C♯–A 6ths and A–C♯ 3rds (I) in the B part; the G chord bars test the ♭VII fallback |
| [Turkey in the Straw](../../../src/tunes/turkey-in-the-straw.abc) | G major | Traditional, American, 1820s | D–B 6th under a D chord symbol (B isn't in D, so it tests the pair fallback and colors as I), D–A 5th (not a double stop: plain ring), B–G 6th (I) at the turnaround |

- The melodies are public domain. The ABC files are our own simple
  transcriptions (marked `Z:Fretwork`), cross-checked by note against
  published versions (FolkTuneFinder's Soldier's Joy and Turkey in the
  Straw, MOTley Morris's Old Joe Clark) rather than copied from them. The
  double stops are our additions, to give the highlight something to show.
- All three parse without warnings in abcjs 6.7.3, and every full bar adds
  up to its meter (pickup + last bar = one bar).
- **Before shipping, a player checks each one by ear** (iván on mandolin).
  Melodies were written from reference transcriptions, and versions of these
  tunes vary from region to region.
- Ship them in `src/tunes/` and import as raw strings (Vite `?raw`), so the
  PWA precache includes them and they play offline.

### 7. Reading ABC

- **abcjs** (MIT, 6.7.3) reads the ABC (iván, Dec 7 2026: use the existing
  parser rather than writing one). `tune.setUpAudio()` gives every note with
  its MIDI pitch and start time, with key signatures, accidentals, ties,
  triplets, repeats and endings already applied; the written tune (chord
  symbols, bars, repeat signs) gives the chord in effect and the part/bar
  labels.
- abcjs is about 504 KB minified (151 KB gzipped), so the app loads it with a
  dynamic `import()` only when a tune is picked. The main bundle stays as it
  was; the PWA still precaches the chunk, so tunes play offline.
- User-added tunes later get the full ABC standard for free.

## Your own tunes (built Dec 26 2026)

iván's flow: download an .abc file from another app, tap add in Fretwork,
browse to the file, and Fretwork keeps its own copy. Code:
`src/userTunes.js` (tests in `src/userTunes.test.js`).

- **Where**: an "Add a tune from an .abc file" text button at the bottom of
  the Play sheet opens the phone's file picker.
- **Any file can be picked.** The input has no type filter: phones grey out
  `.abc` files when a picker filters by type, because they don't know the
  extension. Fretwork checks what's inside instead.
- **Where the copy lives**: a web app can't keep a folder of its own on the
  phone, so each tune's ABC text is saved in the browser's storage
  (`localStorage`, key `fretwork.tunes.v1`). It survives reloads, works
  offline, stays on this device, and goes away if the browser's site data is
  cleared. Files over 256 KB are refused.
- **A file can hold several tunes** (one per `X:` line, sharing any header
  above the first). Every tune that abcjs reads and that has a `K:` line and
  notes is added, up to 50 per file; the rest are counted and the message
  says so ("Added 2 tunes from fiddle.abc. Skipped 1 that couldn't be read.").
  The same tune added twice is kept once.
- **After adding**, the first new tune is picked (key, scale and written
  tempo applied, as for a bundled tune) and the sheet stays open to show the
  message. The tune lists under **Your tunes** with its key and rhythm, and
  a 44px × to remove it. Removing the tune that's playing switches back to
  Scale loop. The file itself is untouched.
- **Range**: a tune that doesn't fit the instrument is shifted by octaves
  and stray notes are folded, the same as the bundled tunes.
- Not yet: renaming a tune, pasting ABC text, "Open with Fretwork" from
  another app (needs the PWA file-handling or share-target APIs, which iOS
  doesn't offer), and syncing tunes between devices.

## Out of scope for this side quest

- Pasting ABC text, and opening a file into Fretwork from another app
  ("Open with" / share). See **Your own tunes** below for what's built.
- "Wait for me" (playback pauses until the player plays the right note, as
  piano apps do). Needs microphone pitch detection.
- Sheet music or tab rendering. The neck is the display.
- Backing tracks, swing feel, ornaments (cuts, rolls, slides).

## Open questions

1. ~~Where the picker lives~~: decided, option A with the tune chip first
   (iván, Dec 7 2026). Built.
2. **Changing key while a tune is selected**: built as recommended, the
   tune transposes to the new key the nearest way (−6…+5 semitones) and is
   fingered again. Change it if it feels wrong in use.
3. **Picking a tune overrides the key and scale.** Should the key go back to
   what it was when the player leaves Playback or picks Scale loop?
   Recommended: no; the key chip is global, and changing it back is one tap.
4. **Next-note preview**: static dashed ring (v1 recommendation), a slow
   pulse, or off by default with a setting.
5. **Experimental label**: Loop shipped under EXPERIMENTAL. Keep tunes
   marked experimental in the Play sheet until tried on a real phone?
6. **Notes outside the scale** (only possible once players add tunes): draw a
   temporary token for the sounding note, or switch the neck to show only
   the tune's notes while a tune is selected?

## As built (Dec 7 2026)

- Toolbar: tune chip (icon only below 360px), Play (ink, its ring steps on
  each beat: brass, teal during the count-in), −, BPM, +, settings. Tap tempo
  is in the settings panel for both sources.
- Play sheet: "Play", the bar position while a tune plays, Scale loop, then
  Tunes.
- The tune's settings panel keeps click, count-in and the speed trainer;
  time signature, notes per beat and direction show only for Scale loop.
- Saved: `loop.settings.source` and `loop.settings.tuneBpm` (last BPM per
  source). A saved tune source reopens transposed to the saved key; only a
  fresh pick sets the key to the tune's.
- Not done yet: the settings panel is still in the older THEMES style (brass
  pills, ALL-CAPS labels), like the other sheets waiting on the tier 3
  cleanup. Not tried on a real phone.
