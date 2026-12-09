// Music data: notes, scales and instruments. Plain data with no React, so
// tests (e.g. the double stops matrix) can use the real tunings.

export const NOTES = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];

export const SCALES = {
  "Major": { intervals: [0, 2, 4, 5, 7, 9, 11], degrees: ["1", "2", "3", "4", "5", "6", "7"] },
  "Dorian": { intervals: [0, 2, 3, 5, 7, 9, 10], degrees: ["1", "2", "b3", "4", "5", "6", "b7"] },
  "Phrygian": { intervals: [0, 1, 3, 5, 7, 8, 10], degrees: ["1", "b2", "b3", "4", "5", "b6", "b7"] },
  "Lydian": { intervals: [0, 2, 4, 6, 7, 9, 11], degrees: ["1", "2", "3", "#4", "5", "6", "7"] },
  "Mixolydian": { intervals: [0, 2, 4, 5, 7, 9, 10], degrees: ["1", "2", "3", "4", "5", "6", "b7"] },
  "Minor": { intervals: [0, 2, 3, 5, 7, 8, 10], degrees: ["1", "2", "b3", "4", "5", "b6", "b7"] },
  "Locrian": { intervals: [0, 1, 3, 5, 6, 8, 10], degrees: ["1", "b2", "b3", "4", "b5", "b6", "b7"] },
  "Major Pentatonic": { intervals: [0, 2, 4, 7, 9], degrees: ["1", "2", "3", "5", "6"] },
  "Minor Pentatonic": { intervals: [0, 3, 5, 7, 10], degrees: ["1", "b3", "4", "5", "b7"] },
  "Blues": { intervals: [0, 3, 5, 6, 7, 10], degrees: ["1", "b3", "4", "b5", "5", "b7"] },
  "Harmonic Minor": { intervals: [0, 2, 3, 5, 7, 8, 11], degrees: ["1", "2", "b3", "4", "5", "b6", "7"] },
  "Melodic Minor": { intervals: [0, 2, 3, 5, 7, 9, 11], degrees: ["1", "2", "b3", "4", "5", "6", "7"] },
};

export const INSTRUMENTS = {
  guitar: {
    label: "Guitar",
    frets: 15,
    inlays: [3, 5, 7, 9, 12, 15], // position-marker dots; 12 is drawn as a double dot
    tunings: {
      "Standard": ["E", "A", "D", "G", "B", "E"], // low -> high, left -> right
      "Drop D": ["D", "A", "D", "G", "B", "E"],
      "Open G": ["D", "G", "D", "G", "B", "D"],
      "Open D": ["D", "A", "D", "F#", "A", "D"],
      "DADGAD": ["D", "A", "D", "G", "A", "D"],
    },
    // Octave of each open string, low -> high, so the scale loop can sound real
    // pitches (tunings themselves are pitch classes only). Per tuning; "default"
    // covers any tuning not listed.
    octaves: { default: [2, 2, 3, 3, 3, 4] }, // E2 A2 D3 G3 B3 E4 (all five tunings)
  },
  mandolin: {
    label: "Mandolin",
    frets: 15,
    inlays: [3, 5, 7, 10, 12, 15],
    tunings: {
      "Standard (GDAE)": ["G", "D", "A", "E"],
      "Cross (AEAE)": ["A", "E", "A", "E"],
    },
    octaves: { default: [3, 4, 4, 5] }, // G3 D4 A4 E5 / A3 E4 A4 E5
  },
  ukulele: {
    label: "Ukulele",
    frets: 15,
    inlays: [5, 7, 10, 12, 15],
    tunings: {
      "Standard (GCEA)": ["G", "C", "E", "A"],
      "Baritone (DGBE)": ["D", "G", "B", "E"],
    },
    // Standard is re-entrant (G4 C4 E4 A4): left-to-right isn't low-to-high pitch.
    octaves: { default: [4, 4, 4, 4], "Baritone (DGBE)": [3, 3, 3, 4] },
  },
  banjo: {
    label: "Banjo",
    frets: 15,
    inlays: [3, 5, 7, 10, 12, 15],
    // 5-string banjo: the short 5th (drone) string sits on the bass side, so it's
    // leftmost in the player's view even though it's pitched high, and it starts
    // at the 5th fret instead of the nut. A string can be a plain note name or
    // { note, startFret } for a string like this.
    tunings: {
      "Open G (gDGBD)": [{ note: "G", startFret: 5 }, "D", "G", "B", "D"],
      "Double C (gCGCD)": [{ note: "G", startFret: 5 }, "C", "G", "C", "D"],
      "Sawmill (gDGCD)": [{ note: "G", startFret: 5 }, "D", "G", "C", "D"],
      "Open D (f#DF#AD)": [{ note: "F#", startFret: 5 }, "D", "F#", "A", "D"],
      "Drop C (gCGBD)": [{ note: "G", startFret: 5 }, "C", "G", "B", "D"],
    },
    // The 5th string's octave is that of its own open note (g4, sounding at fret 5).
    octaves: {
      default: [4, 3, 3, 3, 4], // g4 D3 G3 B3 D4
      "Double C (gCGCD)": [4, 3, 3, 4, 4],
      "Sawmill (gDGCD)": [4, 3, 3, 4, 4],
    },
  },
};

// The strings of one tuning, low → high as drawn, with octaves for real pitch.
export function tuningStrings(instrument, tuningName) {
  const name = instrument.tunings[tuningName] ? tuningName : Object.keys(instrument.tunings)[0];
  const octaves = instrument.octaves[name] || instrument.octaves.default;
  return instrument.tunings[name].map((st, i) => ({
    ...(typeof st === "string" ? { note: st, startFret: 0 } : st),
    octave: octaves[i],
  }));
}

// Key/scale note-equivalence (prototype, see DECISIONS.md "Key/scale
// note-equivalence surfacing"). Two selections are equivalent when their
// pitch-class sets match; computed from SCALES, no hardcoded pairs.
export function pitchSet(rootIdx, scaleName) {
  return SCALES[scaleName].intervals.map((i) => (rootIdx + i) % 12).sort((a, b) => a - b).join(",");
}

// Other (root, scale) pairs with exactly the same notes, ordered by where their
// root falls in the current scale. Limited to `scaleNames` (e.g. visible ones).
export function sameNotes(rootIdx, scaleName, scaleNames = Object.keys(SCALES)) {
  const target = pitchSet(rootIdx, scaleName);
  const out = [];
  for (const iv of SCALES[scaleName].intervals) {
    const r = (rootIdx + iv) % 12;
    for (const s of scaleNames) {
      if (s === scaleName && r === rootIdx) continue;
      if (SCALES[s].intervals.length !== SCALES[scaleName].intervals.length) continue;
      if (pitchSet(r, s) === target) out.push({ root: NOTES[r], rootIdx: r, scaleName: s });
    }
  }
  return out;
}

// The "home" name for a note collection: the Major (or Major Pentatonic) root
// with the same notes, or the root itself for scales with no partner.
export function collectionRoot(rootIdx, scaleName) {
  const home = SCALES[scaleName].intervals.length === 5 ? "Major Pentatonic" : "Major";
  const hit = sameNotes(rootIdx, scaleName, [home]).find(Boolean);
  if (scaleName === home) return rootIdx;
  return hit ? hit.rootIdx : rootIdx;
}
