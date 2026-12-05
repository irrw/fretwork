// "Buy me some strings": the one support button in the ••• sheet opens this
// modal, which lists the donation links. See DECISIONS.md, "Donations".
import React, { useEffect } from "react";
import { X, Coffee, Heart, ExternalLink } from "lucide-react";
import { primaryButtonStyle } from "./buttons";

export const SUPPORT_LABEL = "Buy me some strings";

// Keep in sync with .github/FUNDING.yml (the repo's Sponsor button).
const SUPPORT_LINKS = [
  {
    label: "Ko-fi",
    note: "A tip jar for creators. Leave a one-off tip by card or PayPal, no account needed.",
    href: "https://ko-fi.com/reynastudio",
    icon: Coffee,
  },
  {
    label: "GitHub Sponsors",
    note: "Back the developer through GitHub, once or monthly. GitHub keeps no fee.",
    href: "https://github.com/sponsors/irrw",
    icon: Heart,
  },
];

// Centered card over a dimmed backdrop. Tapping the backdrop, the X or Escape
// closes it.
export function SupportModal({ colors: c, onClose }) {
  useEffect(() => {
    const onKey = (e) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div
      onClick={onClose}
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 50,
        background: "rgba(0,0,0,0.5)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: "calc(env(safe-area-inset-top) + 16px) 16px calc(env(safe-area-inset-bottom) + 16px)",
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="support-title"
        onClick={(e) => e.stopPropagation()}
        style={{
          position: "relative",
          width: "100%",
          maxWidth: 380,
          background: c.panel,
          border: `1px solid ${c.panelEdge}`,
          borderRadius: 14,
          boxShadow: `0 0 20px 3px ${c.glow}`,
          padding: "18px 16px 14px",
          fontFamily: "'IBM Plex Sans', sans-serif",
          color: c.text,
        }}
      >
        <button
          onClick={onClose}
          aria-label="Close"
          style={{
            position: "absolute",
            top: 10,
            right: 10,
            width: 32,
            height: 32,
            borderRadius: "50%",
            border: `1px solid ${c.panelEdge}`,
            background: "transparent",
            color: c.text,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            cursor: "pointer",
          }}
        >
          <X size={16} />
        </button>
        <div id="support-title" style={{ fontSize: 16, fontWeight: 600, marginBottom: 6, paddingRight: 40 }}>
          {SUPPORT_LABEL}
        </div>
        <div style={{ fontSize: 13, lineHeight: 1.45, color: c.text, marginBottom: 14 }}>
          Fretwork is free, open-source software, built to help musicians play. No funding, no ads, just a player making a tool. If it helps you, a set of strings keeps it going.
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          {SUPPORT_LINKS.map(({ label, note, href, icon: Icon }) => (
            <a
              key={href}
              href={href}
              target="_blank"
              rel="noopener noreferrer"
              style={{
                ...primaryButtonStyle(c),
                display: "flex",
                alignItems: "center",
                gap: 10,
                padding: "10px 16px",
                borderRadius: 14,
                textDecoration: "none",
                whiteSpace: "normal",
              }}
            >
              <Icon size={18} style={{ flexShrink: 0 }} />
              <span style={{ display: "flex", flexDirection: "column", flex: 1, minWidth: 0 }}>
                <span style={{ fontSize: 14 }}>{label}</span>
                <span style={{ fontSize: 12, fontWeight: 400, opacity: 0.8 }}>{note}</span>
              </span>
              <ExternalLink size={14} style={{ flexShrink: 0, opacity: 0.7 }} />
            </a>
          ))}
        </div>
        <div style={{ fontSize: 11, color: c.muted, marginTop: 12, textAlign: "center" }}>
          Supporter tiers are on the way.
        </div>
      </div>
    </div>
  );
}
