// Custom tunings: tunings a player makes in the ••• sheet, per instrument.
// Plain data and pure functions, so they can be tested without React.
// Spec: docs/specs/custom-tunings/README.md.
//
// A custom tuning is { id, name, strings: [{ note, octave, startFret? }] }, low
// to high as drawn. Unlike the built-ins, each string carries its own octave,
// because the form steps real pitches (low E down two is D2, not "some D").

import { NOTES, tuningStrings } from "./music.js";

export const MAX_CUSTOM = 12; // per instrument
export const MAX_NAME = 24;
export const STEP_DOWN = 7; // semitones below the first built-in tuning's string
export const STEP_UP = 5; // and above it

export const midiOf = (s) => 12 * (s.octave + 1) + NOTES.indexOf(s.note);

// Each string's MIDI pitch at the nut (or at its own start, for banjo's drone).
export const stringMidis = (strings) => strings.map(midiOf);

// Rebuild strings from MIDI pitches, keeping each string's layout (startFret).
export function stringsFromMidis(midis, template) {
  return midis.map((m, i) => {
    const out = { note: NOTES[((m % 12) + 12) % 12], octave: Math.floor(m / 12) - 1 };
    if (template[i]?.startFret) out.startFret = template[i].startFret;
    return out;
  });
}

// The pitch range each string can step through: STEP_DOWN below its lowest
// and STEP_UP above its highest pitch across the built-in tunings. Usually that
// is just the first tuning (guitar: 7 below and 5 above Standard), but it keeps
// tunings like ukulele's Baritone (D3 G3 B3 E4, far below Standard's high G)
// inside the range, so starting the form from them never lands out of bounds.
export function stepLimits(instrument) {
  const all = Object.keys(instrument.tunings).map((n) => stringMidis(tuningStrings(instrument, n)));
  return all[0].map((_, i) => ({
    min: Math.min(...all.map((t) => t[i])) - STEP_DOWN,
    max: Math.max(...all.map((t) => t[i])) + STEP_UP,
  }));
}

// A name from the notes, low to high, with a short (drone) string in lower case
// the way banjo tunings are written ("gCGCD").
export function autoName(strings) {
  return strings.map((s) => (s.startFret ? s.note.toLowerCase() : s.note)).join("");
}

// Every tuning the instrument offers, built-ins first, as { name, id?, custom, strings }.
export function allTunings(instrument, customs = []) {
  const built = Object.keys(instrument.tunings).map((name) => ({
    name,
    custom: false,
    strings: tuningStrings(instrument, name),
  }));
  const mine = customs.map((t) => ({
    name: t.name,
    id: t.id,
    custom: true,
    strings: t.strings.map((s) => ({ ...s, startFret: s.startFret ?? 0 })),
  }));
  return [...built, ...mine];
}

// The strings for a tuning name, custom or built-in, falling back to the first
// built-in for an unknown name.
export function resolveTuning(instrument, customs, name) {
  const t = allTunings(instrument, customs).find((x) => x.name === name);
  return t ? t.strings : tuningStrings(instrument, name);
}

const sameMidis = (a, b) => a.length === b.length && a.every((m, i) => m === b[i]);

// The tuning with exactly these pitches, if any (skipping the one being edited).
export function findSame(instrument, customs, midis, exceptId) {
  return (
    allTunings(instrument, customs).find(
      (t) => !(t.custom && t.id === exceptId) && sameMidis(stringMidis(t.strings), midis)
    ) ?? null
  );
}

// A name clash with another tuning on this instrument (case-insensitive).
export function nameTaken(instrument, customs, name, exceptId) {
  const n = name.trim().toLowerCase();
  return allTunings(instrument, customs).some((t) => (!t.custom || t.id !== exceptId) && t.name.toLowerCase() === n);
}

// What the form's primary button does, given its current state:
//   { action: "save" | "use" | "none", reason?, match? }
export function formStatus({ instrument, customs, midis, startMidis, name, editingId }) {
  const trimmed = name.trim();
  const editing = customs.find((t) => t.id === editingId);
  const finalName = trimmed || autoName(stringsFromMidis(midis, tuningStrings(instrument, Object.keys(instrument.tunings)[0])));
  const match = findSame(instrument, customs, midis, editingId);
  if (!editing && sameMidis(midis, startMidis)) return { action: "none", reason: "unchanged" };
  if (match) return { action: "use", match };
  if (editing && sameMidis(midis, stringMidis(editing.strings)) && finalName === editing.name) {
    return { action: "none", reason: "unchanged" };
  }
  if (trimmed.length > MAX_NAME) return { action: "none", reason: "long" };
  if (nameTaken(instrument, customs, finalName, editingId)) return { action: "none", reason: "taken", name: finalName };
  return { action: "save", name: finalName };
}

// Drop anything malformed from saved prefs: wrong string count, unknown note,
// bad octave, duplicate or empty name. Keeps at most MAX_CUSTOM.
export function sanitizeCustoms(instruments, saved) {
  const out = {};
  if (!saved || typeof saved !== "object") return out;
  for (const [key, list] of Object.entries(saved)) {
    const inst = instruments[key];
    if (!inst || !Array.isArray(list)) continue;
    const template = tuningStrings(inst, Object.keys(inst.tunings)[0]);
    const seen = new Set(Object.keys(inst.tunings).map((n) => n.toLowerCase()));
    const good = [];
    for (const t of list) {
      if (!t || typeof t.name !== "string" || typeof t.id !== "string" || !Array.isArray(t.strings)) continue;
      const name = t.name.trim();
      if (!name || name.length > MAX_NAME || seen.has(name.toLowerCase())) continue;
      if (t.strings.length !== template.length) continue;
      const ok = t.strings.every((s) => s && NOTES.includes(s.note) && Number.isInteger(s.octave) && s.octave >= 0 && s.octave <= 8);
      if (!ok) continue;
      seen.add(name.toLowerCase());
      // Layout comes from the instrument, not the save (the drone stays at fret 5).
      good.push({ id: t.id, name, strings: t.strings.map((s, i) => ({ note: s.note, octave: s.octave, ...(template[i].startFret ? { startFret: template[i].startFret } : {}) })) });
      if (good.length >= MAX_CUSTOM) break;
    }
    if (good.length) out[key] = good;
  }
  return out;
}

export const newId = () => "c-" + Math.random().toString(36).slice(2, 8);
