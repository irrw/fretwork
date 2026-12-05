// First-run welcome screen and instrument picker. Shown once, before the
// install hint and the "tap a fret" tooltip. See DECISIONS.md,
// "First-run welcome and instrument picker".
import React, { useState } from "react";
import { ChevronLeft } from "lucide-react";

const SANS = "'IBM Plex Sans', sans-serif";
const MONO = "'IBM Plex Mono', monospace";

// Decoration only. Each gets a tilt and a color from the chord palette.
const BADGES = [
  { text: "Made in Seattle", tilt: -4, hue: "I" },
  { text: "Ethically sourced notes", tilt: 3, hue: "IV" },
  { text: "No robots were harmed", tilt: -2, hue: "V" },
  { text: "Small batch", tilt: 5, hue: "ii" },
];

function Mark({ color, size }) {
  return (
    <div
      aria-hidden="true"
      style={{
        width: size,
        height: size,
        backgroundColor: color,
        WebkitMaskImage: `var(--fw-mark)`,
        maskImage: `var(--fw-mark)`,
        WebkitMaskRepeat: "no-repeat",
        maskRepeat: "no-repeat",
        WebkitMaskPosition: "center",
        maskPosition: "center",
        WebkitMaskSize: "contain",
        maskSize: "contain",
      }}
    />
  );
}

function Badge({ text, tilt, color, c }) {
  return (
    <span
      style={{
        display: "inline-block",
        transform: `rotate(${tilt}deg)`,
        padding: "5px 11px",
        borderRadius: 999,
        border: `1.5px solid ${color}`,
        outline: `1px dashed ${color}`,
        outlineOffset: -5,
        background: c.panel,
        color,
        fontFamily: MONO,
        fontSize: 11,
        fontWeight: 700,
        letterSpacing: "0.06em",
        textTransform: "uppercase",
        whiteSpace: "nowrap",
        boxShadow: `0 2px 0 ${c.panelEdge}`,
      }}
    >
      {text}
    </span>
  );
}

function primaryBtn(c) {
  return {
    width: "100%",
    maxWidth: 360,
    padding: "15px 20px",
    borderRadius: 28,
    border: `1px solid ${c.root}`,
    background: c.root,
    color: c.rootText,
    fontFamily: SANS,
    fontSize: 16,
    fontWeight: 600,
    cursor: "pointer",
  };
}

// instruments: [{ key, label, strings: number, tuning: "G D A E" }]
export function FirstRun({ colors: c, logoUrl, instruments, onPick }) {
  const [step, setStep] = useState("welcome"); // welcome | pick

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={step === "welcome" ? "Welcome to Fretwork" : "Choose your instrument"}
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 60,
        background: c.bg,
        color: c.text,
        fontFamily: SANS,
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        padding: "calc(env(safe-area-inset-top) + 20px) 24px calc(env(safe-area-inset-bottom) + 24px)",
        overflowY: "auto",
        "--fw-mark": `url(${logoUrl})`,
      }}
    >
      {step === "welcome" ? (
        <>
          <div style={{ flex: 1, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 18, maxWidth: 420, textAlign: "center" }}>
            <div
              style={{
                width: 112,
                height: 112,
                borderRadius: 28,
                background: c.panel,
                border: `1px solid ${c.panelEdge}`,
                boxShadow: `0 0 36px 4px ${c.glow}`,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <Mark color={c.root} size={76} />
            </div>
            <div style={{ fontSize: 32, fontWeight: 600, letterSpacing: "-0.01em" }}>Fretwork</div>
            <div style={{ fontSize: 16, lineHeight: 1.5, color: c.text, opacity: 0.9, maxWidth: 320 }}>
              Scales and box shapes on your own neck, drawn the way you see it when you play.
            </div>
            <div
              aria-label="Badges"
              style={{ display: "flex", flexWrap: "wrap", justifyContent: "center", gap: "12px 8px", marginTop: 10, maxWidth: 340 }}
            >
              {BADGES.map((b) => (
                <Badge key={b.text} text={b.text} tilt={b.tilt} color={c.chord[b.hue]} c={c} />
              ))}
            </div>
          </div>
          <button onClick={() => setStep("pick")} style={primaryBtn(c)}>
            Get started
          </button>
        </>
      ) : (
        <>
          <div style={{ width: "100%", maxWidth: 420, display: "flex" }}>
            <button
              onClick={() => setStep("welcome")}
              style={{
                display: "flex",
                alignItems: "center",
                gap: 2,
                padding: "6px 8px 6px 2px",
                border: "none",
                background: "transparent",
                color: c.muted,
                fontFamily: SANS,
                fontSize: 14,
                cursor: "pointer",
              }}
            >
              <ChevronLeft size={18} /> Back
            </button>
          </div>
          <div style={{ flex: 1, width: "100%", maxWidth: 420, display: "flex", flexDirection: "column", justifyContent: "center", gap: 22 }}>
            <div style={{ textAlign: "center" }}>
              <div style={{ fontSize: 26, fontWeight: 600 }}>What do you play?</div>
              <div style={{ fontSize: 14, color: c.muted, marginTop: 6 }}>We'll set up the neck for it.</div>
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
              {instruments.map((ins) => (
                <button
                  key={ins.key}
                  onClick={() => onPick(ins.key)}
                  style={{
                    minHeight: 112,
                    padding: "16px 10px",
                    borderRadius: 18,
                    border: `1px solid ${c.panelEdge}`,
                    background: c.panel,
                    color: c.text,
                    display: "flex",
                    flexDirection: "column",
                    alignItems: "center",
                    justifyContent: "center",
                    gap: 8,
                    cursor: "pointer",
                    fontFamily: SANS,
                  }}
                >
                  <span style={{ fontSize: 19, fontWeight: 600 }}>{ins.label}</span>
                  <span style={{ fontSize: 12, color: c.muted }}>{ins.strings} strings</span>
                  <span style={{ fontFamily: MONO, fontSize: 12, color: c.root, letterSpacing: "0.08em" }}>{ins.tuning}</span>
                </button>
              ))}
            </div>
            <div style={{ textAlign: "center", fontSize: 13, color: c.muted }}>
              You can change this anytime from <b style={{ color: c.text }}>•••</b>.
            </div>
          </div>
        </>
      )}
    </div>
  );
}
