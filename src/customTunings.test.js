import { test } from "node:test";
import assert from "node:assert/strict";
import { INSTRUMENTS, SCALES, NOTES, tuningStrings } from "./music.js";
import {
  stepLimits, stringMidis, stringsFromMidis, autoName, findSame, nameTaken,
  formStatus, sanitizeCustoms, resolveTuning, allTunings, MAX_CUSTOM,
} from "./customTunings.js";
import { computeDoubleStops, buildChords } from "./doubleStops.js";
import { midiAt } from "./scaleLoop.js";

const guitar = INSTRUMENTS.guitar;
const banjo = INSTRUMENTS.banjo;
const uke = INSTRUMENTS.ukulele;
const std = stringMidis(tuningStrings(guitar, "Standard")); // E2 A2 D3 G3 B3 E4

const openC6 = {
  id: "c-1",
  name: "Open C6",
  strings: stringsFromMidis([std[0] - 4, std[1] - 2, std[2], std[3], std[4] + 1, std[5]], tuningStrings(guitar, "Standard")),
};

test("stepping keeps real pitch: low E down two is D2", () => {
  const s = stringsFromMidis([std[0] - 2, ...std.slice(1)], tuningStrings(guitar, "Standard"));
  assert.deepEqual(s[0], { note: "D", octave: 2 });
  assert.equal(autoName(s), "DADGBE");
});

test("step range: 7 down and 5 up from the built-ins", () => {
  const lim = stepLimits(guitar);
  assert.equal(lim[5].max, std[5] + 5); // high E: every built-in is E4 or D4
  assert.equal(lim[0].min, std[0] - 2 - 7); // low string: Drop D's D2 is the lowest built-in
  // Ukulele Baritone sits far below Standard's high G, and stays in range.
  const ul = stepLimits(uke);
  const bari = stringMidis(tuningStrings(uke, "Baritone (DGBE)"));
  bari.forEach((m, i) => assert.ok(m >= ul[i].min && m <= ul[i].max));
});

test("banjo keeps the drone's fret-5 start and names it in lower case", () => {
  const tpl = tuningStrings(banjo, "Open G (gDGBD)");
  const m = stringMidis(tpl);
  const s = stringsFromMidis([m[0], m[1] - 2, m[2], m[3] + 1, m[4]], tpl);
  assert.equal(s[0].startFret, 5);
  assert.equal(autoName(s), "gCGCD");
  assert.equal(findSame(banjo, [], stringMidis(s))?.name, "Double C (gCGCD)");
});

test("same notes as a built-in: the button uses that tuning instead", () => {
  const dadgad = stringMidis(tuningStrings(guitar, "DADGAD"));
  const st = formStatus({ instrument: guitar, customs: [], midis: dadgad, startMidis: std, name: "" });
  assert.equal(st.action, "use");
  assert.equal(st.match.name, "DADGAD");
});

test("unchanged from the start: nothing to save", () => {
  assert.equal(formStatus({ instrument: guitar, customs: [], midis: std, startMidis: std, name: "Mine" }).reason, "unchanged");
});

test("names: optional, unique per instrument, case-insensitive", () => {
  const midis = stringMidis(openC6.strings);
  const auto = formStatus({ instrument: guitar, customs: [], midis, startMidis: std, name: "  " });
  assert.deepEqual(auto, { action: "save", name: "CGDGCE" });
  assert.equal(formStatus({ instrument: guitar, customs: [], midis, startMidis: std, name: "drop d" }).reason, "taken");
  assert.ok(nameTaken(guitar, [openC6], "open c6"));
  assert.ok(!nameTaken(guitar, [openC6], "Open C6", "c-1")); // its own name, while editing it
});

test("editing: a rename alone saves; matching itself is not a duplicate", () => {
  const midis = stringMidis(openC6.strings);
  const base = { instrument: guitar, customs: [openC6], midis, startMidis: midis, editingId: "c-1" };
  assert.equal(formStatus({ ...base, name: "Open C6" }).reason, "unchanged");
  assert.deepEqual(formStatus({ ...base, name: "C6" }), { action: "save", name: "C6" });
});

test("custom tunings resolve like built-ins, after them", () => {
  const names = allTunings(guitar, [openC6]).map((t) => t.name);
  assert.equal(names.at(-1), "Open C6");
  const s = resolveTuning(guitar, [openC6], "Open C6");
  assert.equal(midiAt(s[0], 0), std[0] - 4);
  assert.equal(s[0].startFret, 0);
  assert.deepEqual(resolveTuning(guitar, [], "Gone"), tuningStrings(guitar, "Standard"));
});

test("double stops work on a custom tuning", () => {
  const strings = resolveTuning(guitar, [openC6], "Open C6");
  const rootIdx = NOTES.indexOf("C");
  const intervals = SCALES.Major.intervals;
  const chordIds = buildChords(rootIdx, intervals).map((c) => c.id);
  const pairs = computeDoubleStops({ frets: 15, rootIdx, intervals, instrumentKey: "guitar", strings, mode: "both", range: { start: 0, end: 5 }, chordIds });
  assert.ok(pairs.length > 0);
  for (const p of pairs) assert.ok(p.top.midi > p.bottom.midi);
});

test("saved data: bad entries dropped, layout from the instrument, capped", () => {
  const good = { id: "a", name: "gCGCD", strings: [{ note: "G", octave: 4 }, { note: "C", octave: 3 }, { note: "G", octave: 3 }, { note: "C", octave: 4 }, { note: "D", octave: 4 }] };
  const out = sanitizeCustoms(INSTRUMENTS, {
    banjo: [good, { ...good, id: "b" }, { id: "c", name: "Short", strings: [] }, { id: "d", name: "Bad", strings: good.strings.map((s) => ({ ...s, note: "H" })) }],
    guitar: Array.from({ length: 20 }, (_, i) => ({ ...openC6, id: "g" + i, name: "T" + i })),
    harp: [good],
    ukulele: "nope",
  });
  assert.deepEqual(Object.keys(out).sort(), ["banjo", "guitar"]);
  assert.equal(out.banjo.length, 1); // duplicate name, empty and bad-note entries dropped
  assert.equal(out.banjo[0].strings[0].startFret, 5);
  assert.equal(out.guitar.length, MAX_CUSTOM);
  assert.deepEqual(sanitizeCustoms(INSTRUMENTS, null), {});
});
