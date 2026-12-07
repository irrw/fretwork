# Playback: play a tune and light up the notes (spec, experimental)

Status: **spec only, not built.** Side quest requested by iván on Dec 6 2026.
Roadmap entry: DECISIONS.md → Roadmap → Later.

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
  order, over and over).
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
on mandolin, fiddle and guitar. The files are in [`tunes/`](tunes/):

| Tune | Key | Origin | Double stops in the arrangement |
|---|---|---|---|
| [Soldier's Joy](tunes/soldiers-joy.abc) | D major | Traditional, 18th century | F♯–D 6ths (I) at the cadences; D–F♯ 3rd and C♯–E 3rd (V) in the B part |
| [Old Joe Clark](tunes/old-joe-clark.abc) | A Mixolydian | Traditional, Appalachian | C♯–A 6ths and A–C♯ 3rds (I) in the B part; the G chord bars test the ♭VII fallback |
| [Turkey in the Straw](tunes/turkey-in-the-straw.abc) | G major | Traditional, American, 1820s | D–B 6th under a D chord symbol (B isn't in D, so it tests the pair fallback and colors as I), D–A 5th (not a double stop: plain ring), B–G 6th (I) at the turnaround |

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

- **v1: a small in-house parser** for the subset the presets use: header
  fields (`T: M: L: Q: K:`, including modes such as `A Mix`), notes with
  octave marks and accidentals, key signatures, durations (`2`, `/2`, `3/2`),
  rests, ties, triplets `(3`, chords `[ce]`, chord symbols `"A"`, repeats
  `|: :|` and first/second endings `[1 [2` (expanded at parse time). It
  outputs events: `{ beat, beats, midis[], chord, part, bar }`. Unit tested
  against the three tunes.
- **Later, for user tunes: consider abcjs** (MIT). It reads the full ABC
  standard, but it's a large dependency for three tunes: 6.7.3's
  `abcjs-basic-min.js` is 504 KB minified, about 149 KB gzipped (measured
  Dec 6 2026). Worth it once players paste arbitrary ABC; not before.

## Out of scope for this side quest

- Adding your own tunes (paste ABC, import a file). Planned next; the Play
  sheet's last row is reserved for it.
- "Wait for me" (playback pauses until the player plays the right note, as
  piano apps do). Needs microphone pitch detection.
- Sheet music or tab rendering. The neck is the display.
- Backing tracks, swing feel, ornaments (cuts, rolls, slides).

## Open questions

1. ~~Where the picker lives~~: decided, option A with the tune chip first
   (iván, Dec 7 2026).
2. **Changing key while a tune is selected**: transpose the tune to the new
   key (recommended: it's how players practice a tune in another key, and
   the fingering pass simply re-runs), or switch back to Scale loop?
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

## Build order (when it's picked up)

1. Rename Loop playback to Playback, add `loop.source`, and the picker
   (no tunes yet, Scale loop only). Small, ships alone.
2. ABC subset parser + tests; bundle the three tunes.
3. Fingering pass + tests; play a tune with now/next highlighting.
4. Double-stop highlighting with chord colors (after PR 39 merges).
5. Critique gate on light and dark screenshots, then try it on a real phone.
