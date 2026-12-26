// New / Edit tuning form, shown in place of the ••• sheet's content (DESIGN.md
// tier 3: one overlay at a time, the neck stays visible above the sheet).
// Spec: docs/specs/custom-tunings/README.md.
import React, { useState, useMemo } from "react";
import { ChevronLeft, Plus, Minus, Info } from "lucide-react";
import { TYPE, RADIUS, SPACE, primaryButton, textButton } from "./design";
import { stepLimits, stringMidis, stringsFromMidis, formStatus, autoName, MAX_NAME } from "./customTunings";

// String labels, low to high as drawn: "6 low" … "1 high". Banjo's drone
// (the leftmost, short string) reads "5 short".
function stringLabel(strings, i) {
  const num = strings.length - i;
  if (strings[i].startFret) return `${num} short`;
  if (i === 0) return `${num} low`;
  if (i === strings.length - 1) return `${num} high`;
  return String(num);
}

const pretty = (note) => note.replace("#", "♯");

export function TuningForm({ colors: oc, instrument, customs, start, editing, onBack, onSave, onUse, onDelete }) {
  // `start` is the tuning the form opens on: the selected tuning when adding,
  // the tuning itself when editing. Each string steps from its real pitch.
  const startMidis = useMemo(() => stringMidis(start.strings), [start]);
  const limits = useMemo(() => stepLimits(instrument), [instrument]);
  const [midis, setMidis] = useState(startMidis);
  const [name, setName] = useState(editing ? editing.name : "");

  const strings = stringsFromMidis(midis, start.strings);
  const status = formStatus({ instrument, customs, midis, startMidis, name, editingId: editing?.id });
  const step = (i, d) => setMidis((m) => m.map((x, k) => (k === i ? Math.min(limits[i].max, Math.max(limits[i].min, x + d)) : x)));

  const stepBtn = (disabled) => ({
    width: SPACE.tap,
    height: SPACE.tap,
    borderRadius: RADIUS.md,
    border: `1px solid ${oc.rule}`,
    background: "transparent",
    color: oc.ink,
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    padding: 0,
    cursor: disabled ? "default" : "pointer",
    opacity: disabled ? 0.35 : 1,
  });

  let note = null;
  if (status.action === "use") note = `Same notes as ${status.match.name}. Saving selects it instead.`;
  else if (status.reason === "taken") note = `You already have a tuning called ${status.name}.`;

  const primaryLabel =
    status.action === "use" ? `Use ${status.match.name}` : editing ? "Save changes" : "Save tuning";
  const disabled = status.action === "none";

  return (
    <div style={{ color: oc.ink }}>
      <div style={{ display: "flex", alignItems: "center", gap: SPACE.xs, margin: `-${SPACE.sm}px 0 ${SPACE.xs}px -${SPACE.md}px` }}>
        <button onClick={onBack} aria-label="Back to settings" style={{ ...stepBtn(false), border: "none" }}>
          <ChevronLeft size={22} aria-hidden="true" />
        </button>
        <h2 style={{ ...TYPE.title, margin: 0 }}>{editing ? "Edit tuning" : "New tuning"}</h2>
      </div>
      <p style={{ ...TYPE.label, fontWeight: 400, color: oc.secondary, margin: `0 0 ${SPACE.md}px`, lineHeight: 1.4 }}>
        {editing ? `${editing.name}. ` : `Starts from ${start.name}. `}
        Step each string up or down, low to high as on the neck.
      </p>

      <div role="group" aria-label="Strings" style={{ display: "flex", justifyContent: "space-between", gap: SPACE.xs }}>
        {midis.map((m, i) => {
          const delta = m - startMidis[i];
          const label = stringLabel(start.strings, i);
          const atMax = m >= limits[i].max;
          const atMin = m <= limits[i].min;
          return (
            <div key={i} style={{ flex: 1, display: "flex", flexDirection: "column", alignItems: "center", gap: SPACE.xs, minWidth: 0 }}>
              <button onClick={() => step(i, 1)} disabled={atMax} aria-label={`Raise string ${label}`} style={stepBtn(atMax)}>
                <Plus size={18} aria-hidden="true" />
              </button>
              <div
                aria-live="polite"
                aria-label={`String ${label}: ${strings[i].note}${strings[i].octave}`}
                style={{
                  ...TYPE.label,
                  fontSize: 22,
                  height: SPACE.tap,
                  display: "flex",
                  alignItems: "center",
                  fontVariantNumeric: "tabular-nums",
                  // Changed strings are underlined, so the change isn't shown by color alone.
                  textDecoration: delta ? "underline" : "none",
                  textDecorationThickness: 2,
                  textUnderlineOffset: 6,
                }}
              >
                {pretty(strings[i].note)}
              </div>
              <button onClick={() => step(i, -1)} disabled={atMin} aria-label={`Lower string ${label}`} style={stepBtn(atMin)}>
                <Minus size={18} aria-hidden="true" />
              </button>
              <div style={{ ...TYPE.caption, color: oc.secondary, height: 17 }}>{delta ? (delta > 0 ? `+${delta}` : `−${-delta}`) : ""}</div>
              <div style={{ ...TYPE.caption, color: oc.secondary, whiteSpace: "nowrap" }}>{label}</div>
            </div>
          );
        })}
      </div>

      <label htmlFor="tuning-name" style={{ ...TYPE.label, display: "block", margin: `${SPACE.lg}px 0 ${SPACE.sm - 2}px` }}>
        Name
      </label>
      {/* Placeholder at the tier 3 secondary color, for AAA contrast. */}
      <style>{`#tuning-name::placeholder{color:${oc.secondary};opacity:1}`}</style>
      <input
        id="tuning-name"
        value={name}
        maxLength={MAX_NAME}
        onChange={(e) => setName(e.target.value)}
        placeholder={autoName(strings)}
        autoComplete="off"
        style={{
          ...TYPE.body,
          width: "100%",
          height: 48,
          boxSizing: "border-box",
          padding: `0 ${SPACE.md + 2}px`,
          borderRadius: RADIUS.md,
          border: `1px solid ${status.reason === "taken" ? oc.ink : oc.rule}`,
          background: oc.page,
          color: oc.ink,
          colorScheme: oc.scheme,
        }}
      />
      {!note && !name.trim() && (
        <div style={{ ...TYPE.caption, color: oc.secondary, marginTop: SPACE.xs + 2 }}>
          Leave it empty to name it by its notes.
        </div>
      )}
      {note && (
        <div role="status" style={{ ...TYPE.label, fontWeight: 400, display: "flex", gap: SPACE.sm - 2, alignItems: "flex-start", marginTop: SPACE.sm, lineHeight: 1.4 }}>
          <Info size={16} aria-hidden="true" style={{ flexShrink: 0, marginTop: 1 }} />
          <span>{note}</span>
        </div>
      )}

      <button
        disabled={disabled}
        onClick={() => {
          if (status.action === "use") onUse(status.match.name);
          else if (status.action === "save") onSave({ name: status.name, strings });
        }}
        style={{ ...primaryButton(oc), width: "100%", height: 48, fontSize: 16, marginTop: SPACE.lg + 2, opacity: disabled ? 0.4 : 1, cursor: disabled ? "default" : "pointer" }}
      >
        {primaryLabel}
      </button>
      <div style={{ display: "flex", justifyContent: "center", marginTop: SPACE.xs }}>
        {editing ? (
          <button onClick={onDelete} style={textButton(oc)}>
            Delete tuning
          </button>
        ) : (
          <button onClick={onBack} style={textButton(oc)}>
            Cancel
          </button>
        )}
      </div>
    </div>
  );
}
