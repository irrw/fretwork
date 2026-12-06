// "Buy me some strings": the one support button in the ••• sheet opens this
// dialog. Built to DESIGN.md (tier 3 dialog): Newsreader title, one ink-filled
// primary action, a secondary text link, no brass. See DECISIONS.md, "Donations".
import React, { useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { X, ExternalLink } from "lucide-react";
import { overlayColors, TYPE, RADIUS, SPACE, MOTION } from "./design";

export const SUPPORT_LABEL = "Buy me some strings";

// Keep in sync with .github/FUNDING.yml (the repo's Sponsor button).
const KOFI_URL = "https://ko-fi.com/reynastudio";
const SPONSORS_URL = "https://github.com/sponsors/irrw";

// Rendered into <body>, above everything. While open, the app behind it is
// inert (no taps, no focus). Escape, ✕ or a scrim tap close it and record
// nothing, so the ask can appear again another time.
export function SupportModal({ theme, onClose }) {
  const c = overlayColors(theme);
  const closeRef = useRef(null);

  useEffect(() => {
    const onKey = (e) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    const app = document.getElementById("root");
    const prevFocus = document.activeElement;
    if (app) app.inert = true;
    closeRef.current?.focus();
    return () => {
      window.removeEventListener("keydown", onKey);
      if (app) app.inert = false;
      prevFocus?.focus?.();
    };
  }, [onClose]);

  const [dur, ease] = [MOTION.dialog.split(" ")[0], MOTION.dialog.slice(MOTION.dialog.indexOf(" ") + 1)];

  return createPortal(
    <div
      onClick={onClose}
      className="fw-dialog-scrim"
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 1000,
        background: c.scrim,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: `calc(env(safe-area-inset-top) + ${SPACE.lg}px) ${SPACE.lg}px calc(env(safe-area-inset-bottom) + ${SPACE.lg}px)`,
      }}
    >
      <style>{`
        @keyframes fw-scrim-in { from { opacity: 0 } to { opacity: 1 } }
        @keyframes fw-dialog-in { from { opacity: 0; transform: translateY(12px) } to { opacity: 1; transform: none } }
        .fw-dialog-scrim { animation: fw-scrim-in ${dur} ${ease} both; }
        .fw-dialog { animation: fw-dialog-in ${dur} ${ease} both; }
        @media (prefers-reduced-motion: reduce) {
          .fw-dialog-scrim, .fw-dialog { animation: none; }
        }
        .fw-dialog a:focus-visible, .fw-dialog button:focus-visible { outline: 2px solid ${c.ink}; outline-offset: 2px; }
      `}</style>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="support-title"
        aria-describedby="support-body"
        className="fw-dialog"
        onClick={(e) => e.stopPropagation()}
        style={{
          width: "100%",
          maxWidth: 380,
          background: c.surface,
          color: c.ink,
          borderRadius: RADIUS.lg,
          padding: SPACE.xl,
        }}
      >
        <div style={{ display: "flex", alignItems: "flex-start", gap: SPACE.sm, marginBottom: SPACE.md }}>
          <h2 id="support-title" style={{ ...TYPE.title, margin: 0, flex: 1, paddingTop: 10 }}>
            {SUPPORT_LABEL}
          </h2>
          <button
            ref={closeRef}
            onClick={onClose}
            aria-label="Close"
            style={{
              width: SPACE.tap,
              height: SPACE.tap,
              margin: `-${SPACE.sm}px -${SPACE.md}px 0 0`,
              flexShrink: 0,
              border: "none",
              borderRadius: RADIUS.full,
              background: "transparent",
              color: c.ink,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              cursor: "pointer",
            }}
          >
            <X size={20} />
          </button>
        </div>
        <div id="support-body" style={{ ...TYPE.body, marginBottom: SPACE.xl }}>
          <p style={{ margin: `0 0 ${SPACE.md}px` }}>
            Fretwork is free and open-source. No funding, no ads, just a player making a tool.
          </p>
          <p style={{ margin: 0 }}>
            If it's helped you learn your way around the neck, a set of strings keeps it going.
          </p>
        </div>
        <a
          href={KOFI_URL}
          target="_blank"
          rel="noopener noreferrer"
          style={{
            ...TYPE.label,
            height: 48,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            gap: SPACE.sm,
            borderRadius: RADIUS.md,
            background: c.accent,
            color: c["on-accent"],
            textDecoration: "none",
          }}
        >
          Tip on Ko-fi
          <ExternalLink size={16} aria-hidden="true" />
          <span style={visuallyHidden}>(opens in a new tab)</span>
        </a>
        <a
          href={SPONSORS_URL}
          target="_blank"
          rel="noopener noreferrer"
          style={{
            ...TYPE.label,
            height: SPACE.tap,
            marginTop: SPACE.xs,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            color: c.ink,
            textDecoration: "underline",
            textUnderlineOffset: 3,
          }}
        >
          Sponsor on GitHub instead
          <span style={visuallyHidden}>(opens in a new tab)</span>
        </a>
        <p style={{ ...TYPE.caption, color: c.secondary, margin: `${SPACE.sm}px 0 0`, textAlign: "center" }}>
          Ko-fi takes card or PayPal, no account needed.
        </p>
      </div>
    </div>,
    document.body
  );
}

const visuallyHidden = {
  position: "absolute",
  width: 1,
  height: 1,
  overflow: "hidden",
  clip: "rect(0 0 0 0)",
  whiteSpace: "nowrap",
};
