// "Buy me some strings": the one support button in the ••• sheet opens this
// dialog. Built to DESIGN.md (tier 3 dialog): Newsreader title, one ink-filled
// primary action, a secondary text link, no brass. See DECISIONS.md, "Donations".
import React, { useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { X, Info } from "lucide-react";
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
            Fretwork is a personal tool, shared freely with the community. No funding, no ads.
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
          <HandHeart size={18} />
          Tip on Ko-fi
          <span style={visuallyHidden}>(opens in a new tab)</span>
        </a>
        <p
          style={{
            ...TYPE.caption,
            color: c.secondary,
            margin: `${SPACE.sm}px 0 0`,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            gap: SPACE.xs,
          }}
        >
          <Info size={14} aria-hidden="true" style={{ flexShrink: 0 }} />
          Ko-fi takes card or PayPal, no account needed.
        </p>
        <a
          href={SPONSORS_URL}
          target="_blank"
          rel="noopener noreferrer"
          style={{
            ...TYPE.label,
            height: SPACE.tap,
            marginTop: SPACE.sm,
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

// Hand holding a heart (Lucide "hand-heart", ISC license). Inlined because the
// pinned lucide-react predates it.
function HandHeart({ size = 18 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M11 14h2a2 2 0 1 0 0-4h-3c-.6 0-1.1.2-1.4.6L3 16" />
      <path d="m7 20 1.6-1.4c.3-.4.8-.6 1.4-.6h4c1.1 0 2.1-.4 2.8-1.2l4.6-4.4a2 2 0 0 0-2.75-2.91l-4.2 3.9" />
      <path d="m2 15 6 6" />
      <path d="M19.5 8.5c.7-.7 1.5-1.6 1.5-2.7A2.73 2.73 0 0 0 16 4a2.78 2.78 0 0 0-5 1.8c0 1.2.8 2 1.5 2.8L16 12Z" />
    </svg>
  );
}
