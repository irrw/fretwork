// Double stops: which two-note pairs to show on the neck, and what they mean.
//
// Pure functions only (no React), so the theory can be tested on its own.
// The component in fretwork.jsx decides how a pair looks; this file decides
// which pairs exist and what chord each one belongs to.
//
// Background, in plain terms:
// - A double stop here is two scale notes on two strings, a 3rd or a 6th apart.
// - A triad (R, 3, 5) gives three pairs: R–3, 3–5 and R–5. Each can be played
//   close (a 3rd, or a 5th) or flipped, with the other note on the bottom
//   (a 6th, or a 4th). So one chord has six shapes.
// - In a seven-note scale, the chords on degrees 1, 4 and 5 (I, IV, V) share
//   single notes but never a whole pair, so several chords can be shown at once
//   and every pair still belongs to exactly one of them.

const NOTES = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];

// Interval families. Semitones are measured bottom note to top note by pitch.
export const DS_INTERVALS = {
  third: { semis: { 3: "m3", 4: "M3" }, steps: 2 },
  sixth: { semis: { 8: "m6", 9: "M6" }, steps: 5 },
};

// "both" draws 3rds and 6ths together: all six shapes of a chord.
export const DS_MODES = { off: [], third: ["third"], sixth: ["sixth"], both: ["third", "sixth"] };

// Chords offered as chips, by scale degree (0-based) and how many stacked 3rds.
// Order here is also the priority when a pair belongs to two selected chords.
export const CHORDS = [
  { id: "I", degree: 0, size: 3 },
  { id: "IV", degree: 3, size: 3 },
  { id: "V", degree: 4, size: 3 },
  { id: "ii", degree: 1, size: 3 },
  { id: "vi", degree: 5, size: 3 },
  { id: "V7", degree: 4, size: 4 },
];
export const CHORD_PRESET = ["I", "IV", "V"];

const ROMAN = ["I", "II", "III", "IV", "V", "VI", "VII"];
const ROLE_NAMES = ["R", "3", "5", "7"];

// How far apart (in strings) a double stop may reach, per instrument and
// interval. Guitar 6ths skip a string: on adjacent strings a 4th apart they
// stretch 3–4 frets, while across one string they sit at the same fret or one
// apart. Everything else stays on adjacent strings.
const STRING_SPANS = {
  guitar: { third: [1], sixth: [2] },
};
export function stringSpans(instrumentKey, kind) {
  return STRING_SPANS[instrumentKey]?.[kind] ?? [1];
}

// Furthest the two notes of one pair can be apart, in frets.
const MAX_STRETCH = 4;

function midiAt(string, fret) {
  return 12 * (string.octave + 1) + NOTES.indexOf(string.note) + (fret - (string.startFret ?? 0));
}

// Pentatonic and blues scales are too short to stack 3rds in, so their chips
// come from the seven-note scale they sit inside: major if the scale has a
// major 3rd, natural minor if it has a minor 3rd. Pairs still use only the
// short scale's own notes, so a chord shows just the pairs it shares with it.
const PARENT_SCALES = {
  4: [0, 2, 4, 5, 7, 9, 11], // major
  3: [0, 2, 3, 5, 7, 8, 10], // natural minor
};
export function chordScale(intervals) {
  if (intervals.length === 7) return intervals;
  const third = intervals.includes(4) ? 4 : intervals.includes(3) ? 3 : null;
  return third ? PARENT_SCALES[third] : null;
}

// The chords built from a scale's notes (or its parent's, see above), by
// stacking every other note.
// Each chord: { id, label, root, tones: [pc...], roleOf: Map(pc -> "R"|"3"|"5"|"7") }.
export function buildChords(rootIdx, intervals) {
  const source = chordScale(intervals);
  if (!source) return [];
  const pcs = source.map((iv) => (rootIdx + iv) % 12);
  return CHORDS.map(({ id, degree, size }) => {
    const tones = Array.from({ length: size }, (_, k) => pcs[(degree + 2 * k) % 7]);
    const roleOf = new Map(tones.map((pc, k) => [pc, ROLE_NAMES[k]]));
    const third = (tones[1] - tones[0] + 12) % 12;
    const fifth = (tones[2] - tones[0] + 12) % 12;
    let label = third === 4 ? ROMAN[degree] : ROMAN[degree].toLowerCase();
    if (fifth === 6) label += "°";
    else if (fifth === 8) label += "+";
    if (size === 4) label += "7";
    return { id, label, root: tones[0], tones, roleOf };
  });
}

// Pair type within one chord, written bottom role first: "R–3", "3–R" (the
// flipped R–3), "3–5", "R–5", etc.
function pairType(chord, bottomPc, topPc) {
  return `${chord.roleOf.get(bottomPc)}–${chord.roleOf.get(topPc)}`;
}

/**
 * All double stops in the focus area.
 *
 * @param strings   [{ note, octave, startFret }] low → high as drawn, left → right
 * @param frets     neck length
 * @param rootIdx   key root pitch class
 * @param intervals scale intervals from the root
 * @param mode      "off" | "third" | "sixth" | "both"
 * @param instrumentKey  picks the string spans (see STRING_SPANS)
 * @param range     { start, end } frets where at least one note of a pair must sit
 * @param selectedStrings  string indices; if non-empty, both strings of a pair must be in it
 * @param chordIds  selected chord chips, e.g. ["I", "IV", "V"]
 *
 * Returns pairs: {
 *   key, a: { s, f }, b: { s, f }  (a is the left string, as drawn)
 *   bottom, top: { s, f, pc, midi } ordered by pitch (matters on re-entrant tunings)
 *   kind: "third" | "sixth", interval: "m3" | "M3" | "m6" | "M6", stretch: fret offset b − a
 *   chords: [{ id, label, type }] the selected chords this pair belongs to, in CHORDS order
 * }
 */
export function computeDoubleStops({
  strings,
  frets,
  rootIdx,
  intervals,
  mode,
  instrumentKey,
  range,
  selectedStrings = [],
  chordIds = [],
}) {
  const kinds = DS_MODES[mode] ?? [];
  if (kinds.length === 0 || !range) return [];

  const scalePcs = intervals.map((iv) => (rootIdx + iv) % 12);
  const degreeOf = new Map(scalePcs.map((pc, i) => [pc, i]));
  const heptatonic = intervals.length === 7;
  const chords = buildChords(rootIdx, intervals).filter((ch) => chordIds.includes(ch.id));
  const minFret = range.start === 0 ? 0 : 1;
  const inRange = (f) => f >= range.start && f <= range.end;

  const pairs = [];
  for (const kind of kinds) {
    const { semis, steps } = DS_INTERVALS[kind];
    for (const span of stringSpans(instrumentKey, kind)) {
      for (let i = 0; i + span < strings.length; i++) {
        const j = i + span;
        if (selectedStrings.length > 0 && !(selectedStrings.includes(i) && selectedStrings.includes(j))) continue;
        // A short drone string (banjo's 5th) is never a double-stop partner.
        if (strings[i].startFret > 0 || strings[j].startFret > 0) continue;

        for (let fa = minFret; fa <= frets; fa++) {
          const midiA = midiAt(strings[i], fa);
          const pcA = midiA % 12;
          if (!degreeOf.has(pcA)) continue;
          for (let fb = Math.max(minFret, fa - MAX_STRETCH); fb <= Math.min(frets, fa + MAX_STRETCH); fb++) {
            if (!inRange(fa) && !inRange(fb)) continue; // crossing the box edge is fine
            const midiB = midiAt(strings[j], fb);
            const pcB = midiB % 12;
            if (!degreeOf.has(pcB)) continue;
            const lowIsA = midiA <= midiB;
            const bottom = lowIsA ? { s: i, f: fa, pc: pcA, midi: midiA } : { s: j, f: fb, pc: pcB, midi: midiB };
            const top = lowIsA ? { s: j, f: fb, pc: pcB, midi: midiB } : { s: i, f: fa, pc: pcA, midi: midiA };
            const interval = semis[top.midi - bottom.midi];
            if (!interval) continue;
            // In a seven-note scale, also require the right number of scale steps,
            // so e.g. harmonic minor's b6 → 7 (3 semitones, but a 2nd) isn't a "3rd".
            if (heptatonic && (degreeOf.get(top.pc) - degreeOf.get(bottom.pc) + 7) % 7 !== steps) continue;

            const chordsHere = chords
              .filter((ch) => ch.roleOf.has(pcA) && ch.roleOf.has(pcB))
              .map((ch) => ({ id: ch.id, label: ch.label, type: pairType(ch, bottom.pc, top.pc) }));

            pairs.push({
              key: `${i}:${fa}-${j}:${fb}`,
              a: { s: i, f: fa },
              b: { s: j, f: fb },
              bottom,
              top,
              kind,
              interval,
              stretch: fb - fa,
              chords: chordsHere,
            });
          }
        }
      }
    }
  }
  return pairs;
}

// Chord-color fills (iván, Dec 2026): each end of a drawn chord pair takes that
// pair's chord color (its first chord, the same one its line uses). A note on
// pairs of two different chords gets both, drawn as a split fill. Notes not on
// a drawn pair get none. Returns Map("string:fret" -> [chordId, ...]).
export function chordFills(pairs) {
  const fills = new Map();
  for (const p of pairs) {
    const id = p.chords[0]?.id;
    if (!id) continue;
    for (const k of [`${p.a.s}:${p.a.f}`, `${p.b.s}:${p.b.f}`]) {
      const ids = fills.get(k) ?? [];
      if (!ids.includes(id)) ids.push(id);
      fills.set(k, ids);
    }
  }
  return fills;
}
