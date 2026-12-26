// Playback tunes: ABC → events → positions. Run with `npm test`.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import abcjs from "abcjs";
import { INSTRUMENTS, SCALES, tuningStrings } from "./music.js";
import { resolveTuning, stringsFromMidis, stringMidis } from "./customTunings.js";
import { parseTune, fitToNeck, fingerTune, allPairs, doubleStopFor, chordIdFor, transposeBy, neckRange, positionLabel } from "./tunes.js";

const read = (id) => fs.readFileSync(new URL(`./tunes/${id}.abc`, import.meta.url), "utf8");
const TUNES = ["soldiers-joy", "old-joe-clark", "turkey-in-the-straw"];

test("each tune parses to whole bars, with its key and tempo", () => {
  const expect = {
    "soldiers-joy": { root: "D", scaleName: "Major", bpm: 100, beatsPerBar: 4, bars: 32 },
    "old-joe-clark": { root: "A", scaleName: "Mixolydian", bpm: 110, beatsPerBar: 4, bars: 16 },
    "turkey-in-the-straw": { root: "G", scaleName: "Major", bpm: 100, beatsPerBar: 2, bars: 32 },
  };
  for (const id of TUNES) {
    const t = parseTune(abcjs, read(id));
    const e = expect[id];
    assert.equal(t.key.root, e.root, id);
    assert.equal(t.key.scaleName, e.scaleName, id);
    assert.equal(t.bpm, e.bpm, id);
    assert.equal(t.beatsPerBar, e.beatsPerBar, id);
    assert.equal(t.totalBeats / t.beatsPerBar, e.bars, id); // repeats expanded
    assert.ok(t.events.length > 0);
    for (const ev of t.events) assert.ok(ev.tick >= 0 && ev.tick < t.totalTicks && Number.isInteger(ev.tick));
  }
});

test("every tune note is in the tune's own scale", () => {
  for (const id of TUNES) {
    const t = parseTune(abcjs, read(id));
    const pcs = SCALES[t.key.scaleName].intervals.map((iv) => (t.key.rootIdx + iv) % 12);
    for (const ev of t.events) for (const m of ev.midis) assert.ok(pcs.includes(m % 12), `${id}: ${m}`);
  }
});

test("Soldier's Joy: pickup, parts, bars and chord symbols", () => {
  const t = parseTune(abcjs, read("soldiers-joy"));
  assert.deepEqual(t.events[0].midis, [66]); // F#4 pickup
  assert.equal(positionLabel(t.events[0]), "A part");
  assert.equal(positionLabel(t.events[2]), "A part · bar 1 of 8");
  assert.equal(t.events[2].chord, "D");
  assert.ok(t.events.some((e) => e.part === "B" && e.bar === 8));
  const ds = t.events.filter((e) => e.midis.length === 2);
  assert.ok(ds.some((e) => e.midis[0] === 66 && e.midis[1] === 74)); // [F2d2]
  assert.ok(ds.some((e) => e.midis[0] === 73 && e.midis[1] === 76 && e.chord === "A")); // [c2e2] under A
});

test("chord symbols map to double-stop chips", () => {
  const major = SCALES.Major.intervals;
  assert.equal(chordIdFor("D", 2, major), "I");
  assert.equal(chordIdFor("A", 2, major), "V");
  assert.equal(chordIdFor("G", 2, major), "IV");
  assert.equal(chordIdFor("Em", 7, major), "vi");
  assert.equal(chordIdFor("D7", 7, major), "V7");
  assert.equal(chordIdFor("G", 9, SCALES.Mixolydian.intervals), null); // bVII isn't a chip
});

test("transposing takes the nearest way", () => {
  assert.equal(transposeBy(2, 2), 0);
  assert.equal(transposeBy(2, 7), 5);
  assert.equal(transposeBy(2, 9), -5);
  assert.equal(transposeBy(7, 2), -5);
});

// Each instrument's first tuning, plus a custom tuning (every string stepped
// down two semitones) to check tunes fit tunings the player makes.
const lowered = (inst) => {
  const first = tuningStrings(inst, Object.keys(inst.tunings)[0]);
  return [{ id: "c-x", name: "Lowered", strings: stringsFromMidis(stringMidis(first).map((m) => m - 2), first) }];
};
for (const instrumentKey of Object.keys(INSTRUMENTS)) for (const custom of [false, true]) {
  test(`${instrumentKey}${custom ? " (custom tuning)" : ""}: every tune fits the neck and every note gets a place`, () => {
    const inst = INSTRUMENTS[instrumentKey];
    const strings = custom
      ? resolveTuning(inst, lowered(inst), "Lowered")
      : tuningStrings(inst, Object.keys(inst.tunings)[0]);
    const { lo, hi } = neckRange(strings, inst.frets);
    for (const id of TUNES) {
      const t = parseTune(abcjs, read(id));
      const events = fitToNeck(t.events, strings, inst.frets);
      const pairs = allPairs({ strings, frets: inst.frets, rootIdx: t.key.rootIdx, intervals: SCALES[t.key.scaleName].intervals, instrumentKey });
      const pos = fingerTune({ events, strings, frets: inst.frets, pairs });
      assert.equal(pos.length, events.length);
      events.forEach((ev, i) => {
        for (const m of ev.midis) assert.ok(m >= lo && m <= hi);
        assert.equal(pos[i].length, ev.midis.length, `${id} event ${i}`);
        assert.deepEqual(pos[i].map((p) => p.midi).sort((a, b) => a - b), ev.midis);
        const strs = pos[i].map((p) => p.sIdx);
        assert.equal(new Set(strs).size, strs.length, "two notes never share a string");
        for (const p of pos[i]) {
          const st = strings[p.sIdx];
          assert.ok(p.fret >= st.startFret && p.fret <= inst.frets);
        }
      });
    }
  });
}

test("mandolin plays Soldier's Joy as written, in first position", () => {
  const inst = INSTRUMENTS.mandolin;
  const strings = tuningStrings(inst, Object.keys(inst.tunings)[0]);
  const t = parseTune(abcjs, read("soldiers-joy"));
  const events = fitToNeck(t.events, strings, inst.frets);
  assert.deepEqual(events.map((e) => e.midis), t.events.map((e) => e.midis));
  const pos = fingerTune({ events, strings, frets: inst.frets });
  const frets = pos.flat().map((p) => p.fret);
  assert.ok(Math.max(...frets) <= 7, `max fret ${Math.max(...frets)}`);
  assert.deepEqual(pos[2], [{ sIdx: 2, fret: 0, midi: 69 }]); // A: the open A string
});

test("a fret box pulls the tune up the neck", () => {
  const inst = INSTRUMENTS.mandolin;
  const strings = tuningStrings(inst, Object.keys(inst.tunings)[0]);
  const t = parseTune(abcjs, read("soldiers-joy"));
  const events = fitToNeck(t.events, strings, inst.frets);
  const pos = fingerTune({ events, strings, frets: inst.frets, activeBox: { start: 5, end: 9 } });
  // Every single note that can be played inside the box is.
  const midiAt = (st, f) => 12 * (st.octave + 1) + ["C","C#","D","D#","E","F","F#","G","G#","A","A#","B"].indexOf(st.note) + f;
  const fitsBox = (m) => strings.some((st) => [5, 6, 7, 8, 9].some((f) => midiAt(st, f) === m));
  const single = pos.filter((p) => p.length === 1).map((p) => p[0]);
  const could = single.filter((p) => fitsBox(p.midi));
  const did = could.filter((p) => p.fret >= 5 && p.fret <= 9);
  assert.ok(could.length > 0);
  assert.equal(did.length, could.length, `${did.length}/${could.length} in box`);
});

test("double stops in the tunes land on legal pairs and take the chord color", () => {
  const inst = INSTRUMENTS.mandolin;
  const strings = tuningStrings(inst, Object.keys(inst.tunings)[0]);
  const t = parseTune(abcjs, read("soldiers-joy"));
  const intervals = SCALES.Major.intervals;
  const pairs = allPairs({ strings, frets: inst.frets, rootIdx: t.key.rootIdx, intervals, instrumentKey: "mandolin" });
  const pos = fingerTune({ events: t.events, strings, frets: inst.frets, pairs });
  const found = t.events
    .map((ev, i) => ({ ev, ds: doubleStopFor(pos[i], ev.chord, { pairs, rootIdx: t.key.rootIdx, intervals }) }))
    .filter((x) => x.ev.midis.length === 2);
  assert.ok(found.length > 0);
  for (const { ev, ds } of found) assert.ok(ds, `pair for ${ev.midis} at bar ${ev.bar}`);
  const ce = found.find(({ ev }) => ev.midis[0] === 73);
  assert.equal(ce.ds.chordId, "V"); // C#–E under the A chord
  const fd = found.find(({ ev }) => ev.midis[0] === 66);
  assert.equal(fd.ds.chordId, "I"); // F#–D under D
});

test("Turkey in the Straw: D–A 5th isn't a double stop; D–B under D falls back to I", () => {
  const inst = INSTRUMENTS.mandolin;
  const strings = tuningStrings(inst, Object.keys(inst.tunings)[0]);
  const t = parseTune(abcjs, read("turkey-in-the-straw"));
  const intervals = SCALES.Major.intervals;
  const pairs = allPairs({ strings, frets: inst.frets, rootIdx: t.key.rootIdx, intervals, instrumentKey: "mandolin" });
  const pos = fingerTune({ events: t.events, strings, frets: inst.frets, pairs });
  const at = (a, b) => t.events.findIndex((e) => e.midis[0] === a && e.midis[1] === b);
  const fifth = at(62, 69);
  assert.equal(doubleStopFor(pos[fifth], t.events[fifth].chord, { pairs, rootIdx: 7, intervals }), null);
  const sixth = at(62, 71);
  assert.equal(t.events[sixth].chord, "D");
  assert.equal(doubleStopFor(pos[sixth], "D", { pairs, rootIdx: 7, intervals }).chordId, "I");
});

test("chord symbols transpose with the tune", async () => {
  const { transposeChord } = await import("./tunes.js");
  assert.equal(transposeChord("A", 5), "D");
  assert.equal(transposeChord("Em", -2), "Dm");
  assert.equal(transposeChord("D7", 0), "D7");
  assert.equal(transposeChord(null, 3), null);
});
