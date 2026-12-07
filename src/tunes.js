// Playback tunes (Experimental): turn an ABC tune into timed events, and put
// each note on a string and fret. Pure functions, no React. ABC is read with
// abcjs, passed in by the caller (the app loads it only when a tune is picked;
// tests import it directly). See docs/specs/playback/README.md.
import { NOTES } from "./music.js";
import { computeDoubleStops, buildChords, CHORDS } from "./doubleStops.js";

// Ticks per beat on the playback grid: divides evenly into 8ths (2),
// triplets (3), 16ths (4) and 8th-note triplets (6).
export const TICKS_PER_BEAT = 12;

const MODE_TO_SCALE = {
  "": "Major", maj: "Major", ion: "Major",
  m: "Minor", min: "Minor", aeo: "Minor",
  mix: "Mixolydian", dor: "Dorian", phr: "Phrygian", lyd: "Lydian", loc: "Locrian",
};
const FLAT_TO_SHARP = { Db: "C#", Eb: "D#", Gb: "F#", Ab: "G#", Bb: "A#", Cb: "B", Fb: "E" };

// "A", "F#", "Bb" -> pitch class.
function pitchClass(name) {
  const n = FLAT_TO_SHARP[name] ?? name.replace("♯", "#");
  return NOTES.indexOf(n);
}

/**
 * Read one ABC tune.
 * Returns {
 *   title, bpm, beatsPerBar, pickupBeats, totalBeats, totalTicks,
 *   key: { root: "D", rootIdx, scaleName },
 *   events: [{ tick, beat, beats, midis: [..], chord: "A" | null, part: "A", bar, barsInPart }]
 * }
 * Repeats and endings are already expanded; notes that start together are one event.
 */
export function parseTune(abcjs, text) {
  const tune = abcjs.parseOnly(text)[0];
  const beatLen = tune.getBeatLength(); // in whole notes (1/4 in 4/4)
  const ks = tune.getKeySignature();
  const root = ks.root + (ks.acc === "#" ? "#" : ks.acc === "b" ? "b" : "");
  const rootIdx = pitchClass(root);
  const scaleName = MODE_TO_SCALE[(ks.mode || "").toLowerCase().slice(0, 3)] ?? "Major";

  // Walk the written tune once: chord symbol in effect, part letter and bar
  // number for each note, keyed by its place in the source text.
  const meta = new Map();
  const barLen = tune.getBarLength();
  let chord = null;
  let partIdx = 0;
  let partHasNotes = false;
  let segLen = 0;
  let segNotes = [];
  let bar = 1;
  let parts = [{ pickup: false, bars: 0 }];
  const closeSegment = () => {
    if (segNotes.length === 0) return;
    const p = parts[partIdx];
    if (p.bars === 0 && !p.pickup && segLen < barLen - 1e-9 && bar === 1) {
      p.pickup = true;
      segNotes.forEach((m) => (m.bar = 0));
    } else {
      segNotes.forEach((m) => (m.bar = bar));
      p.bars = bar;
      bar++;
    }
    segNotes = [];
    segLen = 0;
  };
  for (const line of tune.lines) {
    for (const staff of line.staff ?? []) {
      const voice = staff.voices[0] ?? [];
      for (const el of voice) {
        if (el.el_type === "bar") {
          closeSegment();
          if ((el.type === "bar_left_repeat" || el.type === "bar_dbl_repeat") && partHasNotes) {
            partIdx++;
            parts[partIdx] = { pickup: false, bars: 0 };
            partHasNotes = false;
            bar = 1;
          }
        } else if (el.el_type === "note") {
          const sym = el.chord?.find((c) => c.position === "default" || !c.position);
          if (sym) chord = sym.name;
          segLen += el.duration ?? 0;
          if (el.rest) continue;
          const m = { chord, part: partIdx };
          meta.set(el.startChar, m);
          segNotes.push(m);
          partHasNotes = true;
        }
      }
    }
  }
  closeSegment();

  const audio = tune.setUpAudio({ chordsOff: true });
  const notes = audio.tracks[0].filter((n) => n.cmd === "note");
  const byTick = new Map();
  for (const n of notes) {
    const tick = Math.round((n.start / beatLen) * TICKS_PER_BEAT);
    let ev = byTick.get(tick);
    if (!ev) {
      const m = meta.get(n.startChar) ?? {};
      const part = m.part ?? 0;
      ev = {
        tick,
        beat: tick / TICKS_PER_BEAT,
        beats: n.duration / beatLen,
        midis: [],
        chord: m.chord ?? null,
        part: String.fromCharCode(65 + part),
        bar: m.bar ?? 0,
        barsInPart: parts[part]?.bars ?? 0,
      };
      byTick.set(tick, ev);
    }
    if (!ev.midis.includes(n.pitch)) ev.midis.push(n.pitch);
  }
  const events = [...byTick.values()].sort((a, b) => a.tick - b.tick);
  events.forEach((e) => e.midis.sort((a, b) => a - b));
  const totalBeats = audio.totalDuration / beatLen;

  return {
    title: tune.metaText.title ?? "Untitled",
    bpm: tune.getBpm() || 100,
    beatsPerBar: tune.getBeatsPerMeasure(),
    pickupBeats: tune.getPickupLength() / beatLen,
    totalBeats,
    totalTicks: Math.round(totalBeats * TICKS_PER_BEAT),
    key: { root: FLAT_TO_SHARP[root] ?? root, rootIdx, scaleName },
    events,
  };
}

// MIDI pitch at a fret (same rule as scaleLoop's midiAt).
function midiAt(st, fret) {
  return 12 * (st.octave + 1) + NOTES.indexOf(st.note) + (fret - st.startFret);
}

// Lowest and highest pitch the neck can play.
export function neckRange(strings, frets) {
  let lo = Infinity;
  let hi = -Infinity;
  for (const st of strings) {
    lo = Math.min(lo, midiAt(st, st.startFret));
    hi = Math.max(hi, midiAt(st, frets));
  }
  return { lo, hi };
}

// Semitones to move the tune from its written key to `rootIdx`, the nearest
// way (−6…+5), so changing the key transposes rather than jumping octaves.
export function transposeBy(tuneRootIdx, rootIdx) {
  const d = (((rootIdx - tuneRootIdx) % 12) + 12) % 12;
  return d > 5 ? d - 12 : d;
}

// Shift the whole tune by octaves until it fits the neck (written pitch first,
// then the nearest octave), and fold any notes that still don't fit.
// Returns new events with shifted midis.
export function fitToNeck(events, strings, frets, transpose = 0) {
  const { lo, hi } = neckRange(strings, frets);
  const all = events.flatMap((e) => e.midis.map((m) => m + transpose));
  const fits = (k) => all.filter((m) => m + k >= lo && m + k <= hi).length;
  let best = 0;
  let bestFit = -1;
  for (const k of [0, -12, 12, -24, 24]) {
    const f = fits(k);
    if (f > bestFit) {
      best = k;
      bestFit = f;
    }
    if (f === all.length) break;
  }
  const fold = (m) => {
    while (m < lo) m += 12;
    while (m > hi) m -= 12;
    return m;
  };
  return events.map((e) => ({ ...e, midis: [...new Set(e.midis.map((m) => fold(m + transpose + best)))].sort((a, b) => a - b) }));
}

const pairKey = (p, q) => (p.sIdx < q.sIdx ? `${p.sIdx}:${p.fret}-${q.sIdx}:${q.fret}` : `${q.sIdx}:${q.fret}-${p.sIdx}:${p.fret}`);

/**
 * Every double stop on the whole neck for the current key and scale, keyed
 * "s:f-s:f" (left string first). Uses the Double stops mode's own rules.
 */
export function allPairs({ strings, frets, rootIdx, intervals, instrumentKey }) {
  const pairs = computeDoubleStops({
    strings,
    frets,
    rootIdx,
    intervals,
    mode: "both",
    instrumentKey,
    range: { start: 0, end: frets },
    chordIds: CHORDS.map((c) => c.id),
  });
  return new Map(pairs.map((p) => [`${p.a.s}:${p.a.f}-${p.b.s}:${p.b.f}`, p]));
}

const MAX_STRETCH = 4;
const MAX_STATES = 60;

/**
 * Put each note of each event on a string and fret, once per tune (never during
 * playback). A shortest-path pass over the whole tune keeps the hand close,
 * prefers first position and open strings, keeps two notes at once on
 * different strings (as a legal double stop where possible), and strongly
 * prefers the focus area (fret box and/or selected strings) when there is one.
 *
 * Returns one array per event: [{ sIdx, fret, midi }] (a note that can't be
 * placed is left out).
 */
export function fingerTune({ events, strings, frets, activeBox = null, selectedStrings = [], pairs = new Map() }) {
  const spots = new Map();
  const spotsFor = (midi) => {
    if (!spots.has(midi)) {
      const out = [];
      strings.forEach((st, sIdx) => {
        const f = st.startFret + (midi - midiAt(st, st.startFret));
        if (f >= st.startFret && f <= frets) out.push({ sIdx, fret: f, midi });
      });
      spots.set(midi, out);
    }
    return spots.get(midi);
  };
  const focus = activeBox !== null || selectedStrings.length > 0;
  const inFocus = ({ sIdx, fret }) =>
    (selectedStrings.length === 0 || selectedStrings.includes(sIdx)) &&
    (activeBox === null || (fret >= activeBox.start && fret <= activeBox.end) || (fret === 0 && activeBox.start <= 1));

  // Candidate placements for one event.
  const states = (ev) => {
    let combos = [[]];
    for (const midi of ev.midis) {
      const opts = spotsFor(midi);
      if (opts.length === 0) continue;
      const next = [];
      for (const combo of combos) {
        for (const o of opts) {
          if (combo.some((c) => c.sIdx === o.sIdx)) continue;
          const fretted = [...combo, o].map((c) => c.fret).filter((f) => f > 0);
          if (fretted.length && Math.max(...fretted) - Math.min(...fretted) > MAX_STRETCH) continue;
          next.push([...combo, o]);
        }
      }
      if (next.length) combos = next.slice(0, MAX_STATES);
    }
    return combos;
  };
  // Where the hand sits: the lowest fretted note. Open strings ring from any
  // position, so a state of open strings only doesn't move the hand (null).
  const hand = (st) => {
    const fretted = st.map((p) => p.fret).filter((f) => f > 0);
    return fretted.length ? Math.min(...fretted) : null;
  };
  const local = (st) => {
    let cost = 0;
    for (const p of st) {
      cost += p.fret === 0 ? 0 : p.fret <= 4 ? 0.15 * p.fret : 0.6 + 0.35 * p.fret;
      if (focus && !inFocus(p)) cost += 12;
      if (strings[p.sIdx].startFret > 0) cost += 2; // banjo drone: playable, not first choice
    }
    if (st.length === 2 && pairs.has(pairKey(st[0], st[1]))) cost -= 3;
    return cost;
  };
  const move = (a, b) => {
    const ha = hand(a);
    const hb = hand(b);
    const d = ha === null || hb === null ? 0 : Math.abs(ha - hb);
    const s = a.length && b.length ? Math.abs(a[0].sIdx - b[0].sIdx) : 0;
    return 0.5 * d + (d > 3 ? 3 : 0) + 0.25 * s;
  };

  // Viterbi over the events.
  const layers = events.map(states);
  let prevCost = layers[0]?.map(local) ?? [];
  const back = [];
  for (let i = 1; i < layers.length; i++) {
    const cur = layers[i];
    const cost = [];
    const from = [];
    for (let j = 0; j < cur.length; j++) {
      let best = Infinity;
      let arg = 0;
      for (let k = 0; k < layers[i - 1].length; k++) {
        const c = prevCost[k] + move(layers[i - 1][k], cur[j]);
        if (c < best) {
          best = c;
          arg = k;
        }
      }
      cost.push(best + local(cur[j]));
      from.push(arg);
    }
    back.push(from);
    prevCost = cost;
  }
  if (layers.length === 0) return [];
  let j = prevCost.indexOf(Math.min(...prevCost));
  const out = new Array(layers.length);
  for (let i = layers.length - 1; i >= 0; i--) {
    out[i] = layers[i][j] ?? [];
    if (i > 0) j = back[i - 1][j];
  }
  return out.map((st) => [...st].sort((a, b) => a.sIdx - b.sIdx));
}

// Chord id ("I", "IV", "V7"…) for a chord symbol in the current key, if it is
// one of the double-stop chips.
export function chordIdFor(symbol, rootIdx, intervals) {
  if (!symbol) return null;
  const m = /^([A-G])([#b♯♭]?)(.*)$/.exec(symbol.trim());
  if (!m) return null;
  const pc = pitchClass(m[1] + (m[2] === "♯" ? "#" : m[2] === "♭" ? "b" : m[2]));
  const rest = m[3];
  const minor = /^m(?!aj)/.test(rest);
  const seventh = /7/.test(rest) && !/maj7/i.test(rest);
  const chords = buildChords(rootIdx, intervals);
  const match = chords.filter((c) => c.root === pc && (c.label === c.label.toLowerCase()) === minor);
  if (seventh) return match.find((c) => c.tones.length === 4)?.id ?? match[0]?.id ?? null;
  return match.find((c) => c.tones.length === 3)?.id ?? null;
}

/**
 * How two notes sounding together light up: as a double stop (with the chord
 * id that colors it, or null for the plain double-stop color), or not.
 * Returns null if the two positions aren't a double stop.
 */
export function doubleStopFor(positions, chordSymbol, { pairs, rootIdx, intervals }) {
  if (positions.length !== 2) return null;
  const pair = pairs.get(pairKey(positions[0], positions[1]));
  if (!pair) return null;
  const symId = chordIdFor(chordSymbol, rootIdx, intervals);
  const inSym = symId && pair.chords.some((c) => c.id === symId);
  return { pair, chordId: inSym ? symId : pair.chords[0]?.id ?? null };
}

// "A part · bar 3 of 8" (or "A part" during a pickup).
export function positionLabel(ev) {
  if (!ev) return "";
  return ev.bar > 0 ? `${ev.part} part · bar ${ev.bar} of ${ev.barsInPart}` : `${ev.part} part`;
}

// Move a chord symbol by semitones ("A", +5 -> "D"), keeping its quality.
export function transposeChord(symbol, semis) {
  if (!symbol || !semis) return symbol;
  const m = /^([A-G])([#b♯♭]?)(.*)$/.exec(symbol.trim());
  if (!m) return symbol;
  const pc = pitchClass(m[1] + (m[2] === "♯" ? "#" : m[2] === "♭" ? "b" : m[2]));
  return NOTES[(((pc + semis) % 12) + 12) % 12] + m[3];
}
