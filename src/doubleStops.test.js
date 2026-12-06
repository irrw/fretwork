// Run with `npm test` (Node's built-in test runner, no extra dependencies).
import { test } from "node:test";
import assert from "node:assert/strict";
import { computeDoubleStops, buildChords } from "./doubleStops.js";

const NOTES = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];
const MAJOR = [0, 2, 4, 5, 7, 9, 11];
const mk = (list) => list.map(([note, octave]) => ({ note, octave, startFret: 0 }));
const MANDOLIN = mk([["G", 3], ["D", 4], ["A", 4], ["E", 5]]);
const GUITAR = mk([["E", 2], ["A", 2], ["D", 3], ["G", 3], ["B", 3], ["E", 4]]);
const UKULELE = mk([["G", 4], ["C", 4], ["E", 4], ["A", 4]]); // re-entrant high G
const names = (p) => `${NOTES[p.bottom.pc]}–${NOTES[p.top.pc]}`;

const base = { frets: 15, rootIdx: 0, intervals: MAJOR, instrumentKey: "mandolin", strings: MANDOLIN };

test("mandolin shapes are fixed fret offsets (spec theory table)", () => {
  const thirds = computeDoubleStops({ ...base, mode: "third", range: { start: 5, end: 9 } });
  const sixths = computeDoubleStops({ ...base, mode: "sixth", range: { start: 5, end: 9 } });
  for (const p of thirds) assert.equal(p.stretch, p.interval === "M3" ? -3 : -4, p.key);
  for (const p of sixths) assert.equal(p.stretch, p.interval === "m6" ? 1 : 2, p.key);
});

test("C major 6ths, frets 3–8: the spec's ten pairs, sorted by chord", () => {
  const pairs = computeDoubleStops({ ...base, mode: "sixth", range: { start: 3, end: 8 }, chordIds: ["I", "IV", "V", "ii"] });
  // The spec counted pairs whose left note is in the window; pairs reaching in
  // from fret 2 are drawn too now (decision 9), so leave those out here.
  const inside = pairs.filter((p) => p.a.f >= 3);
  assert.equal(inside.length, 10);
  const byChord = (id) => inside.filter((p) => p.chords.some((c) => c.id === id)).map(names).sort();
  assert.deepEqual(byChord("I"), ["E–C", "G–E"]);
  assert.deepEqual(byChord("IV"), ["A–F", "C–A", "C–A"]);
  assert.deepEqual(byChord("V"), ["B–G", "D–B", "D–B"]);
  assert.deepEqual(byChord("ii"), ["A–F", "F–D", "F–D"]);
});

test("no pair belongs to more than one of I, IV and V, in every seven-note scale", () => {
  const scales = [MAJOR, [0, 2, 3, 5, 7, 9, 10], [0, 2, 4, 5, 7, 9, 10], [0, 2, 3, 5, 7, 8, 10], [0, 2, 3, 5, 7, 8, 11]];
  for (const intervals of scales) {
    const pairs = computeDoubleStops({ ...base, intervals, mode: "both", range: { start: 0, end: 15 }, chordIds: ["I", "IV", "V"] });
    for (const p of pairs) assert.ok(p.chords.length <= 1, `${intervals} ${p.key}`);
  }
});

test("pair types: close and flipped forms, bottom role first", () => {
  const pairs = computeDoubleStops({ ...base, mode: "both", range: { start: 0, end: 15 }, chordIds: ["I"] });
  const types = new Set(pairs.flatMap((p) => p.chords.map((c) => `${c.type} ${p.interval}`)));
  // R–3 major 3rd, flipped 3–R minor 6th; 3–5 minor 3rd, flipped 5–3 major 6th.
  for (const t of ["R–3 M3", "3–R m6", "3–5 m3", "5–3 M6"]) assert.ok(types.has(t), t);
});

test("chord labels follow the scale's own notes", () => {
  const mixolydian = buildChords(7, [0, 2, 4, 5, 7, 9, 10]); // G Mixolydian
  assert.deepEqual(mixolydian.map((c) => c.label), ["I", "IV", "v", "ii", "vi", "v7"]);
  const minor = buildChords(9, [0, 2, 3, 5, 7, 8, 10]); // A minor
  assert.deepEqual(minor.map((c) => c.label), ["i", "iv", "v", "ii°", "VI", "v7"]);
});

test("pentatonic and blues borrow chips from their parent scale; pairs stay in the scale", () => {
  const majPent = [0, 2, 4, 7, 9];
  assert.deepEqual(buildChords(7, majPent).map((c) => c.label), ["I", "IV", "V", "ii", "vi", "V7"]); // G major's
  assert.deepEqual(buildChords(9, [0, 3, 5, 7, 10]).map((c) => c.label), ["i", "iv", "v", "ii°", "VI", "v7"]); // A minor's
  assert.deepEqual(buildChords(9, [0, 3, 5, 6, 7, 10]).map((c) => c.label), ["i", "iv", "v", "ii°", "VI", "v7"]); // A blues
  assert.deepEqual(buildChords(0, [0, 2, 7]), []); // no 3rd at all: no chips

  // C major pentatonic has no F or B, so IV and V share no 3rd/6th pair with it.
  const pairs = computeDoubleStops({ ...base, intervals: majPent, mode: "both", range: { start: 0, end: 15 }, chordIds: ["I", "IV", "V"] });
  const pcs = new Set(majPent);
  for (const p of pairs) assert.ok(pcs.has(p.bottom.pc) && pcs.has(p.top.pc), p.key);
  const ids = new Set(pairs.flatMap((p) => p.chords.map((c) => c.id)));
  assert.ok(ids.has("I") && ids.has("IV"));
  assert.ok(!ids.has("V"));
});

test("guitar 6ths skip a string, 3rds stay adjacent; offsets come from the tuning", () => {
  const g = { ...base, strings: GUITAR, instrumentKey: "guitar", range: { start: 5, end: 9 } };
  const sixths = computeDoubleStops({ ...g, mode: "sixth" });
  assert.ok(sixths.length > 0);
  for (const p of sixths) assert.equal(p.b.s - p.a.s, 2);
  // D–B and G–E (gap 9): a major 6th is a same-fret shape.
  const db = sixths.filter((p) => p.a.s === 2 && p.interval === "M6");
  assert.ok(db.length > 0 && db.every((p) => p.stretch === 0));
  const thirds = computeDoubleStops({ ...g, mode: "third" });
  for (const p of thirds) assert.equal(p.b.s - p.a.s, 1);
  // G–B strings (gap 4): a major 3rd is a same-fret shape.
  assert.ok(thirds.filter((p) => p.a.s === 3 && p.interval === "M3").every((p) => p.stretch === 0));
});

test("ukulele high G: the bottom note is decided by pitch, not string order", () => {
  const pairs = computeDoubleStops({ ...base, strings: UKULELE, instrumentKey: "ukulele", mode: "third", range: { start: 0, end: 5 } });
  const gc = pairs.filter((p) => p.a.s === 0);
  assert.ok(gc.length > 0);
  for (const p of gc) assert.equal(p.bottom.s, 1, p.key); // the C string sounds below the G string
});

test("scope: needs both strings selected; banjo's short 5th string is skipped", () => {
  const sel = computeDoubleStops({ ...base, mode: "third", range: { start: 1, end: 15 }, selectedStrings: [1, 2] });
  assert.ok(sel.length > 0 && sel.every((p) => p.a.s === 1 && p.b.s === 2));
  const banjo = [{ note: "G", octave: 4, startFret: 5 }, ...mk([["D", 3], ["G", 3], ["B", 3], ["D", 4]])];
  const pairs = computeDoubleStops({ ...base, strings: banjo, instrumentKey: "banjo", mode: "both", range: { start: 0, end: 15 } });
  assert.ok(pairs.length > 0 && pairs.every((p) => p.a.s !== 0));
  assert.deepEqual(computeDoubleStops({ ...base, mode: "off", range: { start: 0, end: 15 } }), []);
});
