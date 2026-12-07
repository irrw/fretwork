// Scale loop (Experimental): plays the notes of the current scale over and over
// at a set tempo, with a click, so a player can play along. See DECISIONS.md.
//
// Three parts:
//   - buildLoopSequence: which notes to play, and where they sit on the neck.
//   - LoopEngine: Web Audio synthesis (plucked string + click) and look-ahead
//     scheduling on the audio clock, so the tempo doesn't drift when the main
//     thread is busy.
//   - useScaleLoop: React state around the engine (settings, what's sounding now).
import { useEffect, useRef, useState } from "react";
import { TICKS_PER_BEAT } from "./tunes.js";

const NOTES = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];

export const TIME_SIGS = [
  { key: "2/4", label: "2/4", beats: 2 },
  { key: "3/4", label: "3/4", beats: 3 },
  { key: "4/4", label: "4/4", beats: 4 },
  { key: "6/8", label: "6/8", beats: 6 },
];
export const SUBDIVS = [
  { key: 1, label: "♩ 1/beat" },
  { key: 2, label: "♫ 2/beat" },
  { key: 3, label: "3 (triplets)" },
  { key: 4, label: "4 (16ths)" },
];
export const DIRECTIONS = [
  { key: "up", label: "Up" },
  { key: "down", label: "Down" },
  { key: "updown", label: "Up & down" },
];
export const BPM_MIN = 30;
export const BPM_MAX = 300;
const TRAINER_STEP = 5; // speed trainer: +5 BPM...
const TRAINER_EVERY = 2; // ...every 2 loops

export const LOOP_DEFAULTS = {
  bpm: 80,
  beatsPerBar: 4,
  subdiv: 2,
  direction: "updown",
  click: true,
  countIn: true,
  trainer: false,
  source: "scale", // "scale" or a tune id (see src/tunes/index.js)
  tuneBpm: {}, // last BPM used per source, so each tune keeps its own tempo
};

// MIDI pitch of a note on a string. A string is { note, startFret, octave },
// where octave is the octave of the string's own open note (its pitch at
// startFret, which is 0 except for a short string like banjo's 5th).
export function midiAt(string, fret) {
  return 12 * (string.octave + 1) + NOTES.indexOf(string.note) + (fret - string.startFret);
}

export function midiName(midi) {
  return NOTES[midi % 12] + (Math.floor(midi / 12) - 1);
}

// The notes to loop, low to high, each as { sIdx, fret, midi }.
//
// With a fret box and/or selected strings: every scale note in that focus area,
// each pitch once (on the first string, left to right, that has it), so the
// loop walks the shape the player is practicing. A box that doesn't hold every
// scale note leaves gaps; it doesn't borrow notes from outside the box.
//
// With no focus: one octave of the scale from the lowest root on the neck,
// each note at the lowest fret that has it (open position where possible).
export function buildLoopSequence({ strings, frets, activeBox, selectedStrings, inScaleMap, rootIdx }) {
  const reach = (st, sIdx) => {
    const out = [];
    for (let f = st.startFret; f <= frets; f++) out.push({ sIdx, fret: f, midi: midiAt(st, f) });
    return out;
  };

  if (activeBox !== null || selectedStrings.length > 0) {
    const fStart = activeBox ? activeBox.start : 0;
    const fEnd = activeBox ? activeBox.end : frets;
    const byMidi = new Map();
    strings.forEach((st, sIdx) => {
      if (selectedStrings.length > 0 && !selectedStrings.includes(sIdx)) return;
      for (const n of reach(st, sIdx)) {
        if (n.fret < fStart || n.fret > fEnd) continue;
        if (!inScaleMap.has(n.midi % 12) || byMidi.has(n.midi)) continue;
        byMidi.set(n.midi, n);
      }
    });
    return [...byMidi.values()].sort((a, b) => a.midi - b.midi);
  }

  const all = strings.flatMap(reach);
  const roots = all.filter((n) => n.midi % 12 === rootIdx).map((n) => n.midi);
  if (roots.length === 0) return [];
  const low = Math.min(...roots);
  const seq = [];
  for (let midi = low; midi <= low + 12; midi++) {
    if (!inScaleMap.has(midi % 12)) continue;
    const spots = all.filter((n) => n.midi === midi).sort((a, b) => a.fret - b.fret || a.sIdx - b.sIdx);
    if (spots.length) seq.push(spots[0]);
  }
  return seq;
}

// Index order for one pass. Up-and-down doesn't repeat the top and bottom
// notes, so the loop doesn't stutter at the turnarounds.
export function loopOrder(n, direction) {
  const up = Array.from({ length: n }, (_, i) => i);
  if (direction === "down") return up.reverse();
  if (direction === "updown") return n > 2 ? [...up, ...up.slice(1, -1).reverse()] : up;
  return up;
}

// ---------- Audio engine ----------

const LOOKAHEAD_S = 0.12; // how far ahead notes are scheduled on the audio clock
const SCHEDULER_MS = 25; // how often the scheduler tops up the queue

export class LoopEngine {
  constructor() {
    this.ctx = null;
    this.out = null;
    this.buffers = new Map(); // midi -> rendered pluck
    this.timer = null;
    this.raf = null;
    this.queue = [];
    this.wake = null;
  }

  // Must be called from a tap (browser autoplay rules).
  ensureContext() {
    if (!this.ctx) {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      this.ctx = new Ctx();
      // A compressor as a safety net, so stacked notes and clicks can't clip.
      const comp = this.ctx.createDynamicsCompressor();
      comp.connect(this.ctx.destination);
      this.out = this.ctx.createGain();
      this.out.gain.value = 0.8;
      this.out.connect(comp);
    }
    if (this.ctx.state !== "running") this.ctx.resume().catch(() => {});
    return this.ctx;
  }

  // Karplus-Strong plucked string, rendered once per pitch and cached.
  pluckBuffer(midi) {
    const cached = this.buffers.get(midi);
    if (cached) return cached;
    const ctx = this.ctx;
    const sr = ctx.sampleRate;
    const freq = 440 * Math.pow(2, (midi - 69) / 12);
    const len = Math.floor(sr * 1.5);
    const buf = ctx.createBuffer(1, len, sr);
    const d = buf.getChannelData(0);
    const N = Math.max(2, Math.round(sr / freq));
    const ring = new Float32Array(N);
    for (let i = 0; i < N; i++) ring[i] = Math.random() * 2 - 1;
    let idx = 0;
    for (let i = 0; i < len; i++) {
      const a = ring[idx];
      const b = ring[(idx + 1) % N];
      d[i] = a;
      ring[idx] = ((a + b) / 2) * 0.997;
      idx = (idx + 1) % N;
    }
    this.buffers.set(midi, buf);
    return buf;
  }

  pluck(midi, time) {
    const src = this.ctx.createBufferSource();
    src.buffer = this.pluckBuffer(midi);
    const g = this.ctx.createGain();
    g.gain.value = 0.5;
    src.connect(g).connect(this.out);
    src.start(time);
  }

  click(time, accent) {
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.frequency.value = accent ? 1600 : 1000;
    g.gain.setValueAtTime(accent ? 0.35 : 0.2, time);
    g.gain.exponentialRampToValueAtTime(0.0001, time + 0.04);
    osc.connect(g).connect(this.out);
    osc.start(time);
    osc.stop(time + 0.05);
  }

  // Play one note now (tap-to-hear).
  playNow(midi) {
    this.ensureContext();
    this.pluck(midi, this.ctx.currentTime + 0.01);
  }

  // getLive() returns the current { seq, bpm, beatsPerBar, subdiv, direction,
  // click, trainer }, read on every tick so changes apply while playing.
  // onTick({ key, beat, counting }) fires on screen when each tick sounds.
  // onLoop(count) fires as each pass completes (inside the scheduler; keep it cheap).
  start(getLive, { countIn, onTick, onLoop }) {
    this.stop();
    const ctx = this.ensureContext();
    navigator.wakeLock?.request("screen").then((w) => (this.wake = w)).catch(() => {});

    const first = getLive();
    if (first.tune) return this.startTune(getLive, { countIn, onTick, onLoop });
    first.seq.forEach((n) => this.pluckBuffer(n.midi)); // render up front, not mid-loop
    const st = {
      next: ctx.currentTime + 0.1,
      tick: 0,
      step: 0,
      loops: 0,
      countLeft: countIn ? first.beatsPerBar * first.subdiv : 0,
    };

    const schedule = () => {
      while (st.next < ctx.currentTime + LOOKAHEAD_S) {
        const L = getLive();
        const isBeat = st.tick % L.subdiv === 0;
        const beatIdx = Math.floor(st.tick / L.subdiv) % L.beatsPerBar;
        const counting = st.countLeft > 0;
        if (isBeat && (L.click || counting)) this.click(st.next, beatIdx === 0);
        let key = null;
        if (counting) {
          st.countLeft--;
        } else if (L.seq.length > 0) {
          const order = loopOrder(L.seq.length, L.direction);
          const n = L.seq[order[st.step % order.length]];
          if (n) {
            this.pluck(n.midi, st.next);
            key = `${n.sIdx}:${n.fret}`;
          }
          st.step++;
          if (st.step % order.length === 0) {
            st.loops++;
            onLoop?.(st.loops);
          }
        }
        this.queue.push({ time: st.next, key, beat: isBeat ? beatIdx : null, counting });
        st.next += 60 / L.bpm / L.subdiv;
        st.tick++;
      }
    };
    schedule();
    this.follow(schedule, onTick);
  }

  // Play a tune (see src/tunes.js): getLive().tune is { events, totalTicks,
  // beatsPerBar, pickupBeats }, each event { tick, midis, ... } on a grid of
  // TICKS_PER_BEAT. The tune repeats until stopped; each pass calls onLoop.
  // onTick gets { event: index | undefined, beat, counting }.
  startTune(getLive, { countIn, onTick, onLoop }) {
    const ctx = this.ctx;
    const first = getLive().tune;
    new Set(first.events.flatMap((e) => e.midis)).forEach((m) => this.pluckBuffer(m));
    const st = {
      next: ctx.currentTime + 0.1,
      tick: 0, // within the pass
      count: countIn ? first.beatsPerBar * TICKS_PER_BEAT : 0,
      countTick: 0,
      evIdx: 0,
      loops: 0,
    };
    const schedule = () => {
      while (st.next < ctx.currentTime + LOOKAHEAD_S) {
        const L = getLive();
        const T = L.tune;
        if (!T) break;
        const item = { time: st.next, beat: null, counting: false };
        if (st.count > 0) {
          if (st.countTick % TICKS_PER_BEAT === 0) {
            const b = st.countTick / TICKS_PER_BEAT;
            this.click(st.next, b === 0);
            Object.assign(item, { beat: b, counting: true });
          }
          st.count--;
          st.countTick++;
        } else {
          if (st.tick % TICKS_PER_BEAT === 0) {
            const beats = st.tick / TICKS_PER_BEAT - T.pickupBeats;
            const b = ((Math.round(beats) % T.beatsPerBar) + T.beatsPerBar) % T.beatsPerBar;
            if (L.click) this.click(st.next, b === 0);
            item.beat = b;
          }
          while (st.evIdx < T.events.length && T.events[st.evIdx].tick < st.tick) st.evIdx++;
          const ev = T.events[st.evIdx];
          if (ev && ev.tick === st.tick) {
            ev.midis.forEach((m) => this.pluck(m, st.next));
            item.event = st.evIdx;
            st.evIdx++;
          }
          st.tick++;
          if (st.tick >= T.totalTicks) {
            st.tick = 0;
            st.evIdx = 0;
            st.loops++;
            onLoop?.(st.loops);
          }
        }
        if (item.beat !== null || item.event !== undefined) this.queue.push(item);
        st.next += 60 / L.bpm / TICKS_PER_BEAT;
      }
    };
    schedule();
    this.follow(schedule, onTick);
  }

  // Run the scheduler, and follow on screen synced to the audio clock rather
  // than to when notes were queued. Items due in the same frame are merged.
  follow(schedule, onTick) {
    this.timer = setInterval(schedule, SCHEDULER_MS);
    const draw = () => {
      const now = this.ctx.currentTime;
      let merged = null;
      while (this.queue.length && this.queue[0].time <= now) {
        const it = this.queue.shift();
        merged ??= { beat: null, counting: false };
        if ("key" in it) merged.key = it.key;
        if (it.event !== undefined) merged.event = it.event;
        if (it.beat !== null) Object.assign(merged, { beat: it.beat, counting: it.counting });
      }
      if (merged) onTick?.(merged);
      this.raf = requestAnimationFrame(draw);
    };
    this.raf = requestAnimationFrame(draw);
  }

  stop() {
    clearInterval(this.timer);
    cancelAnimationFrame(this.raf);
    this.timer = null;
    this.raf = null;
    this.queue = [];
    this.wake?.release?.().catch(() => {});
    this.wake = null;
  }

  dispose() {
    this.stop();
    this.ctx?.close?.().catch(() => {});
    this.ctx = null;
    this.buffers.clear();
  }
}

// ---------- React hook ----------

// `tune` is the playable tune when a tune is the source and it has loaded
// ({ events, totalTicks, beatsPerBar, pickupBeats }), else null.
export function useScaleLoop({ seq, tune = null, saved }) {
  const [on, setOn] = useState(saved.on ?? false);
  const [playing, setPlaying] = useState(false);
  const [settings, setSettings] = useState({ ...LOOP_DEFAULTS, ...saved.settings });
  const [playingKey, setPlayingKey] = useState(null); // "sIdx:fret" sounding now
  const [beatNow, setBeatNow] = useState(-1); // beat index; <= -2 during the count-in; -1 when stopped
  const [loopCount, setLoopCount] = useState(0);
  const [tuneEvent, setTuneEvent] = useState(-1); // index of the tune event sounding now

  const engine = useRef(null);
  if (!engine.current) engine.current = new LoopEngine();
  const live = useRef(null);
  const isTune = settings.source !== "scale";
  live.current = { seq, ...settings, tune: isTune ? tune : null };
  const taps = useRef([]);
  const tapFlash = useRef(null);

  const set = (patch) => setSettings((s) => ({ ...s, ...patch }));
  const setBpm = (fn) =>
    setSettings((s) => ({ ...s, bpm: Math.max(BPM_MIN, Math.min(BPM_MAX, typeof fn === "function" ? fn(s.bpm) : fn)) }));

  const stop = () => {
    engine.current.stop();
    setPlaying(false);
    setPlayingKey(null);
    setTuneEvent(-1);
    setBeatNow(-1);
  };

  // Pick what to play: "scale" or a tune id. Each source keeps its own tempo;
  // a tune heard for the first time starts at its written tempo.
  const setSource = (id, writtenBpm) => {
    if (id === settings.source) return;
    if (playing) stop();
    setSettings((s) => {
      const tuneBpm = { ...s.tuneBpm, [s.source]: s.bpm };
      const bpm = tuneBpm[id] ?? writtenBpm ?? s.bpm;
      return { ...s, source: id, tuneBpm, bpm };
    });
  };

  const start = () => {
    setLoopCount(0);
    engine.current.start(() => live.current, {
      countIn: settings.countIn,
      onTick: (t) => {
        const { beat, counting } = t;
        if ("key" in t) setPlayingKey((k) => (k === t.key ? k : t.key));
        if (t.event !== undefined) setTuneEvent(t.event);
        if (beat !== null) setBeatNow(counting ? -2 - beat : beat);
      },
      onLoop: (count) => {
        setLoopCount(count);
        if (live.current.trainer && count % TRAINER_EVERY === 0) setBpm((b) => b + TRAINER_STEP);
      },
    });
    setPlaying(true);
  };

  const playNote = (midi, key) => {
    engine.current.playNow(midi);
    if (!playing) {
      setPlayingKey(key);
      clearTimeout(tapFlash.current);
      tapFlash.current = setTimeout(() => setPlayingKey((k) => (k === key ? null : k)), 250);
    }
  };

  const tapTempo = () => {
    const now = performance.now();
    taps.current = [...taps.current.filter((t) => now - t < 2500), now].slice(-5);
    if (taps.current.length >= 2) {
      const gaps = taps.current.slice(1).map((t, i) => t - taps.current[i]);
      const avg = gaps.reduce((a, b) => a + b, 0) / gaps.length;
      setBpm(Math.round(60000 / avg));
    }
  };

  // Stop if the mode is turned off, or if the focus area no longer has notes.
  useEffect(() => {
    if (!on && playing) stop();
  }, [on]);
  useEffect(() => {
    if (playing && !isTune && seq.length === 0) stop();
  }, [seq.length]);
  useEffect(() => {
    if (playing && isTune && !tune) stop();
  }, [tune]);
  useEffect(() => () => engine.current.dispose(), []);

  return { on, setOn, playing, start, stop, settings, set, setBpm, setSource, tapTempo, playNote, playingKey, tuneEvent, beatNow, loopCount };
}
