import React, { useState, useMemo, useEffect, useRef, useCallback } from "react";
import { Pencil, Check, Minus, Plus, Fingerprint, MoreHorizontal, Music2, Ruler, Play, Square, SlidersHorizontal, QrCode, Heart, Compass, ListMusic, ChevronDown, ChevronRight } from "lucide-react";
import { ShareSheet, InstallHint, arrivedFromQr, isStandalone } from "./share";
import { FirstRun } from "./welcome";
import { SupportModal, SUPPORT_LABEL } from "./support";
import { overlayColors, TYPE, RADIUS, SPACE, coachCard, textButton, sectionLabel, choiceChip } from "./design";
import { useScaleLoop, buildLoopSequence, midiAt, midiName, TIME_SIGS, SUBDIVS, DIRECTIONS, BPM_MIN, BPM_MAX } from "./scaleLoop";
import { computeDoubleStops, buildChords, chordFills, CHORD_PRESET } from "./doubleStops";
import { NOTES, SCALES, INSTRUMENTS } from "./music";
import { allTunings, resolveTuning, sanitizeCustoms, newId, MAX_CUSTOM } from "./customTunings";
import { TuningForm } from "./tuningForm";
import { parseTune, fitToNeck, fingerTune, allPairs, doubleStopFor, transposeBy, transposeChord, positionLabel } from "./tunes";
import { TUNES, tuneById } from "./tunes/index";
import logoMarkUrl from "./assets/icons/fretwork-icon/fretwork-mark.svg";

// ---------- Music data (notes, scales, instruments: see music.js) ----------
const LABEL_MODES = [
  { key: "note", label: "Notes", icon: Music2 },
  { key: "degree", label: "Interval", icon: Ruler },
  { key: "finger", label: "Finger position", icon: Fingerprint },
];
// Finger position is experimental (see EXPERIMENTAL section in the ellipsis
// menu) and deliberately left out of the primary Labels menu until its
// per-instrument fingering logic is correct.
const PRIMARY_LABEL_MODES = LABEL_MODES.filter((m) => m.key !== "finger");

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
  // Custom tunings, per instrument (docs/specs/custom-tunings/). The form
  // replaces the ••• sheet's content while open: null | { editingId? }.
  const [customTunings, setCustomTunings] = useState(() => sanitizeCustoms(INSTRUMENTS, savedPrefs.customTunings));
  const [tuningForm, setTuningForm] = useState(null);
  const [tuningEditTipSeen, setTuningEditTipSeen] = useState(savedPrefs.tuningEditTipSeen ?? false);
  const [deletedTuning, setDeletedTuning] = useState(null); // { instrumentKey, tuning, index, wasActive } while Undo is offered
  const [root, setRoot] = useState(savedPrefs.root ?? "C");
  const [scaleName, setScaleName] = useState(savedPrefs.scaleName ?? "Major");
  const [labelMode, setLabelMode] = useState(savedPrefs.labelMode ?? "note"); // note | degree | finger
  const [panel, setPanel] = useState(null); // null | "key" | "more" | "labels" | "loop" | "mode"
  const [theme, setTheme] = useState(savedPrefs.theme ?? "dark");
  const [selectionStart, setSelectionStart] = useState(null); // anchor fret while sizing
  const [activeBox, setActiveBox] = useState(null); // { start, end } or null
  const [hasUsedBox, setHasUsedBox] = useState(false);
  const [hasSetBoxWidth, setHasSetBoxWidth] = useState(false);
  const [selectedStrings, setSelectedStrings] = useState([]); // string indices highlighted via the open-string row
  // Double stops is a mode, picked from the mode dropdown in the bottom bar like
  // the scale loop (both can be on together). The
  // interval choice survives turning it off. Older saves kept one dsMode value
  // (off | third | sixth | both); it seeds both fields.
  const legacyDsMode = savedPrefs.dsMode ?? "off";
  const [dsOn, setDsOn] = useState(savedPrefs.dsOn ?? legacyDsMode !== "off");
  // First time on: 3rds with I, IV and V selected (iván, Dec 2026). After that
  // the mode remembers the last interval and chips.
  const [dsInterval, setDsInterval] = useState(savedPrefs.dsInterval ?? (legacyDsMode !== "off" ? legacyDsMode : "third")); // third | sixth | both
  const dsMode = dsOn ? dsInterval : "off";
  const [dsChords, setDsChords] = useState(savedPrefs.dsChords ?? ["I", "IV", "V"]); // selected chord chips, e.g. ["I", "IV", "V"]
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
  // DESIGN.md layering: a dialog is always topmost and the only overlay. While
  // one is open, coach marks and the install hint stay hidden.
  const dialogOpen = supportOpen || shareOpen;
  const installHintVisible = onboarded && showInstallHint && !installHintSeen && !dialogOpen;
  const scrollRef = useRef(null);

  const c = THEMES[theme];
  const oc = overlayColors(theme); // DESIGN.md tokens, for surfaces rebuilt to it
  const instrument = INSTRUMENTS[instrumentKey];
  const customs = customTunings[instrumentKey] ?? [];
  const tunings = useMemo(() => allTunings(instrument, customs), [instrument, customs]);
  const strings = useMemo(() => resolveTuning(instrument, customs, tuningName), [instrument, customs, tuningName]);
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
  // Playback can also play a tune (see src/tunes.js). abcjs is loaded only
  // once a tune is picked, so the app stays light for everyone else.
  const [loopSource, setLoopSource] = useState(savedPrefs.loop?.settings?.source ?? "scale");
  const [parsedTune, setParsedTune] = useState(null); // { id, tune } once read
  const loopOnSaved = savedPrefs.loop?.on ?? false;
  const [loopOnFlag, setLoopOnFlag] = useState(loopOnSaved);
  useEffect(() => {
    const entry = tuneById(loopSource);
    if (!loopOnFlag || !entry || parsedTune?.id === entry.id) return;
    let alive = true;
    import("abcjs").then((m) => {
      if (alive) setParsedTune({ id: entry.id, tune: parseTune(m.default ?? m, entry.abc) });
    });
    return () => {
      alive = false;
    };
  }, [loopSource, loopOnFlag, parsedTune]);
  // The tune as played here: moved to the current key, fitted to this neck,
  // and fingered (positions follow the fret box and selected strings).
  const tuneData = useMemo(() => {
    if (!parsedTune || parsedTune.id !== loopSource) return null;
    const t = parsedTune.tune;
    const shift = transposeBy(t.key.rootIdx, rootIdx);
    const events = fitToNeck(t.events, strings, instrument.frets, shift).map((e) => ({ ...e, chord: transposeChord(e.chord, shift) }));
    const pairs = allPairs({ strings, frets: instrument.frets, rootIdx, intervals: scale.intervals, instrumentKey });
    const positions = fingerTune({ events, strings, frets: instrument.frets, activeBox, selectedStrings, pairs });
    const lit = events.map((ev, i) => ({
      keys: positions[i].map((p) => `${p.sIdx}:${p.fret}`),
      ds: doubleStopFor(positions[i], ev.chord, { pairs, rootIdx, intervals: scale.intervals }),
    }));
    return { ...t, events, positions, lit };
  }, [parsedTune, loopSource, rootIdx, strings, instrument.frets, scale, instrumentKey, activeBox, selectedStrings]);
  const loop = useScaleLoop({ seq: loopSequence, tune: tuneData, saved: savedPrefs.loop ?? {} });
  useEffect(() => setLoopOnFlag(loop.on), [loop.on]);
  useEffect(() => setLoopSource(loop.settings.source), [loop.settings.source]);
  // Picking a tune sets the key and scale to the tune's, and a tune heard for
  // the first time starts at its written tempo.
  const pendingTune = useRef(null);
  const applyTune = (id, t) => {
    setRoot(t.key.root);
    setScaleName(t.key.scaleName);
    if (loop.settings.tuneBpm[id] === undefined) loop.setBpm(t.bpm);
  };
  const pickSource = (id) => {
    loop.setSource(id);
    if (id === "scale") pendingTune.current = null;
    else if (parsedTune?.id === id) applyTune(id, parsedTune.tune);
    else pendingTune.current = id;
  };
  useEffect(() => {
    if (!parsedTune || pendingTune.current !== parsedTune.id) return;
    pendingTune.current = null;
    applyTune(parsedTune.id, parsedTune.tune);
  }, [parsedTune]);
  const isTuneSource = loop.settings.source !== "scale";
  const tuneEntry = tuneById(loop.settings.source);
  // What lights up: the event sounding now, the next one, and a double stop.
  const nowLit = loop.playing && tuneData && loop.tuneEvent >= 0 ? tuneData.lit[loop.tuneEvent] : null;
  const nextLit = nowLit ? tuneData.lit[(loop.tuneEvent + 1) % tuneData.lit.length] : null;
  const nowKeys = new Set(nowLit?.keys ?? []);
  const nextKeys = new Set((nextLit?.keys ?? []).filter((k) => !nowKeys.has(k)));
  const nowPairColor = nowLit?.ds ? (nowLit.ds.chordId ? c.chord[nowLit.ds.chordId] : c.dsLine) : null;
  const isPlayingAt = (sIdx, fret) => (isTuneSource ? nowKeys.has(`${sIdx}:${fret}`) : loop.playingKey === `${sIdx}:${fret}`);
  // Tap a note on the neck to hear it, while the scale loop is on.
  const tapNote = (sIdx, fret) => loop.playNote(midiAt(strings[sIdx], fret), `${sIdx}:${fret}`);

  // Only reset tuning if the current value isn't valid for this instrument —
  // preserves a restored saved tuning instead of overwriting it on every mount.
  useEffect(() => {
    const validTunings = allTunings(INSTRUMENTS[instrumentKey], customTunings[instrumentKey] ?? []).map((t) => t.name);
    setTuningName((prev) => (validTunings.includes(prev) ? prev : validTunings[0]));
  }, [instrumentKey]); // eslint-disable-line react-hooks/exhaustive-deps

  // The tuning form only lives inside the ••• sheet.
  useEffect(() => {
    if (panel !== "more") setTuningForm(null);
  }, [panel, instrumentKey]);

  // Undo after deleting a custom tuning is offered for 6 seconds.
  useEffect(() => {
    if (!deletedTuning) return;
    const t = setTimeout(() => setDeletedTuning(null), 6000);
    return () => clearTimeout(t);
  }, [deletedTuning]);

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
          customTunings,
          tuningEditTipSeen,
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
  }, [instrumentKey, tuningName, customTunings, tuningEditTipSeen, root, scaleName, labelMode, theme, hiddenScales, dsOn, dsInterval, dsChords, dsMarking, dontShowFretTip, installHintSeen, onboarded, loop.on, loop.settings]);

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
  // Chord chips come from the scale's own notes, or for pentatonic and blues
  // from their parent major/minor scale (see chordScale in doubleStops.js).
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

  // Chord-color fills (DECISIONS.md, "Chord-color fills"): both ends of a drawn
  // chord pair take its chord color; a note on two chords' pairs is split. The
  // key root keeps an outer ring so it still reads as the root.
  const noteFills = useMemo(() => chordFills(doubleStopPairs), [doubleStopPairs]);
  const chordRole = (sIdx, fret) => {
    const ids = noteFills.get(`${sIdx}:${fret}`);
    return ids ? { colors: ids.map((id) => c.chord[id]) } : null;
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

  const closeSupport = useCallback(() => setSupportOpen(false), []);
  const dismissFretTip = () => {
    setFretTipDismissed(true);
    if (fretTipCheckbox) setDontShowFretTip(true);
  };

  const togglePanel = (name) => setPanel((p) => (p === name ? null : name));

  // ---- Custom tunings (docs/specs/custom-tunings/) ----
  const setCustoms = (fn) => setCustomTunings((all) => ({ ...all, [instrumentKey]: fn(all[instrumentKey] ?? []) }));
  const editingTuning = tuningForm?.editingId ? customs.find((t) => t.id === tuningForm.editingId) : null;
  const saveTuning = ({ name, strings: st }) => {
    if (editingTuning) {
      setCustoms((list) => list.map((t) => (t.id === editingTuning.id ? { ...t, name, strings: st } : t)));
      if (tuningName === editingTuning.name) setTuningName(name);
    } else {
      setCustoms((list) => [...list, { id: newId(), name, strings: st }]);
      setTuningName(name);
    }
    setDeletedTuning(null);
    setTuningForm(null);
  };
  const deleteTuning = () => {
    const index = customs.findIndex((t) => t.id === editingTuning.id);
    const wasActive = tuningName === editingTuning.name;
    setCustoms((list) => list.filter((t) => t.id !== editingTuning.id));
    if (wasActive) setTuningName(Object.keys(instrument.tunings)[0]);
    setDeletedTuning({ instrumentKey, tuning: editingTuning, index, wasActive });
    setTuningForm(null);
  };
  const undoDelete = () => {
    const d = deletedTuning;
    setCustomTunings((all) => {
      const list = [...(all[d.instrumentKey] ?? [])];
      list.splice(d.index, 0, d.tuning);
      return { ...all, [d.instrumentKey]: list };
    });
    if (d.wasActive && d.instrumentKey === instrumentKey) setTuningName(d.tuning.name);
    setDeletedTuning(null);
  };
  const tapTuning = (t) => {
    // A custom tuning that's already selected opens for editing.
    if (t.custom && t.name === tuningName) {
      setTuningForm({ editingId: t.id });
      setTuningEditTipSeen(true);
    } else setTuningName(t.name);
  };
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
  const DS_CYCLE = ["third", "sixth", "both"];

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
        @import url('https://fonts.googleapis.com/css2?family=Newsreader:opsz,wght@6..72,500&family=IBM+Plex+Sans:wght@400;500;600&family=IBM+Plex+Mono:wght@400;500;700&display=swap');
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
            {!fretTipDismissed && !dontShowFretTip && onboarded && !installHintVisible && !dialogOpen && !panel && !hasUsedBox && (
              <OnboardingTip
                fret={FRET_TIP_TARGET}
                title="Make a box"
                text="Tap a fret to start a box, then another to set its width."
                colors={oc}
                checked={fretTipCheckbox}
                onCheck={setFretTipCheckbox}
                onDismiss={dismissFretTip}
              />
            )}
            {!fretTipDismissed && !dontShowFretTip && onboarded && !installHintVisible && !dialogOpen && !panel && selectionStart !== null && !hasSetBoxWidth && (
              <OnboardingTip
                fret={widthTipFret(selectionStart, instrument.frets)}
                title="Set the width"
                text="Now tap another fret to set the box's width."
                colors={oc}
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

            {/* Playback: the double stop sounding now, in its chord color */}
            {nowLit?.ds && (
              <svg width={gridW} height={totalH} style={{ position: "absolute", top: 0, left: 0, pointerEvents: "none" }}>
                <line
                  x1={nowLit.ds.pair.a.s * COL_W + COL_W / 2}
                  y1={rowCenter(nowLit.ds.pair.a.f)}
                  x2={nowLit.ds.pair.b.s * COL_W + COL_W / 2}
                  y2={rowCenter(nowLit.ds.pair.b.f)}
                  stroke={nowPairColor}
                  strokeWidth={7}
                  strokeLinecap="round"
                />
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
                        playing={isPlayingAt(sIdx, 0)}
                        next={nextKeys.has(`${sIdx}:0`)}
                        playColor={nowPairColor}
                        inScaleMap={inScaleMap}
                        labelMode={labelMode}
                        scale={scale}
                        isRoot={NOTES.indexOf(note) === rootIdx}
                        chordRole={chordRole(sIdx, 0)}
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
                            playing={isPlayingAt(sIdx, fret)}
                            next={nextKeys.has(`${sIdx}:${fret}`)}
                            playColor={nowPairColor}
                            inScaleMap={inScaleMap}
                            labelMode={labelMode}
                            scale={scale}
                            isRoot={NOTES.indexOf(note) === rootIdx}
                            chordRole={chordRole(sIdx, fret)}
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
            background: panel && panel !== "loop" ? oc.surface : c.panel,
            borderTop: `1px solid ${panel && panel !== "loop" ? oc.rule : c.panelEdge}`,
            // Grow to fit the content; scroll only if it can't fit above the bar.
            maxHeight: "calc(100dvh - 72px - env(safe-area-inset-top))",
            overflowY: "auto",
            display: "flex",
            justifyContent: "center",
          }}
        >
        <div style={{ width: "100%", maxWidth: 480, padding: "16px 16px 20px" }}>
          {panel === "mode" && (
            <ModeSheet
              colors={oc}
              dsOn={dsOn}
              loopOn={loop.on}
              onPick={(m) => {
                if (m === "explore") {
                  setDsOn(false);
                  loop.setOn(false);
                } else if (m === "ds") setDsOn((v) => !v);
                else loop.setOn((v) => !v);
                setPanel(null);
              }}
            />
          )}
          {panel === "tune" && (
            <PlaySheet
              colors={oc}
              source={loop.settings.source}
              status={loop.playing && nowLit ? positionLabel(tuneData.events[loop.tuneEvent]) : null}
              onPick={(id) => {
                pickSource(id);
                setPanel(null);
              }}
            />
          )}
          {panel === "key" && (
            <div style={{ color: oc.ink }}>
              {/* Key and scale sheet (DESIGN.md tier 3). The title previews the pick. */}
              <h2 style={{ ...TYPE.title, margin: `0 0 ${SPACE.lg}px` }}>
                {root} {scaleName}
              </h2>
              <div style={sectionLabel(oc)}>Root</div>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(6, 1fr)", gap: SPACE.sm, marginBottom: SPACE.xl }}>
                {NOTES.map((n) => (
                  <button
                    key={n}
                    onClick={() => setRoot(n)}
                    aria-pressed={n === root}
                    style={{ ...choiceChip(oc, n === root), padding: 0, fontVariantNumeric: "tabular-nums" }}
                  >
                    {n}
                  </button>
                ))}
              </div>

              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: SPACE.xs }}>
                <span style={{ ...sectionLabel(oc), margin: 0 }}>{scaleEditMode ? "Scales: tap to hide" : "Scales"}</span>
                <button
                  onClick={() => setScaleEditMode((e) => !e)}
                  aria-label={scaleEditMode ? "Done editing" : "Edit scale list"}
                  aria-pressed={scaleEditMode}
                  style={{ ...choiceChip(oc, scaleEditMode), width: SPACE.tap, padding: 0, marginRight: -SPACE.xs }}
                >
                  {scaleEditMode ? <Check size={18} /> : <Pencil size={16} />}
                </button>
              </div>

              <div style={{ display: "flex", flexWrap: "wrap", gap: SPACE.sm }}>
                {visibleScaleNames.map((s) => (
                  <button
                    key={s}
                    onClick={() => {
                      if (scaleEditMode) {
                        hideScale(s);
                      } else {
                        setScaleName(s);
                        setPanel(null);
                      }
                    }}
                    aria-pressed={!scaleEditMode && s === scaleName}
                    aria-label={scaleEditMode ? `Hide ${s}` : s}
                    style={choiceChip(oc, !scaleEditMode && s === scaleName)}
                  >
                    {s}
                    {scaleEditMode && <Minus size={14} aria-hidden="true" />}
                  </button>
                ))}
                {!scaleEditMode &&
                  hiddenScales.slice(0, 2).map((s) => (
                    <button
                      key={s}
                      onClick={() => previewTap(s)}
                      aria-label={`Add ${s}`}
                      style={{ ...choiceChip(oc, false), borderStyle: "dashed", color: oc.secondary }}
                    >
                      <Plus size={14} aria-hidden="true" />
                      {s}
                    </button>
                  ))}
              </div>

              {/* Hidden scales: only in edit mode */}
              {scaleEditMode && hiddenScales.length > 0 && (
                <div style={{ marginTop: SPACE.xl }}>
                  <div style={sectionLabel(oc)}>Hidden: tap to add</div>
                  <div style={{ display: "flex", flexWrap: "wrap", gap: SPACE.sm }}>
                    {hiddenScales.map((s) => (
                      <button
                        key={s}
                        onClick={() => restoreScale(s)}
                        aria-label={`Add ${s}`}
                        style={{ ...choiceChip(oc, false), borderStyle: "dashed", color: oc.secondary }}
                      >
                        <Plus size={14} aria-hidden="true" />
                        {s}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
          {panel === "loop" && isTuneSource && (
            <div>
              <SectionLabel colors={c}>TEMPO</SectionLabel>
              <button onClick={loop.tapTempo} style={pillStyle(false, c)}>Tap tempo</button>
              <SectionLabel colors={c} top>OPTIONS</SectionLabel>
              <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
                <button onClick={() => loop.set({ click: !loop.settings.click })} style={pillStyle(loop.settings.click, c)}>Click</button>
                <button onClick={() => loop.set({ countIn: !loop.settings.countIn })} style={pillStyle(loop.settings.countIn, c)}>1-bar count-in</button>
                <button onClick={() => loop.set({ trainer: !loop.settings.trainer })} style={pillStyle(loop.settings.trainer, c)}>
                  Speed trainer: +5 BPM every 2 times through
                </button>
              </div>
              <div style={{ marginTop: 14, fontSize: 11, color: c.muted, fontFamily: "'IBM Plex Mono', monospace", lineHeight: 1.6 }}>
                {tuneData
                  ? `${tuneData.title}, in ${root} ${scaleName}. ${tuneData.totalBeats / tuneData.beatsPerBar} bars with repeats.` +
                    (activeBox !== null || selectedStrings.length > 0 ? " Fingered inside your box where it fits." : " Make a fret box to play it up the neck.")
                  : "Loading the tune…"}
              </div>
            </div>
          )}
          {panel === "loop" && !isTuneSource && (
            <div>
              <SectionLabel colors={c}>TEMPO</SectionLabel>
              <button onClick={loop.tapTempo} style={pillStyle(false, c)}>Tap tempo</button>
              <SectionLabel colors={c} top>TIME SIGNATURE</SectionLabel>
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
            <LabelsSheet
              colors={oc}
              current={labelMode}
              onPick={(k) => {
                setLabelMode(k);
                setPanel(null);
              }}
            />
          )}

          {panel === "more" && tuningForm && (
            <TuningForm
              key={tuningForm.editingId ?? "new"}
              colors={oc}
              instrument={instrument}
              customs={customs}
              start={editingTuning ?? { name: tunings.find((t) => t.name === tuningName)?.name ?? tunings[0].name, strings }}
              editing={editingTuning}
              onBack={() => setTuningForm(null)}
              onSave={saveTuning}
              onUse={(name) => {
                setTuningName(name);
                setTuningForm(null);
              }}
              onDelete={deleteTuning}
            />
          )}

          {panel === "more" && !tuningForm && (
            <div style={{ color: oc.ink }}>
              {/* ••• sheet (DESIGN.md tier 3): session settings, then two quiet
                  rows for Share and support. No primary button: nothing here is
                  the one thing to do. */}
              <h2 style={{ ...TYPE.title, margin: `0 0 ${SPACE.lg}px` }}>Settings</h2>
              <div style={sectionLabel(oc)}>Instrument</div>
              <ChipRow
                colors={oc}
                options={Object.keys(INSTRUMENTS).map((k) => ({ key: k, label: INSTRUMENTS[k].label }))}
                current={instrumentKey}
                onSelect={(k) => setInstrumentKey(k)}
              />
              <div style={sectionLabel(oc)}>Tuning</div>
              <div style={{ display: "flex", flexWrap: "wrap", gap: SPACE.sm }}>
                {tunings.map((t) => (
                  <button
                    key={t.id ?? t.name}
                    onClick={() => tapTuning(t)}
                    aria-pressed={t.name === tuningName}
                    aria-label={t.custom && t.name === tuningName ? `${t.name}, selected. Tap to edit` : undefined}
                    style={choiceChip(oc, t.name === tuningName)}
                  >
                    {t.name}
                  </button>
                ))}
                {customs.length < MAX_CUSTOM && (
                  <button
                    onClick={() => setTuningForm({})}
                    aria-label="Add a tuning"
                    style={{ ...choiceChip(oc, false), width: SPACE.tap, padding: 0 }}
                  >
                    <Plus size={18} aria-hidden="true" />
                  </button>
                )}
              </div>
              {deletedTuning && deletedTuning.instrumentKey === instrumentKey ? (
                <div role="status" style={{ ...TYPE.label, fontWeight: 400, display: "flex", alignItems: "center", marginTop: SPACE.xs, color: oc.secondary }}>
                  <span style={{ flex: 1 }}>Deleted {deletedTuning.tuning.name}</span>
                  <button onClick={undoDelete} style={{ ...textButton(oc), marginRight: -SPACE.md }}>
                    Undo
                  </button>
                </div>
              ) : customs.length >= MAX_CUSTOM ? (
                <div style={{ ...TYPE.caption, color: oc.secondary, marginTop: SPACE.sm }}>
                  You have {MAX_CUSTOM} tunings of your own. Delete one to add another.
                </div>
              ) : customs.length > 0 && !tuningEditTipSeen ? (
                <div style={{ ...TYPE.caption, color: oc.secondary, marginTop: SPACE.sm }}>
                  Tap your tuning again to edit or delete it.
                </div>
              ) : null}
              <div style={{ height: SPACE.lg }} />
              <div style={sectionLabel(oc)}>Theme</div>
              <ChipRow
                colors={oc}
                options={[{ key: "dark", label: "Dark" }, { key: "light", label: "Light" }]}
                current={theme}
                onSelect={(t) => setTheme(t)}
              />
              <div style={sectionLabel(oc)}>Experimental</div>
              <div style={{ display: "flex", flexWrap: "wrap", gap: SPACE.sm, marginBottom: SPACE.sm }}>
                <button
                  onClick={() => setLabelMode((m) => (m === "finger" ? "note" : "finger"))}
                  aria-pressed={labelMode === "finger"}
                  style={choiceChip(oc, labelMode === "finger")}
                >
                  <Fingerprint size={16} aria-hidden="true" />
                  Finger position labels (beta)
                </button>
              </div>
              <div style={{ display: "flex", alignItems: "center", gap: SPACE.sm, flexWrap: "wrap", marginBottom: SPACE.lg }}>
                <span style={{ ...TYPE.label, fontWeight: 400, color: oc.secondary, marginRight: SPACE.xs }}>Double-stop mark</span>
                {["bar", "capsule"].map((m) => (
                  <button key={m} onClick={() => setDsMarking(m)} aria-pressed={m === dsMarking} style={choiceChip(oc, m === dsMarking)}>
                    {m === "bar" ? "Bar" : "Capsule"}
                  </button>
                ))}
              </div>
              <div style={{ borderTop: `1px solid ${oc.rule}` }}>
                {[
                  { key: "share", Icon: QrCode, label: "Share Fretwork", onClick: () => setShareOpen(true) },
                  { key: "support", Icon: Heart, label: SUPPORT_LABEL, onClick: () => setSupportOpen(true) },
                ].map(({ key, Icon, label, onClick }) => (
                  <button
                    key={key}
                    onClick={() => {
                      setPanel(null);
                      onClick();
                    }}
                    style={{
                      ...TYPE.label,
                      fontSize: 16,
                      width: "100%",
                      minHeight: 52,
                      display: "flex",
                      alignItems: "center",
                      gap: SPACE.md,
                      padding: 0,
                      border: "none",
                      borderBottom: `1px solid ${oc.rule}`,
                      background: "transparent",
                      color: oc.ink,
                      textAlign: "left",
                      cursor: "pointer",
                    }}
                  >
                    <Icon size={18} aria-hidden="true" />
                    <span style={{ flex: 1 }}>{label}</span>
                    <ChevronRight size={18} aria-hidden="true" color={oc.secondary} />
                  </button>
                ))}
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

      {!panel && installHintVisible && <InstallHint theme={theme} onDone={() => setInstallHintSeen(true)} />}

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
            {/* One button cycles 3rds → 6ths → Both */}
            <button
              onClick={() => setDsInterval((m) => DS_CYCLE[(DS_CYCLE.indexOf(m) + 1) % DS_CYCLE.length])}
              aria-label={`Double stop interval: ${dsDisplay[dsInterval]}. Tap to change.`}
              style={{
                ...pillStyle(true, c),
                display: "flex",
                alignItems: "center",
                gap: 6,
                padding: "8px 12px",
                minWidth: 82,
                justifyContent: "center",
                fontWeight: 700,
                flexShrink: 0,
              }}
            >
              <DoubleStopIcon size={14} />
              {dsDisplay[dsInterval]}
            </button>
            {/* Chord chips (the same filter that used to sit in the ••• sheet) */}
            <div style={{ flex: 1, minWidth: 0, display: "flex", gap: 6, overflowX: "auto", scrollbarWidth: "none" }}>
              {dsChordList.length > 0 && (
                <button
                  onClick={() => setDsChords(isPreset ? [] : CHORD_PRESET)}
                  aria-pressed={isPreset}
                  style={{ ...pillStyle(isPreset, c), padding: "8px 10px", flexShrink: 0 }}
                >
                  {CHORD_PRESET.map((id) => dsChordList.find((ch) => ch.id === id).label).join(" ")}
                </button>
              )}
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
                      padding: "8px 8px",
                      minWidth: 40,
                      flexShrink: 0,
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
          </div>
        </div>
      )}

      {/* Playback toolbar (DESIGN.md tier 2), only while the mode is on.
          Left to right (iván, Dec 2026): what plays (tune chip), Play, tempo,
          settings. The Play button's ring steps on each beat. */}
      {loop.on && (
        <div
          style={{
            display: "flex",
            justifyContent: "center",
            padding: `${SPACE.sm}px ${SPACE.md}px`,
            borderTop: `1px solid ${oc.rule}`,
            background: oc.page,
            position: "relative",
            zIndex: 6,
          }}
        >
          {/* Below 360px the tune chip shows an icon only; the Play sheet names the tune. */}
          <style>{`
            .fw-tune-icon { display: none; }
            @media (max-width: 359px) { .fw-tune-icon { display: block; } .fw-tune-label { display: none; } }
          `}</style>
          <div style={{ display: "flex", alignItems: "center", gap: 6, width: "100%", maxWidth: 480 }}>
            <BarChip colors={oc} active={panel === "tune"} onClick={() => togglePanel("tune")} shrink ariaLabel={`Play: ${tuneEntry?.title ?? "Scale loop"}. Change what plays`}>
              <ListMusic size={16} className="fw-tune-icon" aria-hidden="true" />
              <span className="fw-tune-label" style={{ overflow: "hidden", textOverflow: "ellipsis" }}>{tuneEntry?.title ?? "Scale"}</span>
            </BarChip>
            {(() => {
              const ready = isTuneSource ? !!tuneData : loopSequence.length > 0;
              const beat = loop.playing ? loop.beatNow : -1;
              const counting = beat <= -2;
              const b = counting ? -2 - beat : beat;
              const ring = beat === -1 ? "none" : `0 0 0 ${b === 0 ? 3 : 2}px ${oc.page}, 0 0 0 ${b === 0 ? 6 : 4}px ${counting ? oc.teal : oc.brass}`;
              return (
                <button
                  onClick={() => (loop.playing ? loop.stop() : loop.start())}
                  disabled={!loop.playing && !ready}
                  aria-label={loop.playing ? "Stop" : "Play"}
                  style={{
                    flexShrink: 0,
                    width: 48,
                    height: SPACE.tap,
                    borderRadius: RADIUS.md,
                    border: "none",
                    background: oc.accent,
                    color: oc["on-accent"],
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    opacity: !loop.playing && !ready ? 0.4 : 1,
                    boxShadow: ring,
                    cursor: "pointer",
                  }}
                >
                  {loop.playing ? <Square size={16} fill="currentColor" /> : <Play size={18} fill="currentColor" />}
                </button>
              );
            })()}
            <BarChip colors={oc} icon onClick={() => loop.setBpm((b) => b - 5)} ariaLabel="Slower">
              <Minus size={16} />
            </BarChip>
            <div style={{ textAlign: "center", minWidth: 36, flexShrink: 0 }}>
              <div style={{ ...TYPE.label, fontSize: 18, fontWeight: 600, lineHeight: 1, color: oc.ink, fontFeatureSettings: '"tnum" 1' }}>{loop.settings.bpm}</div>
              <div style={{ ...TYPE.caption, color: oc["ink-muted"], lineHeight: 1.2 }}>BPM</div>
            </div>
            <BarChip colors={oc} icon onClick={() => loop.setBpm((b) => b + 5)} ariaLabel="Faster">
              <Plus size={16} />
            </BarChip>
            <div style={{ flex: "1 0 0" }} />
            <BarChip colors={oc} icon active={panel === "loop"} onClick={() => togglePanel("loop")} ariaLabel="Playback settings">
              <SlidersHorizontal size={16} />
            </BarChip>
          </div>
        </div>
      )}

      {/* Bottom bar (DESIGN.md tier 2): key, mode dropdown, labels, •••. */}
      <div
        className="fw-bar"
        style={{
          display: "flex",
          justifyContent: "center",
          padding: `${SPACE.sm}px ${SPACE.md}px`,
          paddingBottom: `calc(${SPACE.sm}px + env(safe-area-inset-bottom))`,
          borderTop: `1px solid ${oc.rule}`,
          background: oc.page,
          position: "relative",
          zIndex: 6,
        }}
      >
        <style>{`
          @media (max-width: 359px) { .fw-bar .fw-mode-label { display: none; } }
          @media (max-width: 399px) { .fw-bar .fw-mode-label-long { display: none; } }
        `}</style>
        <div style={{ display: "flex", alignItems: "center", gap: 6, width: "100%", maxWidth: 480 }}>
          <div
            aria-hidden="true"
            title="Fretwork"
            style={{
              width: 22,
              height: 22,
              flexShrink: 0,
              marginRight: 2,
              backgroundColor: oc.ink,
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
          <BarChip colors={oc} active={panel === "key"} onClick={() => togglePanel("key")} shrink>
            <span style={{ overflow: "hidden", textOverflow: "ellipsis" }}>{`${root} · ${scaleName}`}</span>
          </BarChip>
          <ModeChip colors={oc} dsOn={dsOn} loopOn={loop.on} active={panel === "mode"} onClick={() => togglePanel("mode")} />
          <div style={{ flex: 1 }} />
          <BarChip
            colors={oc}
            active={panel === "labels"}
            onClick={() => togglePanel("labels")}
            icon
            ariaLabel={`Labels: ${LABEL_MODES.find((m) => m.key === labelMode).label}`}
          >
            {React.createElement(LABEL_MODES.find((m) => m.key === labelMode).icon, { size: 18 })}
          </BarChip>
          <BarChip colors={oc} active={panel === "more"} onClick={() => togglePanel("more")} icon ariaLabel="More settings">
            <MoreHorizontal size={18} />
          </BarChip>
        </div>
      </div>
      </div>
      {shareOpen && <ShareSheet colors={c} onClose={() => setShareOpen(false)} />}
      {supportOpen && <SupportModal theme={theme} onClose={closeSupport} />}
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

function NoteCell({ note, fret, inScaleMap, labelMode, scale, isRoot, isOpen, colors, activeBox, instrumentKey, chordRole = null, opacity = 1, playing = false, next = false, playColor = null }) {
  // The note Playback is sounding right now pops and glows, even if faded; in
  // a double stop it fills with the pair's chord color (playColor). The next
  // note of a tune gets a quiet dashed ring (DESIGN.md: the expected next choice).
  const pairFill = playing && playColor;
  const fade = playing
    ? {
        opacity: 1,
        transform: "scale(1.3)",
        boxShadow: pairFill ? `0 0 0 3px ${playColor}, 0 0 16px 4px ${playColor}66` : `0 0 0 3px ${colors.root}, 0 0 16px 4px ${colors.glow}`,
        transition: "transform 0.05s ease",
      }
    : next
      ? { opacity: 1, outline: `2px dashed ${colors.root}`, outlineOffset: 3, transition: "opacity 0.15s ease, transform 0.15s ease" }
      : { opacity, transition: "opacity 0.15s ease, transform 0.15s ease" };
  // A faded token sits on an opaque backing in the page color, so the string
  // line doesn't show through it — only the token itself fades.
  const backed = (token, radius) =>
    opacity < 1 && !playing ? <div style={{ background: colors.bg, borderRadius: radius }}>{token}</div> : token;
  const pitchClass = NOTES.indexOf(note);
  const degreeIdx = inScaleMap.get(pitchClass);
  const inScale = degreeIdx !== undefined;

  if (!inScale) {
    if (!isOpen && !playing && !next) return null;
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

  // Double stops chord fill (see chordRole): one color, or a split for two.
  const chordFill = chordRole?.colors;
  const filled = isRoot || !!chordFill;
  const fillBg = chordFill
    ? chordFill.length === 1
      ? chordFill[0]
      : `conic-gradient(${chordFill.map((col, i) => `${col} ${(i * 100) / chordFill.length}% ${((i + 1) * 100) / chordFill.length}%`).join(", ")})`
    : colors.root;
  // A chord-filled key root keeps an outer ring, so the root still stands out.
  const rootRing = isRoot && chordFill ? { boxShadow: `0 0 0 2px ${colors.bg}, 0 0 0 4px ${colors.toneText}` } : null;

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
        fontWeight: filled || pairFill ? 700 : 500, // bold so the label reads against the fill
        background: pairFill ? playColor : filled ? fillBg : colors.bg,
        color: pairFill || filled ? colors.rootText : colors.toneText,
        border: pairFill || filled ? "none" : `1.5px solid ${colors.toneBorder}`,
        ...rootRing,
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

// "Tap a fret" coach mark (DESIGN.md tier 3): a quiet card pointing at a fret.
// It hides while any sheet or dialog is open (one overlay at a time).
function OnboardingTip({ fret, title, text, colors: oc, checked, onCheck, onDismiss }) {
  return (
    <div
      role="dialog"
      aria-label="Tip"
      style={{
        ...coachCard(oc),
        position: "absolute",
        left: 6,
        top: OPEN_H + NUT_H + (fret - 1) * ROW_H + ROW_H / 2 - 24,
        width: 232,
        zIndex: 4,
        padding: `${SPACE.md}px ${SPACE.lg}px ${SPACE.sm}px`,
      }}
    >
      {/* pointer: a rotated square in the card's colors */}
      <div
        style={{
          position: "absolute",
          left: -6,
          top: 18,
          width: 11,
          height: 11,
          background: oc.surface,
          borderLeft: `1px solid ${oc.rule}`,
          borderBottom: `1px solid ${oc.rule}`,
          transform: "rotate(45deg)",
        }}
      />
      <h2 style={{ ...TYPE.title, fontSize: 18, margin: `0 0 ${SPACE.xs}px` }}>{title}</h2>
      <p style={{ ...TYPE.body, fontSize: 14, lineHeight: 1.45, margin: `0 0 ${SPACE.xs}px`, color: oc.secondary }}>{text}</p>
      <label
        style={{
          ...TYPE.body,
          fontSize: 14,
          minHeight: SPACE.tap,
          display: "flex",
          alignItems: "center",
          gap: SPACE.sm,
          color: oc.secondary,
          cursor: "pointer",
        }}
      >
        <input
          type="checkbox"
          checked={checked}
          onChange={(e) => onCheck(e.target.checked)}
          style={{ width: 18, height: 18, margin: 0, accentColor: oc.ink }}
        />
        Don't show this again
      </label>
      <div style={{ display: "flex", justifyContent: "flex-end", marginRight: -SPACE.md }}>
        <button onClick={onDismiss} style={textButton(oc)}>
          Got it
        </button>
      </div>
    </div>
  );
}

function ChipRow({ options, current, onSelect, colors: oc }) {
  return (
    <div style={{ display: "flex", flexWrap: "wrap", gap: SPACE.sm, marginBottom: SPACE.lg }}>
      {options.map((o) => (
        <button key={o.key} onClick={() => onSelect(o.key)} aria-pressed={o.key === current} style={choiceChip(oc, o.key === current)}>
          {o.label}
        </button>
      ))}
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

// DESIGN.md bar chip: outlined, ink text, 44px tall. `icon` makes it a 44px
// square; `shrink` lets it give up width (its text ellipsizes) on narrow phones.
function BarChip({ colors: oc, active, onClick, icon, shrink, ariaLabel, children }) {
  return (
    <button
      onClick={onClick}
      aria-label={ariaLabel}
      aria-expanded={active}
      style={{
        ...TYPE.label,
        flex: shrink ? "0 1 auto" : "0 0 auto",
        minWidth: shrink ? 0 : undefined,
        height: SPACE.tap,
        width: icon ? SPACE.tap : undefined,
        padding: icon ? 0 : `0 ${SPACE.md}px`,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        gap: SPACE.xs,
        borderRadius: RADIUS.full,
        border: `1px solid ${active ? oc.ink : oc.rule}`,
        background: "transparent",
        color: oc.ink,
        whiteSpace: "nowrap",
        cursor: "pointer",
      }}
    >
      {children}
    </button>
  );
}

const MODES = [
  { key: "explore", label: "Explore", note: "The scale on the neck", Icon: Compass },
  { key: "ds", label: "Double stops", note: "3rds and 6ths over the scale", Icon: DoubleStopIcon },
  { key: "loop", label: "Playback", note: "Plays the scale or a tune, lighting each note", Icon: ListMusic },
];

// Play sheet (DESIGN.md tier 3): what Playback plays. Scale loop first, then
// the bundled tunes. One choice, closes on pick.
function PlaySheet({ colors: oc, source, status, onPick }) {
  const row = (id, label, note) => {
    const sel = source === id;
    return (
      <button
        key={id}
        role="menuitemradio"
        aria-checked={sel}
        onClick={() => onPick(id)}
        style={{
          width: "100%",
          minHeight: 56,
          display: "flex",
          alignItems: "center",
          gap: SPACE.md,
          textAlign: "left",
          padding: `${SPACE.sm}px ${SPACE.md + 2}px`,
          marginBottom: 6,
          borderRadius: RADIUS.md,
          border: `1px solid ${sel ? oc.accent : oc.rule}`,
          background: sel ? oc.accent : "transparent",
          color: sel ? oc["on-accent"] : oc.ink,
          cursor: "pointer",
        }}
      >
        <span style={{ flex: 1, display: "flex", flexDirection: "column" }}>
          <span style={{ ...TYPE.label, fontSize: 16 }}>{label}</span>
          <span style={{ ...TYPE.body, fontSize: 13, lineHeight: 1.4, color: sel ? oc["on-accent"] : oc.secondary }}>{note}</span>
        </span>
        {sel && <Check size={18} aria-hidden="true" />}
      </button>
    );
  };
  return (
    <div role="menu" aria-label="Play" style={{ color: oc.ink }}>
      <h2 style={{ ...TYPE.title, margin: `0 0 ${status ? SPACE.xs : SPACE.md}px` }}>Play</h2>
      {status && <p style={{ ...TYPE.body, fontSize: 14, color: oc.secondary, margin: `0 0 ${SPACE.md}px` }}>{status}</p>}
      {row("scale", "Scale loop", "The highlighted notes, in order")}
      <div style={{ ...TYPE.label, color: oc.secondary, margin: `${SPACE.md}px 0 ${SPACE.sm}px` }}>Tunes</div>
      {TUNES.map((t) => row(t.id, t.title, t.note))}
    </div>
  );
}

// Names the current mode(s). Double stops and Loop can be on together; then the
// chip shows both icons. Below 400px wide a mode's name hides (its toolbar
// already says which mode is on), and below 360px Explore's does too, so the
// key chip keeps room.
function ModeChip({ colors, dsOn, loopOn, active, onClick }) {
  const on = MODES.filter((m) => (m.key === "ds" && dsOn) || (m.key === "loop" && loopOn));
  const shown = on.length ? on : [MODES[0]];
  const label = shown.map((m) => m.short ?? m.label).join(" + ");
  return (
    <BarChip colors={colors} active={active} onClick={onClick} ariaLabel={`Mode: ${label}`}>
      {shown.map(({ key, Icon }) => (
        <Icon key={key} size={16} />
      ))}
      {on.length < 2 && <span className={on.length ? "fw-mode-label fw-mode-label-long" : "fw-mode-label"}>{label}</span>}
      <ChevronDown size={14} aria-hidden="true" />
    </BarChip>
  );
}

// Mode menu (DESIGN.md tier 3): Explore turns both modes off; Double stops and
// Playback each toggle. Closes on any pick.
// Labels sheet (DESIGN.md tier 3): same row pattern as the Mode sheet, so the
// two pickers in the bottom bar read as one family.
const LABEL_NOTES = { note: "Letter names, like C, E, G", degree: "Steps from the root, like 1, 3, 5" };
function LabelsSheet({ colors: oc, current, onPick }) {
  return (
    <div role="menu" aria-label="Labels" style={{ color: oc.ink }}>
      <h2 style={{ ...TYPE.title, margin: `0 0 ${SPACE.md}px` }}>Labels</h2>
      {PRIMARY_LABEL_MODES.map(({ key, label, icon: Icon }) => {
        const sel = key === current;
        return (
          <button
            key={key}
            role="menuitemradio"
            aria-checked={sel}
            onClick={() => onPick(key)}
            style={{
              width: "100%",
              minHeight: 56,
              display: "flex",
              alignItems: "center",
              gap: SPACE.md,
              textAlign: "left",
              padding: `${SPACE.sm}px ${SPACE.md + 2}px`,
              marginBottom: 6,
              borderRadius: RADIUS.md,
              border: `1px solid ${sel ? oc.accent : oc.rule}`,
              background: sel ? oc.accent : "transparent",
              color: sel ? oc["on-accent"] : oc.ink,
              cursor: "pointer",
            }}
          >
            <Icon size={18} aria-hidden="true" />
            <span style={{ flex: 1, display: "flex", flexDirection: "column" }}>
              <span style={{ ...TYPE.label, fontSize: 16 }}>{label}</span>
              <span style={{ ...TYPE.body, fontSize: 13, lineHeight: 1.4, color: sel ? oc["on-accent"] : oc.secondary }}>
                {LABEL_NOTES[key]}
              </span>
            </span>
            {sel && <Check size={18} aria-hidden="true" />}
          </button>
        );
      })}
    </div>
  );
}

function ModeSheet({ colors: oc, dsOn, loopOn, onPick }) {
  const isOn = { explore: !dsOn && !loopOn, ds: dsOn, loop: loopOn };
  return (
    <div role="menu" aria-label="Mode" style={{ color: oc.ink }}>
      <h2 style={{ ...TYPE.title, margin: `0 0 ${SPACE.md}px` }}>Mode</h2>
      {MODES.map(({ key, label, note }) => {
        const sel = isOn[key];
        return (
          <button
            key={key}
            role="menuitemcheckbox"
            aria-checked={sel}
            onClick={() => onPick(key)}
            style={{
              width: "100%",
              minHeight: 56,
              display: "flex",
              alignItems: "center",
              gap: SPACE.md,
              textAlign: "left",
              padding: `${SPACE.sm}px ${SPACE.md + 2}px`,
              marginBottom: 6,
              borderRadius: RADIUS.md,
              border: `1px solid ${sel ? oc.accent : oc.rule}`,
              background: sel ? oc.accent : "transparent",
              color: sel ? oc["on-accent"] : oc.ink,
              cursor: "pointer",
            }}
          >
            <span style={{ flex: 1, display: "flex", flexDirection: "column" }}>
              <span style={{ ...TYPE.label, fontSize: 16 }}>{label}</span>
              <span style={{ ...TYPE.body, fontSize: 13, lineHeight: 1.4, color: sel ? oc["on-accent"] : oc.secondary }}>{note}</span>
            </span>
            {sel && <Check size={18} aria-hidden="true" />}
          </button>
        );
      })}
    </div>
  );
}
