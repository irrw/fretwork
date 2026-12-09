// Prototypes for surfacing key/scale note-equivalence in the key sheet
// (DECISIONS.md "Key/scale note-equivalence surfacing"). Pick one with ?eq=
//   caption: a passive line under the sheet title
//   chips:   a "Same notes" row; tapping one moves the root, notes stay
//   pairs:   Root chips name the major key and its relative minor ("C / Am"),
//            grouped natural / accidental, from iván's Dec 9 screenshot
//   reel:    a fifths-order reel of note collections replaces the Root grid,
//            with "Start on" chips to pick the tonic inside the collection
// No ?eq= keeps today's sheet. Throwaway until one option is chosen.
import React, { useEffect, useRef } from "react";
import { NOTES, SCALES, sameNotes, collectionRoot } from "./music";
import { TYPE, SPACE, RADIUS, sectionLabel, choiceChip } from "./design";

export const EQ_VARIANT = (() => {
  try {
    const v = new URLSearchParams(window.location.search).get("eq");
    return ["caption", "chips", "reel", "pairs"].includes(v) ? v : null;
  } catch {
    return null;
  }
})();

const name = (p) => `${p.root} ${p.scaleName}`;

function listJoin(parts) {
  if (parts.length <= 1) return parts.join("");
  return `${parts.slice(0, -1).join(", ")} and ${parts[parts.length - 1]}`;
}

// Option A: passive caption.
export function EquivCaption({ oc, rootIdx, scaleName, scaleNames }) {
  const items = sameNotes(rootIdx, scaleName, scaleNames);
  if (!items.length) return null;
  return (
    <p style={{ ...TYPE.body, fontSize: 14, color: oc.secondary, margin: `-${SPACE.md}px 0 ${SPACE.lg}px` }}>
      Same notes as {listJoin(items.map(name))}.
    </p>
  );
}

// Option B: tappable "Same notes" row.
export function EquivChips({ oc, rootIdx, scaleName, scaleNames, onPick }) {
  const items = sameNotes(rootIdx, scaleName, scaleNames);
  if (!items.length) return null;
  return (
    <div style={{ marginBottom: SPACE.xl }}>
      <div style={sectionLabel(oc)}>Same notes, new root</div>
      <div style={{ display: "flex", flexWrap: "wrap", gap: SPACE.sm }}>
        {items.map((p) => (
          <button key={name(p)} onClick={() => onPick(p)} style={choiceChip(oc, false)}>
            {name(p)}
          </button>
        ))}
      </div>
    </div>
  );
}

// Fifths order from C. Key-signature caption per collection home (sharps-only
// note names, so the flat keys show their flat count next to the sharp name).
const FIFTHS = [0, 7, 2, 9, 4, 11, 6, 1, 8, 3, 10, 5];
const SIGNATURE = { 0: "no ♯ or ♭", 7: "1♯", 2: "2♯", 9: "3♯", 4: "4♯", 11: "5♯", 6: "6♯", 1: "5♭", 8: "4♭", 3: "3♭", 10: "2♭", 5: "1♭" };
const CELL = 76;

// Option C: fifths reel (collection) + "Start on" (tonic in the collection).
export function FifthsReel({ oc, rootIdx, scaleName, scaleNames, onPick }) {
  const home = collectionRoot(rootIdx, scaleName);
  const reelRef = useRef(null);
  const settle = useRef(null);
  const homeName = SCALES[scaleName].intervals.length === 5 ? "Major Pentatonic" : "Major";
  const hasFamily = sameNotes(rootIdx, scaleName).length > 0;

  // Keep the current collection centered in the window.
  useEffect(() => {
    const el = reelRef.current;
    if (!el) return;
    const i = FIFTHS.indexOf(home);
    el.scrollTo({ left: i * CELL, behavior: settle.current === null ? "auto" : "smooth" });
    settle.current = settle.current ?? 0;
  }, [home]);

  // Moving the collection keeps the scale and its place in the collection.
  const shiftTo = (newHome) => {
    const d = (newHome - home + 12) % 12;
    onPick({ root: NOTES[(rootIdx + d) % 12], scaleName });
  };

  const onScroll = () => {
    clearTimeout(settle.current);
    settle.current = setTimeout(() => {
      const el = reelRef.current;
      if (!el) return;
      const i = Math.max(0, Math.min(11, Math.round(el.scrollLeft / CELL)));
      if (FIFTHS[i] !== home) shiftTo(FIFTHS[i]);
    }, 140);
  };

  const tonics = [{ root: NOTES[rootIdx], rootIdx, scaleName }, ...sameNotes(rootIdx, scaleName, scaleNames)].sort(
    (a, b) => ((a.rootIdx - home + 12) % 12) - ((b.rootIdx - home + 12) % 12)
  );

  return (
    <div style={{ marginBottom: SPACE.xl }}>
      <div style={sectionLabel(oc)}>{hasFamily ? `Notes of ${NOTES[home]} ${homeName}` : "Root, in fifths"}</div>
      <div style={{ position: "relative", marginBottom: SPACE.lg }}>
        {/* Fixed window: the collection under it is the one in play. */}
        <div
          aria-hidden="true"
          style={{
            position: "absolute",
            top: 0,
            bottom: 0,
            left: `calc(50% - ${CELL / 2}px)`,
            width: CELL,
            border: `1.5px solid ${oc.ink}`,
            borderRadius: RADIUS.md,
            pointerEvents: "none",
          }}
        />
        <div
          ref={reelRef}
          onScroll={onScroll}
          style={{
            display: "flex",
            overflowX: "auto",
            scrollSnapType: "x mandatory",
            scrollbarWidth: "none",
            padding: `0 calc(50% - ${CELL / 2}px)`,
            maskImage: "linear-gradient(90deg, transparent, #000 22%, #000 78%, transparent)",
            WebkitMaskImage: "linear-gradient(90deg, transparent, #000 22%, #000 78%, transparent)",
          }}
        >
          {FIFTHS.map((n) => {
            const on = n === home;
            return (
              <button
                key={n}
                onClick={() => shiftTo(n)}
                aria-pressed={on}
                aria-label={`${NOTES[n]} ${homeName}, ${SIGNATURE[n]}`}
                style={{
                  flex: `0 0 ${CELL}px`,
                  height: 60,
                  scrollSnapAlign: "center",
                  border: "none",
                  background: "transparent",
                  color: on ? oc.ink : oc.secondary,
                  cursor: "pointer",
                  display: "flex",
                  flexDirection: "column",
                  alignItems: "center",
                  justifyContent: "center",
                  gap: 2,
                }}
              >
                <span style={{ ...TYPE.label, fontSize: 18, fontWeight: on ? 600 : 500 }}>{NOTES[n]}</span>
                <span style={{ ...TYPE.caption, color: oc.secondary }}>{SIGNATURE[n]}</span>
              </button>
            );
          })}
        </div>
      </div>
      {hasFamily && (
        <>
          <div style={sectionLabel(oc)}>Start on</div>
          <div style={{ display: "flex", flexWrap: "wrap", gap: SPACE.sm }}>
            {tonics.map((p) => {
              const on = p.rootIdx === rootIdx && p.scaleName === scaleName;
              return (
                <button key={name(p)} onClick={() => onPick(p)} aria-pressed={on} style={choiceChip(oc, on)}>
                  {name(p)}
                </button>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
}

// Option D: relative pairs on the Root chips. Each chip is one note collection
// (major key / relative minor). A tap roots the scale on whichever half fits
// its quality: minor-third scales take the minor root, the rest the major.
const PAIRS = [
  { major: 0, label: "C", minor: "Am" }, { major: 2, label: "D", minor: "Bm" }, { major: 4, label: "E", minor: "C#m" },
  { major: 5, label: "F", minor: "Dm" }, { major: 7, label: "G", minor: "Em" }, { major: 9, label: "A", minor: "F#m" },
  { major: 11, label: "B", minor: "G#m" },
  { major: 1, label: "Db", minor: "Bbm" }, { major: 3, label: "Eb", minor: "Cm" }, { major: 6, label: "F#", minor: "D#m" },
  { major: 8, label: "Ab", minor: "Fm" }, { major: 10, label: "Bb", minor: "Gm" },
];
const HALF = (() => {
  try {
    const v = new URLSearchParams(window.location.search).get("half");
    return ["pill", "line", "weight"].includes(v) ? v : "pill";
  } catch {
    return "pill";
  }
})();
const isMinorish = (scaleName) => SCALES[scaleName].intervals.includes(3);

// Tonic focus for the four scales with a relative partner: the same notes,
// rooted on the other half of the pair. Null for modes and Blues.
const RELATIVE = { "Major": ["Minor", 9], "Minor": ["Major", 3], "Major Pentatonic": ["Minor Pentatonic", 9], "Minor Pentatonic": ["Major Pentatonic", 3] };
export function relativeOf(rootIdx, scaleName) {
  const r = RELATIVE[scaleName];
  return r ? { root: NOTES[(rootIdx + r[1]) % 12], rootIdx: (rootIdx + r[1]) % 12, scaleName: r[0] } : null;
}

export function RelativePairs({ oc, rootIdx, scaleName, onPick }) {
  const minor = isMinorish(scaleName);
  const rel = relativeOf(rootIdx, scaleName);
  const focus = [{ root: NOTES[rootIdx], rootIdx, scaleName }, rel].filter(Boolean).sort((a, b) => isMinorish(a.scaleName) - isMinorish(b.scaleName));
  const group = (title, list) => (
    <>
      <div style={sectionLabel(oc)}>{title}</div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: SPACE.sm, marginBottom: SPACE.lg }}>
        {list.map((p) => {
          const r = minor ? (p.major + 9) % 12 : p.major;
          const on = r === rootIdx;
          // The active half (the one a tap roots on) must read at a glance.
          // ?half=pill (default): a filled pill behind it; ?half=line: an
          // underline; ?half=weight: bold only (the first version).
          const quiet = { fontWeight: 400, color: on ? oc["on-accent"] : oc.secondary, opacity: on ? 0.75 : 1 };
          const loud =
            HALF === "pill"
              ? { fontWeight: 600, padding: "3px 9px", borderRadius: RADIUS.full, background: on ? oc["on-accent"] : oc.rule, color: oc.ink }
              : HALF === "line"
                ? { fontWeight: 600, textDecoration: "underline", textDecorationThickness: 2, textUnderlineOffset: 5 }
                : { fontWeight: 600 };
          return (
            <button
              key={p.label}
              // Tapping the chip in play again flips the tonic focus.
              onClick={() => (on && rel ? onPick(rel) : onPick({ root: NOTES[r], scaleName }))}
              aria-pressed={on}
              aria-label={`${p.label} major, ${p.minor} minor`}
              style={{ ...choiceChip(oc, on), padding: 0, gap: HALF === "pill" ? 2 : 3 }}
            >
              <span style={minor ? quiet : loud}>{p.label}</span>
              <span style={{ ...quiet }}>/</span>
              <span style={minor ? loud : quiet}>{p.minor}</span>
            </button>
          );
        })}
      </div>
    </>
  );
  return (
    <div style={{ marginBottom: SPACE.sm }}>
      {group("Root, with its relative minor", PAIRS.slice(0, 7))}
      {group("Sharps and flats", PAIRS.slice(7))}
      {rel && (
        <>
          <div style={sectionLabel(oc)}>Tonic</div>
          <div role="radiogroup" aria-label="Tonic" style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: SPACE.sm, marginBottom: SPACE.lg }}>
            {focus.map((p) => {
              const on = p.rootIdx === rootIdx;
              return (
                <button key={p.scaleName} role="radio" aria-checked={on} onClick={() => !on && onPick(p)} style={{ ...choiceChip(oc, on), padding: `0 ${SPACE.sm}px`, overflow: "hidden" }}>
                  {p.root} {p.scaleName}
                </button>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
}
