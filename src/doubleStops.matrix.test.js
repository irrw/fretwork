// Edge-case matrix for double stops: every instrument and tuning × every scale
// × every root × 3rds/6ths/Both × several fret boxes × chord chip picks.
// Instead of expected pictures, each combo is checked against rules that must
// always hold (the "invariants" below). A failure names the exact combo.
import { test } from "node:test";
import assert from "node:assert/strict";
import { computeDoubleStops, buildChords, chordFills, stringSpans, DS_INTERVALS, DS_MODES, CHORD_PRESET } from "./doubleStops.js";
import { NOTES, SCALES, INSTRUMENTS, tuningStrings } from "./music.js";

const BOXES = [null, { start: 0, end: 4 }, { start: 2, end: 8 }, { start: 5, end: 9 }, { start: 10, end: 15 }];
const MODES = ["third", "sixth", "both"];
const MAX_STRETCH = 4;

function* combos() {
  for (const [instrumentKey, instrument] of Object.entries(INSTRUMENTS)) {
    for (const tuning of Object.keys(instrument.tunings)) {
      const strings = tuningStrings(instrument, tuning);
      for (const [scaleName, scale] of Object.entries(SCALES)) {
        for (let rootIdx = 0; rootIdx < 12; rootIdx++) {
          const chordList = buildChords(rootIdx, scale.intervals);
          const picks = [[], ...chordList.map((ch) => [ch.id]), ...(chordList.length ? [CHORD_PRESET] : [])];
          for (const mode of MODES) {
            for (const box of BOXES) {
              for (const chordIds of picks) {
                yield { instrumentKey, tuning, strings, frets: instrument.frets, scaleName, scale, rootIdx, chordList, mode, box, chordIds };
              }
            }
          }
        }
      }
    }
  }
}

const label = (c) =>
  `${c.instrumentKey} ${c.tuning} · ${NOTES[c.rootIdx]} ${c.scaleName} · ${c.mode} · box ${c.box ? `${c.box.start}–${c.box.end}` : "none"} · chips [${c.chordIds.join(" ")}]`;

test("double stops invariants hold across the whole matrix", () => {
  let count = 0;
  for (const c of combos()) {
    count++;
    const range = c.box ?? { start: 0, end: c.frets };
    const pairs = computeDoubleStops({
      strings: c.strings, frets: c.frets, rootIdx: c.rootIdx, intervals: c.scale.intervals,
      mode: c.mode, instrumentKey: c.instrumentKey, range, chordIds: c.chordIds,
    });
    const where = label(c);
    const scalePcs = new Set(c.scale.intervals.map((iv) => (c.rootIdx + iv) % 12));
    const kinds = DS_MODES[c.mode];
    const picked = c.chordList.filter((ch) => c.chordIds.includes(ch.id));
    const keys = new Set();

    for (const p of pairs) {
      const at = `${where} · pair ${p.key}`;
      assert.ok(!keys.has(p.key + p.kind), `duplicate pair: ${at}`);
      keys.add(p.key + p.kind);
      // Both notes are scale notes, a real 3rd/6th apart by pitch, within reach.
      assert.ok(scalePcs.has(p.bottom.pc) && scalePcs.has(p.top.pc), `note outside scale: ${at}`);
      assert.ok(kinds.includes(p.kind), `wrong interval family: ${at}`);
      assert.ok(DS_INTERVALS[p.kind].semis[p.top.midi - p.bottom.midi], `not a ${p.kind}: ${at}`);
      assert.ok(Math.abs(p.stretch) <= MAX_STRETCH, `stretch too wide: ${at}`);
      assert.ok(stringSpans(c.instrumentKey, p.kind).includes(p.b.s - p.a.s), `wrong string span: ${at}`);
      // Never on a short drone string; at least one note inside the box.
      assert.ok(!c.strings[p.a.s].startFret && !c.strings[p.b.s].startFret, `drone string used: ${at}`);
      const inBox = (f) => f >= range.start && f <= range.end;
      assert.ok(inBox(p.a.f) || inBox(p.b.f), `pair entirely outside box: ${at}`);
      assert.ok(p.a.f >= 0 && p.b.f >= 0 && p.a.f <= c.frets && p.b.f <= c.frets, `fret off the neck: ${at}`);
      // A pair claims a chord only if both its notes are that chord's tones,
      // and claims every picked chord that fits.
      const fits = picked.filter((ch) => ch.roleOf.has(p.bottom.pc) && ch.roleOf.has(p.top.pc)).map((ch) => ch.id);
      assert.deepEqual(p.chords.map((ch) => ch.id), fits, `chord tags wrong: ${at}`);
    }

    // Filled notes are exactly the ends of chord pairs, and each end carries
    // its pair's chord (the one its line is drawn in), only picked chords.
    const fills = chordFills(pairs);
    const chordPairs = pairs.filter((p) => p.chords.length > 0);
    const ends = new Set(chordPairs.flatMap((p) => [`${p.a.s}:${p.a.f}`, `${p.b.s}:${p.b.f}`]));
    assert.deepEqual([...fills.keys()].sort(), [...ends].sort(), `filled notes ≠ pair ends: ${where}`);
    const pickedIds = new Set(picked.map((ch) => ch.id));
    for (const [k, ids] of fills) for (const id of ids) assert.ok(pickedIds.has(id), `unpicked chord ${id} at ${k}: ${where}`);
    for (const p of chordPairs)
      for (const k of [`${p.a.s}:${p.a.f}`, `${p.b.s}:${p.b.f}`])
        assert.ok(fills.get(k).includes(p.chords[0].id), `pair chord missing at ${k}: ${where}`);
  }
  assert.ok(count > 10000, `matrix too small (${count})`);
});
