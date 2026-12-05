import React, { useState, useMemo, useEffect, useRef } from "react";
import { Sun, Moon, Pencil, Check, Minus, Plus, Fingerprint, MoreHorizontal, Music2, Ruler, Play, Square, SlidersHorizontal, X, QrCode, Heart } from "lucide-react";
import { ShareSheet, InstallHint, arrivedFromQr, isStandalone } from "./share";
import { FirstRun } from "./welcome";
import { SupportModal, SUPPORT_LABEL } from "./support";
import { primaryButtonStyle } from "./buttons";
import { useScaleLoop, buildLoopSequence, midiAt, midiName, TIME_SIGS, SUBDIVS, DIRECTIONS, BPM_MIN, BPM_MAX } from "./scaleLoop";
import { computeDoubleStops, buildChords, CHORD_PRESET } from "./doubleStops";
import logoMarkUrl from "./assets/icons/fretwork-icon/fretwork-mark.svg";

// ---------- Music data ----------
const NOTES = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];

const SCALES = {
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

const LABEL_MODES = [
  { key: "note", label: "Notes", icon: Music2 },
  { key: "degree", label: "Interval", icon: Ruler },
  { key: "finger", label: "Finger position", icon: Fingerprint },
];
// Finger position is experimental (see EXPERIMENTAL section in the ellipsis
// menu) and deliberately left out of the primary Labels menu until its
// per-instrument fingering logic is correct.
const PRIMARY_LABEL_MODES = LABEL_MODES.filter((m) => m.key !== "finger");

const INSTRUMENTS = {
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

const DEFAULT_VISIBLE_SCALES = ["Major", "Dorian", "Minor", "Major Pentatonic", "Minor Pentatonic", "Blues", "Mixolydian"];
// (box width is now user-chosen, see selectionStart/activeBox below)

// ---------- Helpers ----------
function noteAt(openNote, fret) {
  const start = NOTES.indexOf(openNote);
  return NOTES[(start + fret) % 12];
}

// ---------- Themes ----------
const THEMES = {
  dark: {
    bg: "#100E0B",
    panel: "#1B1712",
    panelEdge: "#2A241E",
    fretWire: "#8f887a",
    nut: "#d8d2c4",
    string: "#a89f8c",
    inlay: "rgba(237,230,214,0.14)",
    root: "#C9973B",
    rootText: "#100E0B",
    toneText: "#EDE6D6",
    toneBorder: "#7FA093",
    muted: "#8b8375",
    text: "#EDE6D6",
    band: "rgba(201,151,59,0.20)", // stronger than light's 0.12: faint tints vanish on near-black screens
    dsLine: "#8C8FC7",
    // Double-stop chord colors. I is always the brass root color (the key root
    // and the I chord's root are the same note). IV and V are a cool blue and a
    // magenta, kept clear of brass, coral and the teal note borders.
    chord: { I: "#C9973B", IV: "#6FA3E0", V: "#D07AB8", V7: "#D07AB8", ii: "#A9B85A", vi: "#A68BE0" },
    glow: "rgba(201,151,59,0.45)",
  },
  light: {
    bg: "#F1E9D8",
    panel: "#E7DCC3",
    panelEdge: "#D2C4A4",
    fretWire: "#8a7d68",
    nut: "#4a4136",
    string: "#7d7160",
    inlay: "rgba(42,35,24,0.16)",
    root: "#B4761F",
    rootText: "#F1E9D8",
    toneText: "#2A2318",
    toneBorder: "#4F7266",
    muted: "#8a7d68",
    text: "#2A2318",
    band: "rgba(180,118,31,0.12)",
    dsLine: "#5C5FA0",
    chord: { I: "#B4761F", IV: "#2F6DB5", V: "#A83F86", V7: "#A83F86", ii: "#6E7F22", vi: "#6A4FB0" },
    glow: "rgba(180,118,31,0.35)",
  },
};

const COL_W = 52;
const ROW_H = 44;
const OPEN_H = 40;
const NUT_H = 5;
const GUTTER_W = 34;
const FRET_TIP_TARGET = 3; // fret number the "tap a fret" tooltip points at

// Vertical position of a fret row; fret 0 is the open-string row above the nut.
function rowTop(fret) {
  return fret === 0 ? 0 : OPEN_H + NUT_H + (fret - 1) * ROW_H;
}
function rowBottom(fret) {
  return fret === 0 ? OPEN_H : OPEN_H + NUT_H + fret * ROW_H;
}
function rowCenter(fret) {
  return fret === 0 ? OPEN_H / 2 : OPEN_H + NUT_H + (fret - 1) * ROW_H + ROW_H / 2;
}

const PREF_KEY = "fretwork.prefs.v1";

function getSavedPrefs() {
  try {
    const raw = localStorage.getItem(PREF_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {}; // storage unavailable (e.g. the Claude artifact sandbox) — fall back to defaults
  }
}

export default function Fretwork() {
  const [savedPrefs] = useState(() => getSavedPrefs());
  const [instrumentKey, setInstrumentKey] = useState(savedPrefs.instrumentKey ?? "mandolin");
  const [tuningName, setTuningName] = useState(savedPrefs.tuningName ?? null);
  const [root, setRoot] = useState(savedPrefs.root ?? "C");
  const [scaleName, setScaleName] = useState(savedPrefs.scaleName ?? "Major");
  const [labelMode, setLabelMode] = useState(savedPrefs.labelMode ?? "note"); // note | degree | finger
  const [panel, setPanel] = useState(null); // null | "key" | "more" | "labels" | "loop"
  const [theme, setTheme] = useState(savedPrefs.theme ?? "dark");
  const [selectionStart, setSelectionStart] = useState(null); // anchor fret while sizing
  const [activeBox, setActiveBox] = useState(null); // { start, end } or null
  const [hasUsedBox, setHasUsedBox] = useState(false);
  const [hasSetBoxWidth, setHasSetBoxWidth] = useState(false);
  const [selectedStrings, setSelectedStrings] = useState([]); // string indices highlighted via the open-string row
  // Double stops is a mode, entered from the ••• sheet like the scale loop. The
  // interval choice survives turning it off. Older saves kept one dsMode value
  // (off | third | sixth | both); it seeds both fields.
  const legacyDsMode = savedPrefs.dsMode ?? "off";
  const [dsOn, setDsOn] = useState(savedPrefs.dsOn ?? legacyDsMode !== "off");
  const [dsInterval, setDsInterval] = useState(savedPrefs.dsInterval ?? (legacyDsMode !== "off" ? legacyDsMode : "both")); // third | sixth | both
  const dsMode = dsOn ? dsInterval : "off";
  const [dsChords, setDsChords] = useState(savedPrefs.dsChords ?? []); // selected chord chips, e.g. ["I", "IV", "V"]
  const [dsMarking, setDsMarking] = useState(savedPrefs.dsMarking ?? "bar"); // bar | capsule (Experimental)
  const [hiddenScales, setHiddenScales] = useState(
    savedPrefs.hiddenScales ?? Object.keys(SCALES).filter((s) => !DEFAULT_VISIBLE_SCALES.includes(s))
  );
  const [scaleEditMode, setScaleEditMode] = useState(false);
  const [fitScale, setFitScale] = useState(1);
  const [dontShowFretTip, setDontShowFretTip] = useState(savedPrefs.dontShowFretTip ?? false);
  const [fretTipDismissed, setFretTipDismissed] = useState(false); // this-session-only dismissal
  const [fretTipCheckbox, setFretTipCheckbox] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const [supportOpen, setSupportOpen] = useState(false);
  // Install hint: once, only for people who arrived by scanning a share QR.
  const [installHintSeen, setInstallHintSeen] = useState(savedPrefs.installHintSeen ?? false);
  const [showInstallHint] = useState(() => arrivedFromQr && !isStandalone() && !(savedPrefs.installHintSeen ?? false));
  // First run: nothing saved yet (checked before the first write below).
  const [onboarded, setOnboarded] = useState(() => savedPrefs.onboarded ?? Object.keys(savedPrefs).length > 0);
  const installHintVisible = onboarded && showInstallHint && !installHintSeen;
  const scrollRef = useRef(null);

  const c = THEMES[theme];
  const instrument = INSTRUMENTS[instrumentKey];
  const tuningNames = Object.keys(instrument.tunings);
  const strings = useMemo(() => {
    const name = instrument.tunings[tuningName] ? tuningName : tuningNames[0];
    const octaves = instrument.octaves[name] || instrument.octaves.default;
    return instrument.tunings[name].map((st, i) => ({
      ...(typeof st === "string" ? { note: st, startFret: 0 } : st),
      octave: octaves[i],
    }));
  }, [instrument, tuningName]);
  const scale = SCALES[scaleName];
  const rootIdx = NOTES.indexOf(root);

  const inScaleMap = useMemo(() => {
    const map = new Map();
    scale.intervals.forEach((iv, i) => map.set((rootIdx + iv) % 12, i));
    return map;
  }, [scale, rootIdx]);

  // Scale loop (Experimental): see src/scaleLoop.js.
  const loopSequence = useMemo(
    () => buildLoopSequence({ strings, frets: instrument.frets, activeBox, selectedStrings, inScaleMap, rootIdx }),
    [strings, instrument.frets, activeBox, selectedStrings, inScaleMap, rootIdx]
  );
  const loop = useScaleLoop({ seq: loopSequence, saved: savedPrefs.loop ?? {} });
  // Tap a note on the neck to hear it, while the scale loop is on.
  const tapNote = (sIdx, fret) => loop.playNote(midiAt(strings[sIdx], fret), `${sIdx}:${fret}`);

  // Only reset tuning if the current value isn't valid for this instrument —
  // preserves a restored saved tuning instead of overwriting it on every mount.
  useEffect(() => {
    const validTunings = Object.keys(INSTRUMENTS[instrumentKey].tunings);
    setTuningName((prev) => (validTunings.includes(prev) ? prev : validTunings[0]));
  }, [instrumentKey]);

  useEffect(() => {
    setActiveBox(null);
    setSelectionStart(null);
    setSelectedStrings([]);
  }, [instrumentKey]);

  useEffect(() => {
    if (panel !== "key") setScaleEditMode(false);
  }, [panel]);

  // Keep the page behind the app in sync with the in-app theme (see index.html),
  // so nothing lighter/darker shows through while iOS re-lays out on rotation.
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
  }, [theme]);

  // Persist preferences as they change. Silently no-ops if storage is unavailable.
  useEffect(() => {
    try {
      localStorage.setItem(
        PREF_KEY,
        JSON.stringify({
          instrumentKey,
          tuningName,
          root,
          scaleName,
          labelMode,
          theme,
          hiddenScales,
          dsOn,
          dsInterval,
          dsChords,
          dsMarking,
          dontShowFretTip,
          installHintSeen,
          onboarded,
          loop: { on: loop.on, settings: loop.settings }, // never resumes playing on load
        })
      );
    } catch {
      // ignore — e.g. running inside the Claude artifact sandbox
    }
  }, [instrumentKey, tuningName, root, scaleName, labelMode, theme, hiddenScales, dsOn, dsInterval, dsChords, dsMarking, dontShowFretTip, installHintSeen, onboarded, loop.on, loop.settings]);

  // Scale the fretboard up to fill available vertical space on tall (desktop) viewports.
  // Floored at 1x so phones keep their scroll-based layout, except when the neck is
  // wider than the window (e.g. a 6-string in a narrow iPad Split View): then it
  // shrinks to fit the width rather than being cut off at the sides.
  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const compute = () => {
      const totalW = strings.length * COL_W + GUTTER_W;
      const totalHeight = OPEN_H + NUT_H + instrument.frets * ROW_H;
      const availH = el.clientHeight - 14; // minus the container's paddingTop
      const availW = el.clientWidth;
      const fitW = availW / totalW;
      const next = Math.min(availH / totalHeight, fitW);
      if (fitW > 0 && fitW < 1) setFitScale(fitW);
      else setFitScale(Number.isFinite(next) && next > 1 ? next : 1);
    };
    compute();
    const ro = new ResizeObserver(compute);
    ro.observe(el);
    return () => ro.disconnect();
  }, [strings.length, instrument.frets]);

  const selectFret = (fret) => {
    setHasUsedBox(true);
    if (selectionStart === null) {
      // Step 1: drop an anchor and enter sizing mode.
      setActiveBox(null);
      setSelectionStart(fret);
    } else if (fret === selectionStart) {
      // Tapping the anchor again cancels.
      setSelectionStart(null);
      setActiveBox(null);
    } else {
      // Step 2: the second tap sets the width, in either direction.
      setActiveBox({ start: Math.min(selectionStart, fret), end: Math.max(selectionStart, fret) });
      setSelectionStart(null);
      setHasSetBoxWidth(true);
    }
  };

  // Highlight by string: selected strings narrow the focus area to their columns,
  // within the active box if there is one, or along the whole neck if not.
  const toggleString = (sIdx) =>
    setSelectedStrings((prev) => (prev.includes(sIdx) ? prev.filter((i) => i !== sIdx) : [...prev, sIdx]));

  // Notes outside the focus area fade so it stands out. Open-string notes double
  // as the string toggles, so they only fade lightly, and only when strings are
  // selected.
  // Both ends of a drawn double stop stay at full strength, even when the
  // partner note sits just outside the box.
  const noteOpacity = (sIdx, fret, isOpenRow) => {
    const hasStrings = selectedStrings.length > 0;
    if (activeBox === null && !hasStrings) return 1;
    const inStrings = !hasStrings || selectedStrings.includes(sIdx);
    if (isOpenRow) return inStrings ? 1 : 0.6;
    const inFrets = activeBox === null || (fret >= activeBox.start && fret <= activeBox.end);
    if ((inFrets && inStrings) || doubleStopNotes.has(`${sIdx}:${fret}`)) return 1;
    return 0.3;
  };

  // Double stops (see src/doubleStops.js): 3rd/6th pairs scoped to the focus
  // area (active box rows × selected strings). With no box, the whole neck
  // counts as selected, open strings included, the same as a 0–15 box; the
  // chord chips are what cut the clutter. A pair only needs one note inside
  // the box; its partner may reach past the edge.
  // Chord chips exist only for seven-note scales (chords are built from the
  // scale's own notes).
  const dsChordList = useMemo(() => buildChords(rootIdx, scale.intervals), [rootIdx, scale]);
  const activeChords = dsChordList.filter((ch) => dsChords.includes(ch.id));
  const doubleStopPairs = useMemo(() => {
    return computeDoubleStops({
      strings,
      frets: instrument.frets,
      rootIdx,
      intervals: scale.intervals,
      mode: dsMode,
      instrumentKey,
      range: activeBox ? { start: activeBox.start, end: Math.min(instrument.frets, activeBox.end) } : { start: 0, end: instrument.frets },
      selectedStrings,
      chordIds: activeChords.map((ch) => ch.id),
    });
  }, [activeBox, selectedStrings, dsMode, strings, rootIdx, scale, instrument.frets, instrumentKey, dsChords, dsChordList]);

  // With chords picked, pairs outside them dim (like out-of-box notes) and the
  // rest take their chord's color. With none picked, every pair is drawn alike.
  const pairStyle = (p) => {
    if (activeChords.length === 0) return { color: c.dsLine, dim: false };
    if (p.chords.length === 0) return { color: c.dsLine, dim: true };
    return { color: c.chord[p.chords[0].id], dim: false };
  };

  // One chord picked: notes show their role in it. The chord's root takes the
  // chord color, its 3rd gets a ring in that color, its 5th stays plain, so the
  // pair type reads from the notes without badges. The key root stays brass.
  const singleChord = dsMode !== "off" && activeChords.length === 1 ? activeChords[0] : null;
  const chordRole = (note) => {
    if (!singleChord) return null;
    const role = singleChord.roleOf.get(NOTES.indexOf(note));
    return role ? { role, color: c.chord[singleChord.id] } : null;
  };

  // Both ends of a drawn (non-dimmed) double stop stay at full strength.
  const doubleStopNotes = useMemo(
    () =>
      new Set(
        doubleStopPairs
          .filter((p) => activeChords.length === 0 || p.chords.length > 0)
          .flatMap((p) => [`${p.a.s}:${p.a.f}`, `${p.b.s}:${p.b.f}`])
      ),
    [doubleStopPairs, dsChords]
  );

  const toggleChord = (id) =>
    setDsChords((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  const isPreset = dsChords.length === CHORD_PRESET.length && CHORD_PRESET.every((id) => dsChords.includes(id));

  const dismissFretTip = () => {
    setFretTipDismissed(true);
    if (fretTipCheckbox) setDontShowFretTip(true);
  };

  const togglePanel = (name) => setPanel((p) => (p === name ? null : name));
  const visibleScaleNames = Object.keys(SCALES).filter((s) => !hiddenScales.includes(s));

  const hideScale = (name) => {
    if (visibleScaleNames.length <= 1) return; // keep at least one selectable
    setHiddenScales((prev) => (prev.includes(name) ? prev : [...prev, name]));
  };
  const restoreScale = (name) => {
    setHiddenScales((prev) => prev.filter((n) => n !== name));
  };
  const previewTap = (name) => {
    restoreScale(name);
    setScaleEditMode(true);
  };
  const dsDisplay = { third: "3rds", sixth: "6ths", both: "Both" };

  const gridW = strings.length * COL_W;

  // Inlay dots are centered on the full-length strings, so a short string
  // (banjo's 5th) doesn't pull them onto the middle string. With no short
  // string these are the usual 50% / 33% / 67%.
  const inlayPos = useMemo(() => {
    const full = strings.map((st, i) => (st.startFret === 0 ? i : -1)).filter((i) => i >= 0);
    if (full.length === strings.length) return { center: "50%", left: "33%", right: "67%" };
    const center = ((full[0] + full[full.length - 1] + 1) / 2 / strings.length) * 100;
    const offset = (17 * full.length) / strings.length;
    return { center: `${center}%`, left: `${center - offset}%`, right: `${center + offset}%` };
  }, [strings]);
  const totalH = OPEN_H + NUT_H + instrument.frets * ROW_H;

  return (
    <div
      style={{
        background: c.bg,
        color: c.text,
        fontFamily: "'IBM Plex Sans', sans-serif",
        height: "100dvh",
        display: "flex",
        flexDirection: "column",
        overflow: "hidden",
        paddingTop: "env(safe-area-inset-top)",
        transition: "background 0.2s ease, color 0.2s ease",
      }}
    >
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=IBM+Plex+Sans:wght@400;500;600&family=IBM+Plex+Mono:wght@400;500;700&display=swap');
        * { box-sizing: border-box; -webkit-tap-highlight-color: transparent; }
        ::-webkit-scrollbar { width: 6px; }
        ::-webkit-scrollbar-thumb { background: ${theme === "dark" ? "#3a332a" : "#cfc2a4"}; border-radius: 3px; }
        button { font-family: inherit; }
      `}</style>

      {/* Fretboard */}
      <div
        ref={scrollRef}
        data-testid="fretboard-scroll"
        style={{
          flex: 1,
          overflowY: "auto",
          overflowX: "hidden",
          display: "flex",
          justifyContent: "center",
          alignItems: "flex-start",
          WebkitOverflowScrolling: "touch",
          paddingTop: 14,
        }}
      >
        <div
          style={{
            display: "flex",
            transform: fitScale !== 1 ? `scale(${fitScale})` : undefined,
            transformOrigin: "top center",
            // A transform doesn't change layout size, so when shrinking, pull the
            // margins in to match: no sideways overflow, no empty scroll below.
            ...(fitScale < 1 && {
              marginLeft: ((fitScale - 1) * (strings.length * COL_W + GUTTER_W)) / 2,
              marginRight: ((fitScale - 1) * (strings.length * COL_W + GUTTER_W)) / 2,
              marginBottom: (fitScale - 1) * totalH,
            }),
          }}
        >
          {/* Fret number gutter */}
          <div style={{ width: GUTTER_W }}>
            {/* Fret 0 selects the open strings, so a box can start at the nut. */}
            {Array.from({ length: instrument.frets + 1 }).map((_, fret) => {
              const isInlay = instrument.inlays.includes(fret);
              const isSizing = selectionStart !== null;
              const isAnchor = fret === selectionStart;
              const isBoundary = activeBox !== null && (fret === activeBox.start || fret === activeBox.end);

              let spanStyle;
              if (isAnchor) {
                spanStyle = {
                  background: c.root,
                  border: "none",
                  color: c.rootText,
                  fontWeight: 700,
                  opacity: 1,
                };
              } else if (isSizing) {
                // step 2: every other fret becomes a plain, unmistakable picker
                spanStyle = {
                  background: "#FFFFFF",
                  border: "none",
                  color: "#15130F",
                  fontWeight: 500,
                  opacity: 1,
                };
              } else if (isBoundary) {
                spanStyle = {
                  background: c.root,
                  border: "none",
                  color: c.rootText,
                  fontWeight: 700,
                  opacity: 1,
                };
              } else {
                spanStyle = {
                  background: "transparent",
                  border: `1px solid ${isInlay ? c.muted : c.panelEdge}`,
                  color: isInlay ? c.muted : c.text,
                  fontWeight: 400,
                  opacity: isInlay ? 0.85 : 0.55,
                };
              }

              return (
                <React.Fragment key={fret}>
                <button
                  onClick={() => selectFret(fret)}
                  aria-label={fret === 0 ? "Open strings" : `Fret ${fret}`}
                  style={{
                    height: fret === 0 ? OPEN_H : ROW_H,
                    width: "100%",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    background: "transparent",
                    border: "none",
                    padding: 0,
                  }}
                >
                  <span
                    style={{
                      minWidth: 20,
                      padding: "2px 5px",
                      borderRadius: 5,
                      textAlign: "center",
                      fontFamily: "'IBM Plex Mono', monospace",
                      fontSize: 10,
                      ...spanStyle,
                    }}
                  >
                    {fret}
                  </span>
                </button>
                {fret === 0 && <div style={{ height: NUT_H }} />}
                </React.Fragment>
              );
            })}
          </div>

          {/* Grid */}
          <div style={{ position: "relative", width: gridW }}>
            {/* active box highlight band (full width when no strings are selected) */}
            {activeBox !== null && selectedStrings.length === 0 && (
              <div
                style={{
                  position: "absolute",
                  left: 0,
                  width: gridW,
                  top: rowTop(activeBox.start),
                  height: rowBottom(activeBox.end) - rowTop(activeBox.start),
                  background: c.band,
                  pointerEvents: "none",
                }}
              />
            )}

            {/* selected-string bands: the open-string cell marks the selection, and the
                column is highlighted within the box, or down the whole neck without one */}
            {selectedStrings.map((sIdx) => (
              <React.Fragment key={`str-${sIdx}`}>
                {!(activeBox && activeBox.start === 0) && (
                <div
                  style={{
                    position: "absolute",
                    left: sIdx * COL_W,
                    width: COL_W,
                    top: 0,
                    height: activeBox ? OPEN_H : totalH,
                    background: c.band,
                    pointerEvents: "none",
                  }}
                />
                )}
                {activeBox && (
                  <div
                    style={{
                      position: "absolute",
                      left: sIdx * COL_W,
                      width: COL_W,
                      top: rowTop(activeBox.start),
                      height: rowBottom(activeBox.end) - rowTop(activeBox.start),
                      background: c.band,
                      pointerEvents: "none",
                    }}
                  />
                )}
              </React.Fragment>
            ))}

            {/* Two-step onboarding tooltip: step 1 points at FRET_TIP_TARGET ("start a
                box"); once that first tap drops an anchor, step 2 points at a nearby
                fret ("set its width"). One dismissal / don't-show-again covers both. */}
            {!fretTipDismissed && !dontShowFretTip && onboarded && !installHintVisible && !hasUsedBox && (
              <OnboardingTip
                fret={FRET_TIP_TARGET}
                text="Tap a fret to start a box, tap another to set its width"
                colors={c}
                checked={fretTipCheckbox}
                onCheck={setFretTipCheckbox}
                onDismiss={dismissFretTip}
              />
            )}
            {!fretTipDismissed && !dontShowFretTip && onboarded && !installHintVisible && selectionStart !== null && !hasSetBoxWidth && (
              <OnboardingTip
                fret={widthTipFret(selectionStart, instrument.frets)}
                text="Now tap another fret to set the box's width"
                colors={c}
                checked={fretTipCheckbox}
                onCheck={setFretTipCheckbox}
                onDismiss={dismissFretTip}
              />
            )}

            {/* double-stop connectors */}
            {doubleStopPairs.length > 0 && (
              <svg
                width={gridW}
                height={totalH}
                style={{ position: "absolute", top: 0, left: 0, pointerEvents: "none" }}
              >
                {/* dimmed pairs first, so chord pairs draw on top of them */}
                {[...doubleStopPairs]
                  .sort((p, q) => pairStyle(q).dim - pairStyle(p).dim)
                  .map((p) => (
                    <DoubleStopMark
                      key={`${p.kind}-${p.key}`}
                      marking={dsMarking}
                      x1={p.a.s * COL_W + COL_W / 2}
                      y1={rowCenter(p.a.f)}
                      x2={p.b.s * COL_W + COL_W / 2}
                      y2={rowCenter(p.b.f)}
                      {...pairStyle(p)}
                    />
                  ))}
              </svg>
            )}

            {/* vertical string lines */}
            {strings.map((st, sIdx) => {
              // A short string (banjo's 5th) starts at its open-note position on
              // the neck instead of the nut, and is the thinnest string.
              const top = st.startFret > 0 ? OPEN_H + NUT_H + (st.startFret - 1) * ROW_H + ROW_H / 2 : 0;
              return (
                <div
                  key={sIdx}
                  style={{
                    position: "absolute",
                    top,
                    height: totalH - top,
                    left: sIdx * COL_W + COL_W / 2,
                    width: st.startFret > 0 ? 1 : 1 + (strings.length - 1 - sIdx) * 0.3,
                    background: c.string,
                  }}
                />
              );
            })}

            {/* mini nut for a short string, just below its open-note position */}
            {strings.map((st, sIdx) =>
              st.startFret > 0 ? (
                <div
                  key={`nut-${sIdx}`}
                  style={{
                    position: "absolute",
                    top: OPEN_H + NUT_H + st.startFret * ROW_H - NUT_H,
                    left: sIdx * COL_W + COL_W * 0.2,
                    width: COL_W * 0.6,
                    height: NUT_H,
                    background: c.nut,
                    borderRadius: 1,
                  }}
                />
              ) : null
            )}

            {/* open row */}
            <div style={{ height: OPEN_H, display: "flex", position: "relative" }}>
              {strings.map((st, sIdx) => {
                const note = st.note;
                return (
                  <button
                    key={sIdx}
                    onClick={() => toggleString(sIdx)}
                    aria-label={`Highlight string ${strings.length - sIdx} (${note})`}
                    aria-pressed={selectedStrings.includes(sIdx)}
                    style={{
                      width: COL_W,
                      height: OPEN_H,
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      background: "transparent",
                      border: "none",
                      padding: 0,
                      cursor: "pointer",
                    }}
                  >
                    {st.startFret === 0 && (
                      <NoteCell
                        note={note}
                        fret={0}
                        isOpen
                        opacity={noteOpacity(sIdx, 0, true)}
                        playing={loop.playingKey === `${sIdx}:0`}
                        inScaleMap={inScaleMap}
                        labelMode={labelMode}
                        scale={scale}
                        isRoot={NOTES.indexOf(note) === rootIdx}
                        chordRole={chordRole(note)}
                        colors={c}
                        activeBox={activeBox}
                        instrumentKey={instrumentKey}
                      />
                    )}
                  </button>
                );
              })}
            </div>

            {/* nut */}
            <div style={{ height: NUT_H, background: c.nut }} />

            {/* fret rows */}
            {Array.from({ length: instrument.frets }).map((_, i) => {
              const fret = i + 1;
              const isInlay = instrument.inlays.includes(fret);
              const isDouble = fret === 12;
              return (
                <div
                  key={fret}
                  style={{ height: ROW_H, display: "flex", position: "relative", borderBottom: `1px solid ${c.fretWire}` }}
                >
                  {isInlay && !isDouble && (
                    <div
                      style={{
                        position: "absolute",
                        left: inlayPos.center,
                        top: "50%",
                        transform: "translate(-50%,-50%)",
                        width: 7,
                        height: 7,
                        borderRadius: "50%",
                        background: c.inlay,
                      }}
                    />
                  )}
                  {isDouble && (
                    <>
                      <div
                        style={{
                          position: "absolute",
                          left: inlayPos.left,
                          top: "50%",
                          transform: "translate(-50%,-50%)",
                          width: 7,
                          height: 7,
                          borderRadius: "50%",
                          background: c.inlay,
                        }}
                      />
                      <div
                        style={{
                          position: "absolute",
                          left: inlayPos.right,
                          top: "50%",
                          transform: "translate(-50%,-50%)",
                          width: 7,
                          height: 7,
                          borderRadius: "50%",
                          background: c.inlay,
                        }}
                      />
                    </>
                  )}
                  {strings.map((st, sIdx) => {
                    // Fret relative to where this string starts (0 = its open note);
                    // a short string has nothing to show above its start fret.
                    const localFret = fret - st.startFret;
                    const note = noteAt(st.note, localFret);
                    const hearable = loop.on && localFret >= 0 && (inScaleMap.has(NOTES.indexOf(note)) || localFret === 0);
                    return (
                      <div
                        key={sIdx}
                        onClick={hearable ? () => tapNote(sIdx, fret) : undefined}
                        style={{
                          width: COL_W,
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "center",
                          cursor: hearable ? "pointer" : undefined,
                        }}
                      >
                        {localFret >= 0 && (
                          <NoteCell
                            note={note}
                            fret={fret}
                            isOpen={localFret === 0}
                            opacity={noteOpacity(sIdx, fret, false)}
                            playing={loop.playingKey === `${sIdx}:${fret}`}
                            inScaleMap={inScaleMap}
                            labelMode={labelMode}
                            scale={scale}
                            isRoot={NOTES.indexOf(note) === rootIdx}
                            chordRole={chordRole(note)}
                            colors={c}
                            activeBox={activeBox}
                            instrumentKey={instrumentKey}
                          />
                        )}
                      </div>
                    );
                  })}
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Backdrop */}
      {panel && <div onClick={() => setPanel(null)} style={{ position: "fixed", inset: 0, zIndex: 5 }} />}

      {/* Bottom control bar + option panel wrapper. The panel is positioned
          absolutely (anchored above the bar) so opening it never changes the
          height of the fretboard's scroll container above and re-triggers
          the fit-scale ResizeObserver. */}
      <div style={{ position: "relative", flexShrink: 0 }}>

      {/* Option panel */}
      {panel && (
        <div
          style={{
            position: "absolute",
            bottom: "100%",
            left: 0,
            right: 0,
            zIndex: 6,
            background: c.panel,
            borderTop: `1px solid ${c.panelEdge}`,
            // Grow to fit the content; scroll only if it can't fit above the bar.
            maxHeight: "calc(100dvh - 72px - env(safe-area-inset-top))",
            overflowY: "auto",
            display: "flex",
            justifyContent: "center",
          }}
        >
        <div style={{ width: "100%", maxWidth: 480, padding: "16px 16px 20px" }}>
          {panel === "key" && (
            <div>
              <div
                style={{
                  fontFamily: "'IBM Plex Mono', monospace",
                  fontSize: 11,
                  letterSpacing: "0.08em",
                  color: c.muted,
                  marginBottom: 8,
                }}
              >
                ROOT
              </div>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(6, 1fr)", gap: 8, marginBottom: 16 }}>
                {NOTES.map((n) => (
                  <button key={n} onClick={() => setRoot(n)} style={pillStyle(n === root, c)}>
                    {n}
                  </button>
                ))}
              </div>

              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  marginBottom: 10,
                }}
              >
                <span
                  style={{
                    fontFamily: "'IBM Plex Mono', monospace",
                    fontSize: 11,
                    letterSpacing: "0.08em",
                    color: c.muted,
                  }}
                >
                  SCALES
                </span>
                <button
                  onClick={() => setScaleEditMode((e) => !e)}
                  aria-label={scaleEditMode ? "Done editing" : "Edit scale list"}
                  style={{
                    width: 28,
                    height: 28,
                    borderRadius: "50%",
                    border: `1px solid ${c.panelEdge}`,
                    background: scaleEditMode ? c.root : "transparent",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    color: scaleEditMode ? c.rootText : c.text,
                  }}
                >
                  {scaleEditMode ? <Check size={14} /> : <Pencil size={14} />}
                </button>
              </div>

              <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
                {visibleScaleNames.map((s) => (
                  <div key={s} style={{ position: "relative" }}>
                    <button
                      onClick={() => {
                        if (scaleEditMode) {
                          hideScale(s);
                        } else {
                          setScaleName(s);
                          setPanel(null);
                        }
                      }}
                      style={pillStyle(s === scaleName, c)}
                    >
                      {s}
                    </button>
                    {scaleEditMode && (
                      <span
                        style={{
                          position: "absolute",
                          top: -6,
                          right: -6,
                          width: 16,
                          height: 16,
                          borderRadius: "50%",
                          background: "#B0413E",
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "center",
                          pointerEvents: "none",
                        }}
                      >
                        <Minus size={10} color="#FFFFFF" />
                      </span>
                    )}
                  </div>
                ))}
                {!scaleEditMode &&
                  hiddenScales.slice(0, 2).map((s) => (
                    <div key={s} style={{ position: "relative" }}>
                      <button onClick={() => previewTap(s)} style={{ ...pillStyle(false, c), opacity: 0.6 }}>
                        {s}
                      </button>
                      <span
                        style={{
                          position: "absolute",
                          top: -6,
                          right: -6,
                          width: 16,
                          height: 16,
                          borderRadius: "50%",
                          background: c.toneBorder,
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "center",
                          pointerEvents: "none",
                        }}
                      >
                        <Plus size={10} color={c.bg} />
                      </span>
                    </div>
                  ))}
              </div>

              {/* Hidden modes: only reachable in edit mode, collapses away on exit */}
              <div
                style={{
                  maxHeight: scaleEditMode ? 400 : 0,
                  opacity: scaleEditMode ? 1 : 0,
                  overflow: "hidden",
                  transition: "max-height 0.25s ease, opacity 0.2s ease",
                  marginTop: scaleEditMode && hiddenScales.length > 0 ? 14 : 0,
                }}
              >
                {hiddenScales.length > 0 && (
                  <>
                    <div
                      style={{
                        fontFamily: "'IBM Plex Mono', monospace",
                        fontSize: 10,
                        letterSpacing: "0.08em",
                        color: c.muted,
                        marginBottom: 8,
                      }}
                    >
                      HIDDEN
                    </div>
                    <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
                      {hiddenScales.map((s) => (
                        <div key={s} style={{ position: "relative" }}>
                          <button
                            onClick={() => restoreScale(s)}
                            style={{ ...pillStyle(false, c), opacity: 0.6 }}
                          >
                            {s}
                          </button>
                          <span
                            style={{
                              position: "absolute",
                              top: -6,
                              right: -6,
                              width: 16,
                              height: 16,
                              borderRadius: "50%",
                              background: c.toneBorder,
                              display: "flex",
                              alignItems: "center",
                              justifyContent: "center",
                              pointerEvents: "none",
                            }}
                          >
                            <Plus size={10} color={c.bg} />
                          </span>
                        </div>
                      ))}
                    </div>
                  </>
                )}
              </div>
            </div>
          )}

          {panel === "loop" && (
            <div>
              <SectionLabel colors={c}>TIME SIGNATURE</SectionLabel>
              <OptionGrid
                options={TIME_SIGS}
                current={TIME_SIGS.find((t) => t.beats === loop.settings.beatsPerBar)?.key}
                onSelect={(k) => loop.set({ beatsPerBar: TIME_SIGS.find((t) => t.key === k).beats })}
                colors={c}
              />
              <SectionLabel colors={c} top>NOTES PER BEAT</SectionLabel>
              <OptionGrid options={SUBDIVS} current={loop.settings.subdiv} onSelect={(k) => loop.set({ subdiv: k })} colors={c} />
              <SectionLabel colors={c} top>DIRECTION</SectionLabel>
              <OptionGrid options={DIRECTIONS} current={loop.settings.direction} onSelect={(k) => loop.set({ direction: k })} colors={c} />
              <SectionLabel colors={c} top>OPTIONS</SectionLabel>
              <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
                <button onClick={() => loop.set({ click: !loop.settings.click })} style={pillStyle(loop.settings.click, c)}>Click</button>
                <button onClick={() => loop.set({ countIn: !loop.settings.countIn })} style={pillStyle(loop.settings.countIn, c)}>1-bar count-in</button>
                <button onClick={() => loop.set({ trainer: !loop.settings.trainer })} style={pillStyle(loop.settings.trainer, c)}>
                  Speed trainer: +5 BPM every 2 loops
                </button>
              </div>
              <div style={{ marginTop: 14, fontSize: 11, color: c.muted, fontFamily: "'IBM Plex Mono', monospace", lineHeight: 1.6 }}>
                {activeBox === null && selectedStrings.length === 0
                  ? "One octave from the root. Make a fret box or pick strings to loop that shape instead. "
                  : ""}
                {loopSequence.length > 0
                  ? `${loopSequence.length} notes: ` + loopSequence.map((n) => midiName(n.midi)).join(" ")
                  : "No scale notes in this box."}
              </div>
            </div>
          )}

          {panel === "labels" && (
            <div>
              <div
                style={{
                  fontFamily: "'IBM Plex Mono', monospace",
                  fontSize: 11,
                  letterSpacing: "0.08em",
                  color: c.muted,
                  marginBottom: 8,
                }}
              >
                LABELS
              </div>
              <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                {PRIMARY_LABEL_MODES.map((m) => {
                  const Icon = m.icon;
                  const isActive = m.key === labelMode;
                  return (
                    <button
                      key={m.key}
                      onClick={() => {
                        setLabelMode(m.key);
                        setPanel(null);
                      }}
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: 10,
                        width: "100%",
                        padding: "10px 14px",
                        borderRadius: 10,
                        border: `1px solid ${isActive ? c.root : c.panelEdge}`,
                        background: isActive ? "rgba(201,151,59,0.12)" : "transparent",
                        color: isActive ? c.root : c.text,
                        fontSize: 14,
                        fontFamily: "'IBM Plex Sans', sans-serif",
                        textAlign: "left",
                      }}
                    >
                      <Icon size={16} />
                      <span style={{ flex: 1 }}>{m.label}</span>
                      {isActive && <Check size={16} />}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {panel === "more" && (
            <div>
              <div
                style={{
                  fontFamily: "'IBM Plex Mono', monospace",
                  fontSize: 11,
                  letterSpacing: "0.08em",
                  color: c.muted,
                  marginBottom: 8,
                }}
              >
                INSTRUMENT
              </div>
              <OptionGrid
                options={Object.keys(INSTRUMENTS).map((k) => ({ key: k, label: INSTRUMENTS[k].label }))}
                current={instrumentKey}
                onSelect={(k) => setInstrumentKey(k)}
                colors={c}
              />

              <div
                style={{
                  fontFamily: "'IBM Plex Mono', monospace",
                  fontSize: 11,
                  letterSpacing: "0.08em",
                  color: c.muted,
                  margin: "14px 0 8px",
                }}
              >
                TUNING
              </div>
              <OptionGrid
                options={tuningNames.map((t) => ({ key: t, label: t }))}
                current={tuningName}
                onSelect={(t) => setTuningName(t)}
                colors={c}
              />

              <div
                style={{
                  fontFamily: "'IBM Plex Mono', monospace",
                  fontSize: 11,
                  letterSpacing: "0.08em",
                  color: c.muted,
                  margin: "14px 0 8px",
                }}
              >
                DOUBLE STOPS
              </div>
              <button
                onClick={() => {
                  setDsOn((v) => !v);
                  setPanel(null);
                }}
                aria-pressed={dsOn}
                style={{ ...pillStyle(dsOn, c), display: "flex", alignItems: "center", gap: 8 }}
              >
                <DoubleStopIcon size={14} />
                Double stops
              </button>
              {dsOn && dsChordList.length > 0 && (
                <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 10 }}>
                  <button
                    onClick={() => setDsChords(isPreset ? [] : CHORD_PRESET)}
                    aria-pressed={isPreset}
                    style={pillStyle(isPreset, c)}
                  >
                    {CHORD_PRESET.map((id) => dsChordList.find((ch) => ch.id === id).label).join(" ")}
                  </button>
                  {dsChordList.map((ch) => {
                    const on = dsChords.includes(ch.id);
                    const col = c.chord[ch.id];
                    return (
                      <button
                        key={ch.id}
                        onClick={() => toggleChord(ch.id)}
                        aria-pressed={on}
                        aria-label={`${ch.label} chord`}
                        style={{
                          ...pillStyle(false, c),
                          minWidth: 44,
                          fontFamily: "'IBM Plex Mono', monospace",
                          border: `1px solid ${on ? col : c.panelEdge}`,
                          background: on ? col : "transparent",
                          color: on ? c.rootText : c.text,
                          fontWeight: on ? 700 : 500,
                        }}
                      >
                        {ch.label}
                      </button>
                    );
                  })}
                </div>
              )}

              <div
                style={{
                  fontFamily: "'IBM Plex Mono', monospace",
                  fontSize: 11,
                  letterSpacing: "0.08em",
                  color: c.muted,
                  margin: "14px 0 8px",
                }}
              >
                EXPERIMENTAL
              </div>
              <button
                onClick={() => {
                  loop.setOn((v) => !v);
                  setPanel(null);
                }}
                aria-pressed={loop.on}
                style={{ ...pillStyle(loop.on, c), display: "flex", alignItems: "center", gap: 8, marginBottom: 8 }}
              >
                <Play size={14} />
                Scale loop (beta)
              </button>
              <button
                onClick={() => setLabelMode((m) => (m === "finger" ? "note" : "finger"))}
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 8,
                  padding: "8px 14px",
                  borderRadius: 20,
                  border: `1px solid ${labelMode === "finger" ? c.root : c.panelEdge}`,
                  background: labelMode === "finger" ? "rgba(201,151,59,0.12)" : "transparent",
                  color: labelMode === "finger" ? c.root : c.text,
                  fontSize: 13,
                  fontFamily: "'IBM Plex Sans', sans-serif",
                }}
              >
                <Fingerprint size={14} />
                Finger position labels (beta)
              </button>
              <div style={{ display: "flex", alignItems: "center", gap: 8, marginTop: 8, flexWrap: "wrap" }}>
                <span style={{ fontSize: 13, color: c.muted }}>Double-stop mark</span>
                {["bar", "capsule"].map((m) => (
                  <button key={m} onClick={() => setDsMarking(m)} style={pillStyle(m === dsMarking, c)}>
                    {m === "bar" ? "Bar" : "Capsule"}
                  </button>
                ))}
              </div>

              <div
                style={{
                  fontFamily: "'IBM Plex Mono', monospace",
                  fontSize: 11,
                  letterSpacing: "0.08em",
                  color: c.muted,
                  margin: "14px 0 8px",
                }}
              >
                SHARE & SUPPORT
              </div>
              {/* One row: Share (QR), then the wider support button, which opens the
                  donation links in a modal. */}
              <div style={{ display: "flex", gap: 8 }}>
                <button
                  onClick={() => {
                    setPanel(null);
                    setShareOpen(true);
                  }}
                  aria-label="Share Fretwork"
                  style={{ ...primaryButtonStyle(c), ...rowBtn }}
                >
                  <QrCode size={14} />
                  Share
                </button>
                <button
                  onClick={() => {
                    setPanel(null);
                    setSupportOpen(true);
                  }}
                  style={{ ...primaryButtonStyle(c), ...rowBtn, flex: "2 1 0" }}
                >
                  <Heart size={14} />
                  {SUPPORT_LABEL}
                </button>
              </div>
            </div>
          )}
        </div>
        </div>
      )}

      {!onboarded && (
        <FirstRun
          colors={c}
          logoUrl={logoMarkUrl}
          instruments={Object.entries(INSTRUMENTS).map(([key, ins]) => ({ key, label: ins.label }))}
          onPick={(key) => {
            setInstrumentKey(key);
            setTuningName(Object.keys(INSTRUMENTS[key].tunings)[0]);
            setOnboarded(true);
          }}
        />
      )}

      {!panel && installHintVisible && <InstallHint colors={c} onDone={() => setInstallHintSeen(true)} />}

      {/* Double stops toolbar: only while the mode is on */}
      {dsOn && (
        <div
          style={{
            display: "flex",
            justifyContent: "center",
            padding: "8px 12px",
            borderTop: `1px solid ${c.panelEdge}`,
            background: c.panel,
            position: "relative",
            zIndex: 6,
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 8, width: "100%", maxWidth: 480 }}>
            <DoubleStopIcon size={16} color={c.muted} />
            <div
              role="radiogroup"
              aria-label="Double stop interval"
              style={{ flex: 1, display: "flex", border: `1px solid ${c.panelEdge}`, borderRadius: 20, padding: 2, gap: 2 }}
            >
              {["third", "sixth", "both"].map((m) => {
                const on = m === dsInterval;
                return (
                  <button
                    key={m}
                    role="radio"
                    aria-checked={on}
                    onClick={() => setDsInterval(m)}
                    style={{
                      flex: 1,
                      minHeight: 34,
                      borderRadius: 18,
                      border: "none",
                      background: on ? c.root : "transparent",
                      color: on ? c.rootText : c.text,
                      fontSize: 13,
                      fontWeight: on ? 700 : 500,
                      fontFamily: "'IBM Plex Sans', sans-serif",
                      cursor: "pointer",
                    }}
                  >
                    {dsDisplay[m]}
                  </button>
                );
              })}
            </div>
            <button onClick={() => setDsOn(false)} aria-label="Turn off double stops" style={roundBtn(c)}>
              <X size={14} />
            </button>
          </div>
        </div>
      )}

      {/* Scale loop transport (Experimental): only while the mode is on */}
      {loop.on && (
        <div
          style={{
            display: "flex",
            justifyContent: "center",
            padding: "8px 12px",
            borderTop: `1px solid ${c.panelEdge}`,
            background: c.panel,
            position: "relative",
            zIndex: 6,
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 8, width: "100%", maxWidth: 480 }}>
            <button
              onClick={() => (loop.playing ? loop.stop() : loop.start())}
              disabled={!loop.playing && loopSequence.length === 0}
              aria-label={loop.playing ? "Stop" : "Play"}
              style={{ ...roundBtn(c, true), width: 40, height: 40, opacity: !loop.playing && loopSequence.length === 0 ? 0.4 : 1 }}
            >
              {loop.playing ? <Square size={16} fill="currentColor" /> : <Play size={18} fill="currentColor" />}
            </button>
            <button onClick={() => loop.setBpm((b) => b - 5)} disabled={loop.settings.bpm <= BPM_MIN} aria-label="Slower" style={roundBtn(c)}>
              <Minus size={14} />
            </button>
            <div style={{ textAlign: "center", minWidth: 36, fontFamily: "'IBM Plex Mono', monospace" }}>
              <div style={{ fontSize: 17, fontWeight: 700, color: c.text, lineHeight: 1 }}>{loop.settings.bpm}</div>
              <div style={{ fontSize: 9, color: c.muted, letterSpacing: "0.08em" }}>BPM</div>
            </div>
            <button onClick={() => loop.setBpm((b) => b + 5)} disabled={loop.settings.bpm >= BPM_MAX} aria-label="Faster" style={roundBtn(c)}>
              <Plus size={14} />
            </button>
            <button onClick={loop.tapTempo} aria-label="Tap tempo" style={{ ...pillStyle(false, c), padding: "6px 10px", fontSize: 12, flexShrink: 0 }}>
              Tap
            </button>
            <div style={{ flex: 1, display: "flex", flexDirection: "column", alignItems: "center", gap: 3, minWidth: 0 }}>
              <div style={{ display: "flex", gap: 4 }}>
                {Array.from({ length: loop.settings.beatsPerBar }).map((_, i) => {
                  const counting = loop.beatNow <= -2;
                  const lit = counting ? -2 - loop.beatNow === i : loop.beatNow === i;
                  return (
                    <div
                      key={i}
                      style={{ width: 7, height: 7, borderRadius: "50%", background: lit ? (counting ? c.toneBorder : c.root) : c.panelEdge }}
                    />
                  );
                })}
              </div>
              <div style={{ fontSize: 9, color: c.muted, fontFamily: "'IBM Plex Mono', monospace", whiteSpace: "nowrap", overflow: "hidden", maxWidth: "100%" }}>
                {loop.beatNow <= -2 ? "count-in" : loop.playing ? `loop ${loop.loopCount + 1}` : `${loopSequence.length} notes`}
              </div>
            </div>
            <button
              onClick={() => togglePanel("loop")}
              aria-label="Scale loop settings"
              style={{ ...roundBtn(c), borderColor: panel === "loop" ? c.root : c.panelEdge, color: panel === "loop" ? c.root : c.text }}
            >
              <SlidersHorizontal size={14} />
            </button>
            <button onClick={() => loop.setOn(false)} aria-label="Turn off scale loop" style={roundBtn(c)}>
              <X size={14} />
            </button>
          </div>
        </div>
      )}

      {/* Bottom control bar */}
      <div
        style={{
          display: "flex",
          justifyContent: "center",
          padding: "10px 12px",
          paddingBottom: "calc(10px + env(safe-area-inset-bottom))",
          borderTop: `1px solid ${c.panelEdge}`,
          background: c.panel,
          position: "relative",
          zIndex: 6,
        }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 8,
            width: "100%",
            maxWidth: 480,
          }}
        >
          <div
            aria-hidden="true"
            title="Fretwork"
            style={{
              width: 22,
              height: 22,
              flexShrink: 0,
              backgroundColor: c.root,
              WebkitMaskImage: `url(${logoMarkUrl})`,
              maskImage: `url(${logoMarkUrl})`,
              WebkitMaskRepeat: "no-repeat",
              maskRepeat: "no-repeat",
              WebkitMaskPosition: "center",
              maskPosition: "center",
              WebkitMaskSize: "contain",
              maskSize: "contain",
            }}
          />
          <Chip
            label={`${root} · ${scaleName}`}
            active={panel === "key"}
            onClick={() => togglePanel("key")}
            accent
            colors={c}
          />
          <div style={{ flex: 1 }} />
          <LabelModeButton labelMode={labelMode} active={panel === "labels"} onClick={() => togglePanel("labels")} colors={c} />
          <button
            onClick={() => setTheme((t) => (t === "dark" ? "light" : "dark"))}
            aria-label={theme === "dark" ? "Switch to light theme" : "Switch to dark theme"}
            style={{
              flexShrink: 0,
              width: 32,
              height: 32,
              borderRadius: "50%",
              border: `1px solid ${c.panelEdge}`,
              background: "transparent",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              color: c.text,
            }}
          >
            {theme === "dark" ? <Sun size={16} /> : <Moon size={16} />}
          </button>
          <button
            onClick={() => togglePanel("more")}
            aria-label="More settings"
            style={{
              flexShrink: 0,
              width: 32,
              height: 32,
              borderRadius: "50%",
              border: `1px solid ${panel === "more" ? c.root : c.panelEdge}`,
              background: panel === "more" ? "rgba(201,151,59,0.12)" : "transparent",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              color: panel === "more" ? c.root : c.text,
            }}
          >
            <MoreHorizontal size={16} />
          </button>
        </div>
      </div>
      </div>
      {shareOpen && <ShareSheet colors={c} onClose={() => setShareOpen(false)} />}
      {supportOpen && <SupportModal colors={c} onClose={() => setSupportOpen(false)} />}
    </div>
  );
}

// Finger position (beta): assumes a 4-finger hand and a single, unshifted
// position within the user-selected reference box. Guitar/ukulele use a
// fixed one-finger-per-fret position (CAGED-style), independent of which
// frets are actually diatonic. Mandolin follows the "next scale note, next
// finger" convention instead: fingers are assigned in order to the in-scale
// frets on a given string within the box, skipping non-scale frets entirely
// rather than counting fret distance. Anything outside the box, or beyond a
// 4-finger reach within it, is unknown rather than guessed, so it shows a
// dash.
function fingerLabel(note, fret, activeBox, inScaleMap, instrumentKey) {
  if (activeBox === null || fret < activeBox.start || fret > activeBox.end) return "–";
  // Banjo fingering conventions haven't been researched yet (see DECISIONS.md),
  // so it shows "unknown" rather than borrowing another instrument's rule.
  if (instrumentKey === "banjo") return "–";

  if (instrumentKey === "mandolin") {
    const pitchClass = NOTES.indexOf(note);
    const openPitch = (((pitchClass - fret) % 12) + 12) % 12;
    let rank = 0;
    for (let f = Math.max(1, activeBox.start); f <= fret; f++) {
      if (inScaleMap.has((openPitch + f) % 12)) rank++;
    }
    return rank <= 4 ? String(rank) : "–";
  }

  const offset = fret - Math.max(1, activeBox.start); // open position: fret 1 is finger 1
  return offset <= 3 ? String(offset + 1) : "–";
}

// How a double stop is marked. Swappable because bar vs capsule hasn't been
// tested with players yet (see the spec's "Relationship marking").
// - bar: a thick bar from note center to note center; the note tokens cover its
//   ends, so it reads as one rigid object rather than an arrow.
// - capsule: a tinted rounded band around both notes.
// Two notes joined by a bar: the double-stop mark in miniature.
function DoubleStopIcon({ size = 14, color = "currentColor" }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={2} aria-hidden="true" style={{ flexShrink: 0 }}>
      <line x1="9.3" y1="14.7" x2="14.7" y2="9.3" strokeWidth={4} strokeLinecap="round" />
      <circle cx="6.5" cy="17.5" r="4" fill="none" />
      <circle cx="17.5" cy="6.5" r="4" fill="none" />
    </svg>
  );
}

function DoubleStopMark({ marking, x1, y1, x2, y2, color, dim }) {
  const opacity = dim ? 0.18 : 0.9;
  if (marking === "capsule") {
    const dx = x2 - x1;
    const dy = y2 - y1;
    const len = Math.sqrt(dx * dx + dy * dy);
    const angle = (Math.atan2(dy, dx) * 180) / Math.PI;
    const r = 18;
    return (
      <rect
        x={-len / 2 - r}
        y={-r}
        width={len + 2 * r}
        height={2 * r}
        rx={r}
        transform={`translate(${(x1 + x2) / 2} ${(y1 + y2) / 2}) rotate(${angle})`}
        fill={color}
        fillOpacity={dim ? 0.06 : 0.22}
        stroke={color}
        strokeOpacity={opacity}
        strokeWidth={1.5}
      />
    );
  }
  // A pair that skips a string (guitar 6ths) bows outward, so it doesn't run
  // straight through the note on the string in between and read as a chain.
  if (Math.abs(x2 - x1) > COL_W * 1.5) {
    const dx = x2 - x1;
    const dy = y2 - y1;
    const len = Math.sqrt(dx * dx + dy * dy);
    const bow = 22;
    const cx = (x1 + x2) / 2 + (dy / len) * bow;
    const cy = (y1 + y2) / 2 - (dx / len) * bow;
    return (
      <path d={`M ${x1} ${y1} Q ${cx} ${cy} ${x2} ${y2}`} fill="none" stroke={color} strokeWidth={7} strokeLinecap="round" opacity={opacity} />
    );
  }
  return <line x1={x1} y1={y1} x2={x2} y2={y2} stroke={color} strokeWidth={7} strokeLinecap="round" opacity={opacity} />;
}

function NoteCell({ note, fret, inScaleMap, labelMode, scale, isRoot, isOpen, colors, activeBox, instrumentKey, chordRole = null, opacity = 1, playing = false }) {
  // The note the scale loop is sounding right now pops and glows, even if faded.
  const fade = playing
    ? { opacity: 1, transform: "scale(1.3)", boxShadow: `0 0 0 3px ${colors.root}, 0 0 16px 4px ${colors.glow}`, transition: "transform 0.05s ease" }
    : { opacity, transition: "opacity 0.15s ease, transform 0.15s ease" };
  // A faded token sits on an opaque backing in the page color, so the string
  // line doesn't show through it — only the token itself fades.
  const backed = (token, radius) =>
    opacity < 1 && !playing ? <div style={{ background: colors.bg, borderRadius: radius }}>{token}</div> : token;
  const pitchClass = NOTES.indexOf(note);
  const degreeIdx = inScaleMap.get(pitchClass);
  const inScale = degreeIdx !== undefined;

  if (!inScale) {
    if (!isOpen) return null;
    return backed(
      <div
        style={{
          fontFamily: "'IBM Plex Mono', monospace",
          fontSize: 11,
          color: colors.muted,
          background: colors.bg,
          padding: "2px 5px",
          borderRadius: 4,
          ...fade,
        }}
      >
        {note}
      </div>,
      4
    );
  }

  // Single-chord double stops: chord root filled, chord 3rd ringed (see chordRole).
  const filled = isRoot || chordRole?.role === "R";
  const ringed = !isRoot && chordRole?.role === "3";

  let label = note;
  if (labelMode === "degree") {
    label = scale.degrees[degreeIdx];
  } else if (labelMode === "finger") {
    label = isOpen ? "O" : fingerLabel(note, fret, activeBox, inScaleMap, instrumentKey);
  }

  return backed(
    <div
      style={{
        width: 27,
        height: 27,
        borderRadius: "50%",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        fontFamily: "'IBM Plex Mono', monospace",
        fontSize: 11,
        fontWeight: filled ? 700 : 500, // bold so the label reads against the fill
        background: isRoot ? colors.root : filled ? chordRole.color : colors.bg,
        color: filled ? colors.rootText : colors.toneText,
        border: filled ? "none" : ringed ? `3px solid ${chordRole.color}` : `1.5px solid ${colors.toneBorder}`,
        ...fade,
      }}
    >
      {label}
    </div>,
    "50%"
  );
}

// Fret the step-2 ("set its width") tooltip points at: two frets past the
// anchor, or two before it near the end of the neck so the tooltip stays on it.
function widthTipFret(anchor, frets) {
  return anchor + 2 <= frets - 2 ? anchor + 2 : anchor - 2;
}

function OnboardingTip({ fret, text, colors, checked, onCheck, onDismiss }) {
  return (
    <div
      style={{
        position: "absolute",
        left: 6,
        top: OPEN_H + NUT_H + (fret - 1) * ROW_H + ROW_H / 2 - 20,
        width: 190,
        zIndex: 4,
        background: colors.panel,
        border: `1px solid ${colors.panelEdge}`,
        borderRadius: 10,
        boxShadow: `0 0 20px 3px ${colors.glow}`,
        padding: "10px 12px 12px",
      }}
    >
      <div
        style={{
          position: "absolute",
          left: -6,
          top: 20,
          width: 11,
          height: 11,
          background: colors.panel,
          borderLeft: `1px solid ${colors.panelEdge}`,
          borderBottom: `1px solid ${colors.panelEdge}`,
          transform: "rotate(45deg)",
        }}
      />
      <div style={{ fontSize: 12, color: colors.text, lineHeight: 1.4, marginBottom: 10 }}>{text}</div>
      <label
        style={{
          display: "flex",
          alignItems: "center",
          gap: 6,
          fontSize: 11,
          color: colors.muted,
          marginBottom: 10,
          cursor: "pointer",
        }}
      >
        <input
          type="checkbox"
          checked={checked}
          onChange={(e) => onCheck(e.target.checked)}
          style={{ accentColor: colors.root }}
        />
        Don't show this again
      </label>
      <button onClick={onDismiss} style={{ ...pillStyle(true, colors), width: "100%", textAlign: "center" }}>
        Dismiss
      </button>
    </div>
  );
}

function OptionGrid({ options, current, onSelect, colors }) {
  return (
    <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
      {options.map((o) => (
        <button key={o.key} onClick={() => onSelect(o.key)} style={pillStyle(o.key === current, colors)}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

function pillStyle(active, colors) {
  return {
    padding: "8px 14px",
    borderRadius: 20,
    border: `1px solid ${active ? colors.root : colors.panelEdge}`,
    background: active ? "rgba(201,151,59,0.12)" : "transparent",
    color: active ? colors.root : colors.text,
    fontSize: 13,
    fontFamily: "'IBM Plex Sans', sans-serif",
    whiteSpace: "nowrap",
  };
}

function LabelModeButton({ labelMode, active, onClick, colors }) {
  const current = LABEL_MODES.find((m) => m.key === labelMode);
  const Icon = current.icon;
  return (
    <button
      onClick={onClick}
      aria-label="Label mode"
      style={{
        flexShrink: 0,
        display: "flex",
        alignItems: "center",
        gap: 6,
        padding: "8px 12px",
        borderRadius: 20,
        border: `1px solid ${active ? colors.root : colors.panelEdge}`,
        background: active ? "rgba(201,151,59,0.12)" : "transparent",
        color: active ? colors.root : colors.text,
        fontFamily: "'IBM Plex Sans', sans-serif",
        fontSize: 12,
        whiteSpace: "nowrap",
      }}
    >
      Labels
      <Icon size={14} />
    </button>
  );
}

function Chip({ label, onClick, active, accent, mono, colors }) {
  return (
    <button
      onClick={onClick}
      style={{
        flexShrink: 0,
        padding: "8px 12px",
        borderRadius: 20,
        border: `1px solid ${active ? colors.root : colors.panelEdge}`,
        background: active ? "rgba(201,151,59,0.12)" : "transparent",
        color: accent ? colors.root : colors.text,
        fontFamily: mono ? "'IBM Plex Mono', monospace" : "'IBM Plex Sans', sans-serif",
        fontSize: 12,
        letterSpacing: mono ? "0.04em" : 0,
        whiteSpace: "nowrap",
      }}
    >
      {label}
    </button>
  );
}

// Mount to the DOM
import { createRoot } from 'react-dom/client';

const container = document.getElementById('root');
const root = createRoot(container);
root.render(<Fretwork />);

// Service worker: with registerType 'autoUpdate', the page reloads once a new
// version takes control. Installed apps resumed from the background don't
// navigate, so also check for updates on return to view and hourly.
import { registerSW } from 'virtual:pwa-register';

registerSW({
  immediate: true,
  onRegisteredSW(swUrl, registration) {
    if (!registration) return;
    const check = () => navigator.onLine && registration.update();
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') check();
    });
    setInterval(check, 60 * 60 * 1000);
  },
});

// Equal-width button in the ••• sheet's Share & Support row.
const rowBtn = { flex: "1 1 0", minWidth: 0, display: "flex", alignItems: "center", justifyContent: "center", gap: 6, padding: "8px 8px" };

// Section heading inside an option panel.
function SectionLabel({ children, colors, top }) {
  return (
    <div style={{ fontFamily: "'IBM Plex Mono', monospace", fontSize: 11, letterSpacing: "0.08em", color: colors.muted, margin: top ? "14px 0 8px" : "0 0 8px" }}>
      {children}
    </div>
  );
}

// Small round icon button (scale loop transport).
function roundBtn(colors, accent) {
  return {
    flexShrink: 0,
    width: 32,
    height: 32,
    borderRadius: "50%",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    border: `1px solid ${accent ? colors.root : colors.panelEdge}`,
    background: accent ? colors.root : "transparent",
    color: accent ? colors.rootText : colors.text,
  };
}
