// Prototypes for surfacing key/scale note-equivalence in the key sheet
// (DECISIONS.md "Key/scale note-equivalence surfacing"). Pick one with ?eq=
//   caption: a passive line under the sheet title
//   chips:   a "Same notes" row; tapping one moves the root, notes stay
//   reel:    a fifths-order reel of note collections replaces the Root grid,
//            with "Start on" chips to pick the tonic inside the collection
// No ?eq= keeps today's sheet. Throwaway until one option is chosen.
import React, { useEffect, useRef } from "react";
import { NOTES, SCALES, sameNotes, collectionRoot } from "./music";
import { TYPE, SPACE, RADIUS, sectionLabel, choiceChip } from "./design";

export const EQ_VARIANT = (() => {
  try {
    const v = new URLSearchParams(window.location.search).get("eq");
    return ["caption", "chips", "reel"].includes(v) ? v : null;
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
